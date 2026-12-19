import { collection, titles, removedTitle, supporterId } from './catalog.js'
import { passId } from './pass.js'

export const BLOCK = 256
const STRIDE = 25
const PAGE_BYTES = BLOCK * STRIDE
const PAGE_SIZE = 72
const ALIVE = 1
const LOCKED = 2
const blockOf = (serial) => Math.floor(serial / BLOCK)
const keyOf = (id, block) => id + '\0' + block
const isCount = (n) => Number.isSafeInteger(n) && n >= 0
const order = new Intl.Collator('en')
const rarityPriority = (r) => r.discord ? 2 : r.gate ? 1 : 0
const ranked = [...collection].sort((a, b) =>
  rarityPriority(b.r) - rarityPriority(a.r) || b.r.rank - a.r.rank || order.compare(a.r.id, b.r.id),
)
const named = [...collection].sort((a, b) => order.compare(a.name, b.name))
const recentFirst = (a, b) =>
  (b.time ?? -1) - (a.time ?? -1) ||
  (b.roll ?? -1) - (a.roll ?? -1) ||
  (a.id === b.id ? b.serial - a.serial : a.id < b.id ? -1 : 1)
const special = (r) => r.pass || r.discord || r.gate || r.descended || r.legacy || r.event
export const stockAbility = (s, id) =>
  (s.owned[id] || 0) - (s.stock?.locks[id] || 0) - Number(s.equipped === id && !s.stock?.equippedLocked)

function readCopy(buffer, id, serial) {
  const offset = (serial % BLOCK) * STRIDE
  const view = new DataView(buffer)
  const flags = view.getUint8(offset)
  if (!(flags & ALIVE)) return null
  const known = (delta) => {
    const number = view.getFloat64(offset + delta, true)
    return Number.isNaN(number) ? null : number
  }
  return { id, serial, roll: known(1), time: known(9), luck: known(17), locked: !!(flags & LOCKED) }
}
function writeCopy(buffer, serial, data) {
  const offset = (serial % BLOCK) * STRIDE
  const view = new DataView(buffer)
  view.setUint8(offset, data ? ALIVE | (data.locked ? LOCKED : 0) : 0)
  view.setFloat64(offset + 1, data?.roll ?? NaN, true)
  view.setFloat64(offset + 9, data?.time ?? NaN, true)
  view.setFloat64(offset + 17, data?.luck ?? NaN, true)
}
function populated(buffer) {
  const bytes = new Uint8Array(buffer)
  for (let i = 0; i < bytes.length; i += STRIDE) if (bytes[i] & ALIVE) return true
  return false
}

export function validateStockMeta(s) {
  const inv = s.stock
  if (inv === undefined) return true
  if (
    !inv ||
    typeof inv !== 'object' ||
    !inv.heads ||
    !inv.locks ||
    typeof inv.equippedLocked !== 'boolean'
  )
    return false
  if (
    Object.entries(inv.heads).some(([id, n]) => !titles.has(id) || !isCount(n) || n < (s.owned[id] || 0))
  )
    return false
  if (Object.entries(s.owned).some(([id, n]) => n > (inv.heads[id] || 0))) return false
  if (
    Object.entries(inv.locks).some(([id, n]) => !titles.has(id) || !isCount(n) || n > (s.owned[id] || 0))
  )
    return false
  return s.equipped
    ? isCount(inv.equipped) && inv.equipped < inv.heads[s.equipped]
    : inv.equipped === null && !inv.equippedLocked
}

export class Stock {
  constructor(state, store, slot) {
    this.state = state
    this.store = store
    this.slot = slot
    this.pending = new Map()
    this.changes = new Map()
    this.recent = new Map()
    this.initial = state.stock === undefined
    this.meta = state.stock ??= { heads: {}, locks: {}, equipped: null, equippedLocked: false }
  }

  add(id, copy = {}) {
    const serial = this.meta.heads[id] || 0
    this.meta.heads[id] = serial + 1
    if (copy.locked) this.meta.locks[id] = (this.meta.locks[id] || 0) + 1
    const group = this.pending.get(id) || { first: serial, copies: [] }
    group.copies.push(copy)
    this.pending.set(id, group)
    return serial
  }
  // Reconstruct individual v1 copies. Early v2 only kept counts and a short
  // log, so its stacks supply copies with unknown metadata.
  rebuild() {
    if (!this.initial) return
    const original = new Map()
    for (const copy of this.state.originalCopies || []) {
      if (!original.has(copy.id)) original.set(copy.id, [])
      original.get(copy.id).push(copy)
    }
    for (const [id, count] of Object.entries(this.state.owned)) {
      if (!count) continue
      const existing = original.get(id) || []
      for (let i = 0; i < count; i++) {
        const copy = existing[i] || { locked: this.state.favorites.includes(id) }
        const serial = this.add(id, copy)
        if (id === this.state.equipped && (copy.equipped || this.meta.equipped === null))
          this.equip(id, serial, !!copy.locked)
      }
    }
  }
  keepSeasoned() {
    if (this.state.owned[passId] && !this.meta.heads[passId]) {
      const found = this.state.discoveries[passId]
      this.add(passId, { roll: found?.roll, luck: found?.luck, time: found?.time })
    }
  }
  async page(id, block) {
    const token = keyOf(id, block)
    if (this.changes.has(token)) return this.changes.get(token)
    const key = [id, block]
    const before =
      this.initial || this.slot === 'empty' ? null : await this.store.readStock(key, this.slot)
    return { key, before: before || null, data: before?.slice(0) || new ArrayBuffer(PAGE_BYTES) }
  }
  async flush() {
    for (const [id, group] of this.pending) {
      let serial = group.first,
        i = 0
      while (i < group.copies.length) {
        const block = blockOf(serial)
        const page = await this.page(id, block)
        const end = Math.min(group.copies.length, i + BLOCK - (serial % BLOCK))
        while (i < end) writeCopy(page.data, serial++, group.copies[i++])
        this.changes.set(keyOf(id, block), page)
      }
    }
    this.pending.clear()
  }
  updates() {
    return [...this.changes.values()].map(({ key, before, data }) => [
      key,
      before,
      populated(data) ? data : null,
    ])
  }
  committed() {
    this.initial = false
    this.slot = undefined
    for (const { key } of this.changes.values()) this.recent.delete(key[0])
    this.changes.clear()
  }
  async copy(id, serial, page = undefined) {
    if (!titles.has(id) || !isCount(serial) || serial >= this.meta.heads[id]) return null
    const buffer = page?.data || (await this.page(id, blockOf(serial))).data
    return readCopy(buffer, id, serial)
  }
  equip(id, serial, locked) {
    this.state.equipped = id
    this.meta.equipped = serial
    this.meta.equippedLocked = locked
  }
  async lock(id, serial) {
    const block = blockOf(serial)
    const page = await this.page(id, block)
    const copy = await this.copy(id, serial, page)
    if (!copy) return false
    copy.locked = !copy.locked
    this.meta.locks[id] = (this.meta.locks[id] || 0) + (copy.locked ? 1 : -1)
    if (this.state.equipped === id && this.meta.equipped === serial)
      this.meta.equippedLocked = copy.locked
    writeCopy(page.data, serial, copy)
    this.changes.set(keyOf(id, block), page)
    return true
  }
  drop(copy, page) {
    const { id, serial } = copy
    if (id === passId || titles.get(id).r.discord || copy.locked || (this.state.equipped === id && this.meta.equipped === serial))
      return false
    writeCopy(page.data, serial, null)
    this.changes.set(keyOf(id, blockOf(serial)), page)
    this.state.owned[id]--
    return true
  }
  async discard(id, serial) {
    const page = await this.page(id, blockOf(serial))
    const copy = await this.copy(id, serial, page)
    return !!copy && this.drop(copy, page)
  }
  async consume(id, n) {
    if (n <= 0) return 0
    let left = n
    // Prefer the oldest copies. The recipe was checked against the protected
    // counts before deletion, and all writes land in the same transaction.
    for await (const [block] of this.store.scanStock(id, 0, 'next')) {
      const page = await this.page(id, block)
      for (let i = block * BLOCK; i < (block + 1) * BLOCK && left; i++) {
        const data = readCopy(page.data, id, i)
        if (data && this.drop(data, page)) left--
      }
      if (!left) break
    }
    return n - left
  }

  // Copies are stored in separate append-only streams per title. Keep just the
  // closest page per stream so Auto Roll only has to reread changed titles.
  async recentRows(ids, locked, anchor, back) {
    const cursor = JSON.stringify([locked, anchor, back])
    if (cursor !== this.recentCursor) {
      this.recent.clear()
      this.recentCursor = cursor
    }
    const compare = back ? (a, b) => recentFirst(b, a) : recentFirst
    const parts = await Promise.all(ids.map(async (id) => {
      if (this.recent.has(id)) return this.recent.get(id)
      const rows = []
      const head = blockOf(this.meta.heads[id] - 1)
      for await (const [block, data] of this.store.scanStock(id, head, 'prev')) {
        let pastAnchor = false
        for (let i = BLOCK - 1; i >= 0; i--) {
          const row = readCopy(data, id, block * BLOCK + i)
          if (!row) continue
          if (anchor && compare(row, anchor) <= 0) {
            if (back && row.time !== null && row.time < anchor.time) pastAnchor = true
            continue
          }
          if (!locked || row.locked) rows.push(row)
        }
        rows.sort(compare)
        if (rows.length > PAGE_SIZE) {
          rows.length = PAGE_SIZE + 1
          // Legacy copies without timestamps can arrive in any roll order.
          if (!back && rows.at(-1).time !== null) break
        }
        if (pastAnchor) break
      }
      this.recent.set(id, rows)
      return rows
    }))
    return parts.flat().sort(compare).slice(0, PAGE_SIZE + 1)
  }
  async query({ search, scope, sort, locked, anchor, back }, supporterAccess = false) {
    const text = String(search || '')
      .toLowerCase()
      .trim()
      .slice(0, 100)
    let ids = (sort === 'Name' ? named : ranked)
      .filter(
        ({ id, name, r }) =>
          this.state.owned[id] &&
          (id !== supporterId || supporterAccess) &&
          (!locked || this.meta.locks[id]) &&
          (scope !== 'Regular' || !special(r)) &&
          (scope !== 'Special' || special(r)) &&
          (text === '' || (name + ' ' + r.name).toLowerCase().includes(text)),
      )
      .map((t) => t.id)
    const total = ids.reduce((n, id) => n + (locked ? this.meta.locks[id] : this.state.owned[id]), 0)
    const rows = sort === 'Recent'
      ? await this.recentRows(ids, locked, anchor, back)
      : sort === 'Rarity'
        ? await this.rarityRows(ids, locked, anchor, back)
        : await this.groupedRows(ids, locked, anchor, back)
    const more = rows.length > PAGE_SIZE
    if (more) rows.pop()
    if (back) rows.reverse()
    return { rows, total, before: back ? more : !!anchor, after: back ? !!anchor : more }
  }
  async rarityRows(ids, locked, anchor, back) {
    // A rarity can roll several names. Merge their streams by time, including
    // legacy copies migrated out of serial order.
    const groups = new Map()
    for (const id of ids) {
      const rarity = titles.get(id).r
      if (!groups.has(rarity)) groups.set(rarity, [])
      groups.get(rarity).push(id)
    }
    const ordered = [...groups.keys()]
    if (back) ordered.reverse()
    const start = titles.get(anchor?.id)?.r
    const rows = []
    for (const rarity of ordered.slice(Math.max(0, ordered.indexOf(start)))) {
      const copies = await this.recentRows(groups.get(rarity), locked, rarity === start ? anchor : null, back)
      rows.push(...copies.slice(0, PAGE_SIZE + 1 - rows.length))
      if (rows.length > PAGE_SIZE) break
    }
    return rows
  }
  async groupedRows(ids, locked, anchor, back) {
    if (back) ids.reverse()
    const index = anchor ? ids.indexOf(anchor.id) : -1
    if (index >= 0) ids = ids.slice(index)
    const rows = []
    for (const id of ids) {
      const initial =
        id === anchor?.id ? anchor.serial + (back ? 1 : -1) : back ? 0 : (this.meta.heads[id] || 0) - 1
      if (initial < 0 || initial >= this.meta.heads[id]) continue
      for await (const [block, data] of this.store.scanStock(
        id,
        blockOf(initial),
        back ? 'next' : 'prev',
      )) {
        const from = block * BLOCK
        const first = back ? Math.max(from, initial) : Math.min(from + BLOCK - 1, initial)
        for (let i = first; i >= from && i < from + BLOCK; i += back ? 1 : -1) {
          const value = readCopy(data, id, i)
          if (value && (!locked || value.locked)) rows.push(value)
          if (rows.length > PAGE_SIZE) break
        }
        if (rows.length > PAGE_SIZE) break
      }
      if (rows.length > PAGE_SIZE) break
    }
    return rows
  }
}

function checksum(bytes) {
  let hash = 0x811c9dc5
  for (const byte of bytes) hash = Math.imul(hash ^ byte, 0x01000193)
  return (hash >>> 0).toString(16)
}
export function exportStock(key, buffer) {
  const bytes = new Uint8Array(buffer)
  return [key[0], key[1], checksum(bytes), btoa(String.fromCharCode(...bytes))]
}
export function importStock(state, stock) {
  if (!Array.isArray(stock) || !state.stock) throw Error('Invalid inventory archive')
  const counts = {},
    locks = {},
    keys = new Set(),
    changes = []
  let equipped = false
  for (const pack of stock) {
    if (!Array.isArray(pack) || pack.length !== 4) throw Error('Invalid inventory page')
    const [id, block, hash, encoded] = pack
    if (id === removedTitle) continue
    if (
      !titles.has(id) ||
      !isCount(block) ||
      !state.stock.heads[id] ||
      block * BLOCK >= state.stock.heads[id] ||
      typeof encoded !== 'string' ||
      encoded.length !== 4 * Math.ceil(PAGE_BYTES / 3) ||
      keys.has(keyOf(id, block))
    )
      throw Error('Invalid inventory page')
    keys.add(keyOf(id, block))
    const bytes = Uint8Array.from(atob(encoded), (x) => x.charCodeAt(0))
    if (bytes.length !== PAGE_BYTES || checksum(bytes) !== hash) throw Error('Damaged inventory page')
    for (let i = block * BLOCK; i < (block + 1) * BLOCK; i++) {
      const row = readCopy(bytes.buffer, id, i)
      if (!row) continue
      if (
        i >= state.stock.heads[id] ||
        (row.roll !== null && !isCount(row.roll)) ||
        (row.time !== null && (!isCount(row.time) || row.time >= 8e15)) ||
        (row.luck !== null && (!Number.isFinite(row.luck) || row.luck < 0))
      )
        throw Error('Invalid acquisition metadata')
      counts[id] = (counts[id] || 0) + 1
      if (row.locked) locks[id] = (locks[id] || 0) + 1
      if (id === state.equipped && i === state.stock.equipped)
        equipped = row.locked === state.stock.equippedLocked
    }
    changes.push([[id, block], null, bytes.buffer])
  }
  if (
    !!state.equipped !== equipped ||
    Object.entries(state.owned).some(([id, count]) => (counts[id] || 0) !== count) ||
    Object.entries(counts).some(([id, count]) => state.owned[id] !== count) ||
    Object.entries(state.stock.locks).some(([id, count]) => (locks[id] || 0) !== count) ||
    Object.entries(locks).some(([id, count]) => state.stock.locks[id] !== count)
  )
    throw Error('Inventory totals do not match the save')
  return changes
}
