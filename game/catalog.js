import { rarities } from './definitions.js'
import { potions, bundles } from './content.js'

export const seasoned = {
  id: 'seasoned',
  type: 'Seasoned',
  titles: ['Seasoned'],
  bucket: 'pass',
  pass: true,
  odds: null,
}
export const groups = new Map(),
  titles = new Map()
export const brews = new Map(potions.map((p) => [p.id, p]))
export const packs = new Map(bundles.map((b) => [b.id, b]))
export const classification = "Unnamed's Pass Exclusive"
export const buckets = {
  under100: 'Under 100',
  under1k: 'Under 1K',
  under10k: 'Under 10K',
  under100k: 'Under 100K',
  under1m: 'Under 1M',
  transcendent: 'Transcendent',
  special: 'Gated',
  theDescended: 'Descended',
  goodOldDays: 'Good Old Days',
  eventTitleNew25: 'New Year',
  eventV25: 'Valentine’s',
  eventE25: 'Easter',
  eventS25: 'Summer',
  eventTitleHalloween24: 'Halloween 2024',
  eventTitleHalloween25: 'Halloween 2025',
  eventTitleXmas24: 'Christmas',
  pass: 'Unnamed Pass',
  legacy: 'Legacy',
}
for (const r of [...rarities, seasoned]) {
  r.name = r.type.split(' [')[0]
  r.label = r.pass ? classification : r.type.slice(r.name.length + 2, -1)
  r.rank = r.odds ? r.odds * (r.gate || 1) : Number.MAX_SAFE_INTEGER
  r.entries = r.titles.map((name) => {
    const id = r.id + ':' + name
    const entry = { id, name, r }
    titles.set(id, entry)
    return entry
  })
  groups.set(r.id, r)
}
export const collection = [...titles.values()]
// The source table keeps its class order within each named bucket.
export const byClass = Object.keys(buckets).flatMap((key) =>
  collection.filter((t) => t.r.bucket === key),
)
export const art = (r) =>
  r.pass ? 'art/seasoned.webp' : r.image ? 'art/cards/' + r.image + '.webp' : 'art/blackridge.svg'
export const item = (name) => 'art/items/' + name + '.webp'
export const track = (name) => 'art/music/' + name + '.mp3'
export const playable = (r, active) =>
  !r.legacy && !r.pass && !r.descended && (!r.event || active.includes(r.event))
