import { encode, decode, migrate } from './save.js'

// Each write checks the revision inside the same transaction that publishes
// both the new snapshot and its predecessor, including on lockless browsers.
export class Store {
  async open(legacy, now) {
    this.db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('unnamed-rng-v2', 1)
      request.onupgradeneeded = () => request.result.createObjectStore('saves')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
      request.onblocked = () => reject(Error('Close other game windows and retry.'))
    })
    this.revision = (await this.get('revision')) || 0
    let corrupt = false
    for (const key of ['current', 'previous', 'backup']) {
      const raw = await this.get(key)
      if (!raw) continue
      try {
        const s = await decode(raw, now)
        this.last = raw
        if (corrupt) s.announcement = 'Save recovered from the ' + key + ' snapshot.'
        return s
      } catch {
        corrupt = true
      }
    }
    const s = migrate(legacy, now)
    if (corrupt) s.announcement = 'Damaged saves were set aside. You can import a file in Data / Save.'
    this.quarantine = corrupt
    return s
  }
  get(key) {
    return new Promise((resolve, reject) => {
      const r = this.db.transaction('saves').objectStore('saves').get(key)
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => reject(r.error)
    })
  }
  async write(s, backup = false) {
    const raw = await encode(s)
    await new Promise((resolve, reject) => {
      const tx = this.db.transaction('saves', 'readwrite')
      const store = tx.objectStore('saves')
      const read = store.get('revision')
      read.onsuccess = () => {
        if ((read.result || 0) !== this.revision) {
          tx.abort()
          return
        }
        if (this.quarantine) {
          for (const k of ['current', 'previous', 'backup']) {
            const r = store.get(k)
            r.onsuccess = () => store.put(r.result, 'damaged-' + k)
          }
        }
        store.put(this.revision + 1, 'revision')
        store.put(this.last || raw, 'previous')
        store.put(raw, 'current')
        if (backup || !this.revision) store.put(backup === 'before' ? this.last : raw, 'backup')
      }
      tx.oncomplete = resolve
      tx.onabort = () =>
        reject(tx.error || Error('Another tab has taken over. Close it before retrying.'))
    })
    this.revision++
    this.last = raw
    this.quarantine = false
  }
}
