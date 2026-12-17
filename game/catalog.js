import { rarities } from './definitions.js'
import { registerType } from './typography.js'
import { potions, bundles } from './content.js'

export const seasoned = {
  id: 'seasoned',
  type: 'Seasoned',
  titles: ['Seasoned'],
  bucket: 'pass',
  pass: true,
  odds: null,
}
export const creator = {
  id: 'creator',
  type: 'Creator',
  titles: ['Creator'],
  bucket: 'legacy',
  image: 'creator',
  music: 'unnamed',
  creator: true,
  discord: true,
  odds: null,
}
export const supporter = {
  id: 'supporter',
  type: 'Supporter',
  titles: ['Supporter'],
  bucket: 'legacy',
  poster: 'art/cards/supporter.png',
  music: 'Petrichor',
  discord: true,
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
for (const r of [...rarities, seasoned, creator, supporter]) {
  r.name = r.type.split(' [')[0]
  r.label = r.discord ? r.name + ' exclusive' : r.pass ? classification : r.type.slice(r.name.length + 2, -1)
  r.rank = r.odds ? r.odds * (r.gate || 1) : Number.MAX_SAFE_INTEGER
  r.entries = r.titles.map((name) => {
    const id = r.id + ':' + name
    const entry = { id, name, r }
    registerType(entry)
    titles.set(id, entry)
    return entry
  })
  groups.set(r.id, r)
}
export const supporterId = supporter.entries[0].id
export const collection = [...titles.values()]
// Kept only to migrate saved copies from earlier releases.
export const removedTitle = 'lubjubBgImg:LubJub'
// The source table keeps its class order within each named bucket.
export const byClass = Object.keys(buckets).flatMap((key) =>
  collection.filter((t) => t.r.bucket === key),
)
export const art = (r) =>
  r.poster || (r.pass ? 'art/seasoned.webp' : r.image ? 'art/cards/' + r.image + '.webp' : 'art/blackridge.svg')
const animatedPosters = new Set(['equinox', 'geezer', 'tidwav'])
export const animatedArt = (r) =>
  animatedPosters.has(r.image) ? 'art/motion/' + r.image + '.gif' : art(r)
// Horizontal midpoint of the printed title and odds in the 1440px poster set.
// Other artwork is centered in its frame.
const posterMidpoints = {
  ashfall: 646,
  blizzard: 676,
  bracken: 650,
  breeze: 710,
  brook: 654,
  cavern: 658,
  cinder: 708,
  compass: 652,
  crosswind: 674,
  deadwind: 662,
  deepwater: 650,
  dreadwood: 672,
  driftwood: 676,
  drizzle: 654,
  duststorm: 658,
  earthbound: 654,
  echoes: 652,
  ember: 654,
  evergreen: 664,
  fable: 648,
  faulted: 708,
  finalhour: 668,
  firefly: 676,
  firestorm: 640,
  footprint: 682,
  footstep: 718,
  frostbite: 656,
  goldleaf: 656,
  granite: 660,
  graveyard: 682,
  grove: 644,
  harbor: 654,
  headstone: 712,
  hearth: 688,
  highland: 662,
  highwater: 658,
  hinterland: 648,
  hollow: 652,
  ironclad: 664,
  ironwood: 634,
  kindling: 720,
  laneway: 672,
  lantern: 716,
  lanternlight: 682,
  lastlight: 636,
  longwinter: 618,
  mariner: 716,
  meadow: 684,
  mistfall: 636,
  monsoon: 664,
  moonrise: 682,
  murmur: 658,
  nightfaller: 714,
  northstar: 700,
  northwind: 676,
  overgrowth: 652,
  pebble: 686,
  pollen: 696,
  raindrop: 666,
  ravenwood: 680,
  redwood: 646,
  ridgeway: 670,
  rustle: 666,
  sandstorm: 648,
  seabound: 658,
  shadowfall: 642,
  shoreline: 710,
  skyline: 658,
  stonegate: 662,
  stoneheart: 664,
  stonewall: 658,
  stormfront: 674,
  sunbreak: 656,
  sundial: 688,
  sunstone: 680,
  tangle: 650,
  thicket: 650,
  thunder: 708,
  tidefall: 660,
  timber: 652,
  wayfarer: 646,
  wellspring: 666,
  wildfire: 644,
  wildlands: 658,
  wildwood: 700,
  willow: 656,
  windward: 656,
  wonder: 700,
  worldend: 708,
}
export function posterCenter(path) {
  const name = path.match(/cards\/([^/]+)\.webp$/)?.[1]
  return (posterMidpoints[name] ?? 720) / 1440
}
export const item = (name) => 'art/items/' + name + '.webp'
export const track = (name) => 'art/music/' + name + '.mp3'
export const playable = (r, active) =>
  !r.legacy && !r.pass && !r.discord && !r.descended && (!r.event || active.includes(r.event))
