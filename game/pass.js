import { packs, seasoned } from './catalog.js'
import { seasonAt, roman } from './calendar.js'

export const passId = seasoned.entries[0].id
export function xpFor(level) {
  const n = Math.min(200, level)
  return 20 * n + 2 * n * (n - 1) + (level - n) * 820
}
export function levelOf(xp) {
  if (xp >= xpFor(200)) return 200 + Math.floor((xp - xpFor(200)) / 820)
  return Math.floor((Math.sqrt(324 + 8 * xp) - 18) / 4)
}
const regular = [
  'luckyPotion',
  'speedPotion',
  'fortuneSpoid1',
  'hasteSpoid1',
  'hasteSpoid2',
  'fortuneSpoid2',
]
const enhanced = [
  'fortunePotion1',
  'hastePotion1',
  'basicPotion',
  'decentPotion',
  'fortunePotion2',
  'hastePotion2',
  'hasteSpoid3',
  'fortuneSpoid3',
]
const premium = ['hellishPotion', 'masteryElixir', 'boundlessPotion', 'descendentPotion']
function mix(n) {
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return (n ^ (n >>> 16)) >>> 0
}
export function reward(number, level) {
  const pos = level > 200 ? 201 + ((level - 201) % 100) : level
  const seed = mix(mix(number) ^ pos)
  const best = pos % 100 === 0,
    milestone = pos % 25 === 0
  const tier = milestone ? premium : pos % 5 === 0 ? enhanced : regular
  const amount = milestone
    ? best
      ? 15
      : pos % 50 === 0
        ? 10
        : 5
    : 2 + ((seed >>> 8) % 4) + Math.floor(pos / 75)
  const items = { [tier[seed % tier.length]]: amount }
  let pack
  if (pos % 50 === 0) {
    const id = best
      ? pos === 200
        ? 'Descended'
        : 'WinterFest'
      : ['Starter', 'Hasty', 'HalloweenFrights'][(number + pos / 50) % 3]
    pack = packs.get('potionTransaction' + id)
    for (const [key, n] of Object.entries(pack.items)) items[key] = (items[key] || 0) + n
  }
  return { level, items, pack, milestone, exclusive: level === 200 }
}
export function grant(s, items, times = 1) {
  for (const [key, n] of Object.entries(items))
    s.potions[key] = Math.min(Number.MAX_SAFE_INTEGER, (s.potions[key] || 0) + n * times)
}
// The claim cursor covers a contiguous prefix. Apply complete overflow cycles
// in one operation even after a very long absence.
export function claim(s, through = levelOf(s.pass.xp)) {
  const p = s.pass
  if (!Number.isSafeInteger(through) || through <= p.claimed || through > levelOf(p.xp)) return 0
  const count = through - p.claimed
  for (let i = p.claimed + 1; i <= Math.min(200, through); i++) {
    grant(s, reward(p.number, i).items)
    if (i === 200) {
      s.completions++
      s.owned[passId] = 1
      s.discoveries[passId] ??= { roll: s.rolls, luck: 1, time: s.clock }
    }
  }
  const start = Math.max(201, p.claimed + 1)
  for (let i = start; i <= Math.min(through, start + 99); i++) {
    grant(s, reward(p.number, i).items, 1 + Math.floor((through - i) / 100))
  }
  p.claimed = through
  return count
}
export function transition(s, now) {
  const number = seasonAt(now).number
  if (number <= s.pass.number) return
  const auto = claim(s)
  const { number: old, xp, claimed: level } = s.pass
  s.archive.unshift({ number: old, xp, level, auto })
  s.archive.length = Math.min(60, s.archive.length)
  s.pass = { number, xp: 0, claimed: 0 }
  s.announcement =
    'Season ' +
    roman(number) +
    ' has begun. Season ' +
    roman(old) +
    ' ended at level ' +
    level +
    '. ' +
    auto +
    ' rewards collected automatically.'
}
