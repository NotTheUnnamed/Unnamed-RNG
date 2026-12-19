import { encode, decode, migrate, validate } from './save.js'
import { exportStock } from './stock.js'
import { removedTitle } from './catalog.js'

const slots = ['stockA', 'stockB', 'stockC']
const emptySlots = { current: 'stockA', previous: 'stockA', backup: 'stockB' }
const locationKey = ([id, page]) => id + '\0' + page
const read = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
function copy(from, to, done) {
  const r = from.openCursor()
  r.onsuccess = () => {
    const c = r.result
    if (!c) return done()
    to.put(c.value, c.key)
    c.continue()
  }
}
function set(db, key, value) {
  if (value) db.put(value, key)
  else db.delete(key)
}

// Each write checks its revision in the same transaction as the snapshot
// and its inventory pages. Backup slots stay readable as the live slot changes.
export class Store {
  async open(legacy, now, accountId) {
    const name = 'unnamed-rng-v2' + (accountId ? ':' + accountId : '')
    this.db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 2)
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains('saves')) request.result.createObjectStore('saves')
        for (const name of slots) request.result.createObjectStore(name)
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
      request.onblocked = () => reject(Error('Close other game windows and retry.'))
    })
    this.db.onversionchange = () => this.db.close()
    this.revision = (await this.get('revision')) || 0
    this.slots = (await this.get('slots')) || emptySlots
    this.previousPages = new Map()
    let corrupt = false
    for (const key of ['current', 'previous', 'backup']) {
      const raw = await this.get(key)
      if (!raw) continue
      try {
        const s = await decode(raw, now)
        this.last = raw
        this.from = this.slots[key]
        this.recovered = corrupt
        if (corrupt) s.announcement = 'Save recovered from the ' + key + ' snapshot.'
        if (key === 'previous' && this.from === this.slots.current) {
          for (const entry of (await this.get('stockUndo')) || [])
            this.previousPages.set(locationKey(entry[0]), entry)
        }
        if (this.from === this.slots.backup) this.copyBackup = true
        return s
      } catch {
        corrupt = true
      }
    }
    if (corrupt || this.revision) {
      if (!accountId) throw Error('Could not read the saved game. Existing snapshots have been preserved.')
      this.recovered = true
    }
    this.from = this.slots.current
    return migrate(legacy, now)
  }

  get(key) {
    return read(this.db.transaction('saves').objectStore('saves').get(key))
  }
  async saveSync(meta) {
    const tx = this.db.transaction('saves', 'readwrite')
    tx.objectStore('saves').put(meta, 'cloud')
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve
      tx.onabort = () => reject(tx.error)
    })
  }
  readStock(key, slot = this.from) {
    const previous = this.previousPages.get(locationKey(key))
    if (previous && slot === this.from) return Promise.resolve(previous[1])
    return read(this.db.transaction(slot).objectStore(slot).get(key))
  }
  async *scanStock(id, block, dir) {
    let current = block
    while (current >= 0) {
      const range = IDBKeyRange.bound(
        [id, dir === 'next' ? current : 0],
        [id, dir === 'next' ? Number.MAX_SAFE_INTEGER : current],
      )
      const part = await new Promise((resolve, reject) => {
        const r = this.db.transaction(this.from).objectStore(this.from).openCursor(range, dir)
        const batch = []
        r.onsuccess = () => {
          const c = r.result
          if (!c) return resolve(batch)
          batch.push([c.key[1], c.value])
          if (batch.length === 4) resolve(batch)
          else c.continue()
        }
        r.onerror = () => reject(r.error)
      })
      for (const page of part) yield page
      if (part.length < 4) break
      current = part.at(-1)[0] + (dir === 'next' ? 1 : -1)
    }
  }

  async write(s, changes = [], { backup = false, replace, imported = false, fresh = false, reset = false, cloud } = {}) {
    // Never rotate a valid snapshot out for one the next launch cannot load.
    validate(s)
    const raw = await encode(s)
    const old = this.slots
    const source = replace || (this.copyBackup ? this.from : null)
    const target = reset
      ? emptySlots.current
      : source || fresh ? slots.find((name) => name !== old.current && name !== old.backup) : this.from
    const next = reset
      ? { ...emptySlots }
      : { current: target, previous: this.last ? this.from : target, backup: old.backup }
    if (imported) next.backup = this.from
    else if (backup || !this.revision)
      next.backup = slots.find((name) => name !== target && name !== next.previous)

    const undo =
      this.last && next.previous === target ? changes.map(([key, before]) => [key, before]) : []
    await new Promise((resolve, reject) => {
      const tx = this.db.transaction(['saves', ...slots], 'readwrite')
      const store = tx.objectStore('saves')
      const live = tx.objectStore(target)
      const readRevision = store.get('revision')
      const finish = () => {
        store.put(this.revision + 1, 'revision')
        store.put(this.last || raw, 'previous')
        store.put(raw, 'current')
        store.put(next, 'slots')
        store.put(undo, 'stockUndo')
        if (cloud) store.put(cloud, 'cloud')
        for (const name of new Set(Object.values(old)))
          if (!Object.values(next).includes(name)) tx.objectStore(name).clear()
        if (imported) store.put(this.last, 'backup')
        else if (backup || !this.revision) store.put(raw, 'backup')
      }
      const apply = () => {
        if (!this.cleanedStock || source)
          live.delete(IDBKeyRange.bound([removedTitle, 0], [removedTitle, Number.MAX_SAFE_INTEGER]))
        for (const [key, , data] of changes) set(live, key, data)
        if (backup || !this.revision) {
          const archive = tx.objectStore(next.backup)
          archive.clear()
          copy(live, archive, finish)
        } else finish()
      }
      readRevision.onsuccess = () => {
        if ((readRevision.result || 0) !== this.revision) {
          tx.abort()
          return
        }
        if (reset) {
          // Remove every recovery snapshot and inventory page in the same
          // transaction that writes the new save.
          store.clear()
          for (const name of slots) tx.objectStore(name).clear()
          store.put(this.revision + 1, 'revision')
          store.put(raw, 'current')
          store.put(next, 'slots')
          return
        }
        for (const [key, before] of this.previousPages.values())
          set(tx.objectStore(this.from), key, before)
        if (source || fresh) {
          live.clear()
          if (source !== 'empty' && source) copy(tx.objectStore(source), live, apply)
          else apply()
        } else apply()
      }
      tx.oncomplete = resolve
      tx.onabort = () =>
        reject(tx.error || Error('Another tab has taken over. Close it before retrying.'))
    })
    this.revision++
    this.cleanedStock = true
    this.last = raw
    this.slots = next
    this.from = target
    this.onWrite?.(changes, !!(source || fresh || reset))
    this.copyBackup = false
    this.previousPages.clear()
  }

  export(revision = this.revision) {
    return new Promise((resolve, reject) => {
      const parts = [
        '{"format":"unnamed-rng/2-collection","save":',
        JSON.stringify(this.last),
        ',"stock":[',
      ]
      let first = true
      const tx = this.db.transaction(['saves', this.from])
      const snapshot = tx.objectStore('saves').get('revision')
      snapshot.onsuccess = () => {
        if (snapshot.result !== revision) {
          reject(Error('Save changed during export. Retry.'))
          tx.abort()
        }
      }
      const request = tx.objectStore(this.from).openCursor()
      request.onsuccess = () => {
        const cursor = request.result
        if (!cursor) {
          parts.push(']}')
          resolve(new Blob(parts, { type: 'application/json' }))
          return
        }
        parts.push((first ? '' : ',') + JSON.stringify(exportStock(cursor.key, cursor.value)))
        first = false
        cursor.continue()
      }
      request.onerror = () => reject(request.error)
    })
  }
}
