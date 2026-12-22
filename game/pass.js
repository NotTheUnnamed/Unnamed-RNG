import { amount, cratePool, earned, payoutItems } from './rewards.js'
import { seasoned } from './catalog.js'
import { calendar, seasonAt, roman } from './calendar.js'

export const passId = seasoned.entries[0].id
export const bundleLevel = 500
export const pendingChoice = (s) =>
  Object.keys(s.bundleChoices).find((number) => s.bundleChoices[number] === null)
export const descendedBundle = 'potionTransactionDescended'
export function bundleLock(pack, s, cal) {
  if (pack.event && !cal.active.some((event) => event.id === pack.event))
    return pack.event === 'winter' ? 'Winter only' : 'Halloween only'
  if (pack.id === descendedBundle) {
    // Older saves recorded only the season that earned the choice.
    let last = s.lastDescendedSeason || 0
    for (const [season, id] of Object.entries(s.bundleChoices))
      if (id === pack.id) last = Math.max(last, Number(season))
    if (last && s.pass.number < last + 10) return 'Available in Season ' + roman(last + 10)
  }
  return ''
}
export const newPass = (number) => ({ number, xp: 0, claimed: 0, curve: 2 })
const overflowCost = 58300
const crateInterval = 25
export function xpFor(level) {
  const n = Math.min(200, level)
  return 300 * n + 145 * n * (n - 1) + (level - n) * overflowCost
}
export function levelOf(xp) {
  if (xp >= xpFor(200)) return 200 + Math.floor((xp - xpFor(200)) / overflowCost)
  return Math.floor((Math.sqrt(155 ** 2 + 580 * xp) - 155) / 290)
}
export function legacyLevel(xp) {
  return xp >= 83600
    ? 200 + Math.floor((xp - 83600) / 820)
    : Math.floor((Math.sqrt(324 + 8 * xp) - 18) / 4)
}
export function upgradePass(p) {
  if (p.curve !== undefined) return
  const level = legacyLevel(p.xp)
  const cost = 20 + Math.min(level, 200) * 4
  const start = level >= 200 ? 83600 + (level - 200) * 820 : 18 * level + 2 * level ** 2
  const fraction = (p.xp - start) / cost
  p.xp = xpFor(level) + Math.floor((xpFor(level + 1) - xpFor(level)) * fraction)
  p.curve = 2
}
// Rotate luck/speed and the grade of the consumable throughout each decade.
// Overflow repeats in 100-level blocks so large catch-up claims stay bounded.
const regular = [
  'fortunePotion2', 'hasteSpoid1', 'speedPotion', 'fortuneSpoid3',
  'hastePotion3', 'fortunePotion1', 'hasteSpoid2', 'hastePotion2', 'luckyPotion',
]
const milestones = ['basicPotion', 'decentPotion', 'hellishPotion', 'decentPotion',
  'masteryElixir', 'hellishPotion', 'masteryElixir', 'boundlessPotion', 'hellishPotion', 'descendentPotion']
const drops = new Map(cratePool.map((drop) => [drop.id, drop]))

export function reward(number, level, supporter = false, state) {
  const pos = level > 200 ? 201 + ((level - 201) % 100) : level
  const milestone = pos % 10 === 0
  const decade = Math.floor((pos - 1) / 10)
  // Shift each decade while keeping the two adjacent rewards distinct.
  const index = (pos - 1 + 2 * decade + number) % regular.length
  const id = milestone ? milestones[decade % 10]
    : pos === 49 ? 'luckyPotion' : pos === 51 ? 'fortunePotion2'
    : regular[index]
  const drop = drops.get(id)
  const stack = drop.grade === 'Common' ? 2 + pos * 2
    : milestone ? (id === 'basicPotion' ? 3 : id === 'decentPotion' ? 2 : 1) * (1 + Math.floor(pos / 100))
    : drop.quantity * (2 + Math.floor(pos / (drop.grade === 'Rare' ? 12 : 8)))
  const items = { [id]: stack }
  // Every tenth tier includes a triple common stack alongside the premium drop.
  if (milestone) items[decade % 2 ? 'luckyPotion' : 'speedPotion'] = 3 * (2 + pos * 2)
  return {
    level,
    grade: drop.grade,
    items: payoutItems(items, supporter, state),
    crates: level % crateInterval === 0 ? amount(1, supporter, state, 'crates') : 0,
    milestone,
    exclusive: level === 200,
    bundle: level === bundleLevel,
  }
}
export function grant(s, items, times = 1, supporter = false) {
  for (const [key, n] of Object.entries(items))
    s.potions[key] = Math.min(Number.MAX_SAFE_INTEGER, (s.potions[key] || 0) + earned(s, key, n, supporter, times))
}
// The claim cursor covers a contiguous prefix. Apply complete overflow cycles
// in one operation even after a very long absence.
export function claim(s, through = levelOf(s.pass.xp), supporter = false) {
  const p = s.pass
  if (!Number.isSafeInteger(through) || through <= p.claimed || through > levelOf(p.xp)) return 0
  const count = through - p.claimed
  for (let i = p.claimed + 1; i <= Math.min(200, through); i++) {
    grant(s, reward(p.number, i).items, 1, supporter)
    if (i === 200) {
      s.completions++
      s.owned[passId] = 1
      s.discoveries[passId] ??= { roll: s.rolls, luck: 1, time: s.clock, unseen: true }
    }
  }
  const start = Math.max(201, p.claimed + 1)
  for (let i = start; i <= Math.min(through, start + 99); i++) {
    grant(s, reward(p.number, i).items, 1 + Math.floor((through - i) / 100), supporter)
  }
  const crates = Math.floor(through / crateInterval) - Math.floor(p.claimed / crateInterval)
  if (crates) {
    const key = calendar(s.clock).halloween ? 'halloweenCrates' : 'crates'
    s[key] = Math.min(Number.MAX_SAFE_INTEGER, s[key] + earned(s, 'crates', 1, supporter, crates))
  }
  // This extra reward is per season, outside the repeating overflow cycle.
  if (p.claimed < bundleLevel && through >= bundleLevel) s.bundleChoices[p.number] ??= null
  p.claimed = through
  return count
}
export function transition(s, now, supporter = false) {
  const number = seasonAt(now).number
  if (number <= s.pass.number) return
  const auto = claim(s, undefined, supporter)
  const { number: old, xp, claimed: level } = s.pass
  s.archive.unshift({ number: old, xp, level, auto, curve: 2 })
  s.archive.length = Math.min(60, s.archive.length)
  s.pass = newPass(number)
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
