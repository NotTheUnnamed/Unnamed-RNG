import { pools } from './rewards.js'
import { seasoned } from './catalog.js'
import { seasonAt, roman } from './calendar.js'

export const passId = seasoned.entries[0].id
export const bundleLevel = 500
export const pendingChoice = (s) =>
  Object.keys(s.bundleChoices).find((number) => s.bundleChoices[number] === null)
// 5,831,000 XP is ~24.54 days at 400 ms per roll including milestone XP.
export const newPass = (number) => ({ number, xp: 0, claimed: 0, curve: 2 })
const overflowCost = 58300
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
function mix(n) {
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return (n ^ (n >>> 16)) >>> 0
}
function stackSize(level, tier, drop) {
  // Lucky and Speed gain one bottle per 290 extra XP. Stronger consumables
  // grow more slowly, and the flat overflow cost keeps the 100-level cycle stable.
  const cost = xpFor(level) - xpFor(level - 1)
  const extra = cost - xpFor(1)
  if (tier === 0) return 5 + Math.floor(extra / 290)
  if (tier <= 2) {
    const xpPerStack = tier === 1 ? 7200 : 12000
    return drop.quantity + Math.floor((extra * drop.quantity) / xpPerStack)
  }
  return 1 + Math.floor(cost / (tier === 3 ? 14500 : 29000))
}
export function reward(number, level) {
  const pos = level > 200 ? 201 + ((level - 201) % 100) : level
  const seed = mix(mix(number) ^ pos)
  const tier = pos % 100 === 0 ? 4 : pos % 25 === 0 ? 3 : pos % 5 === 0 ? 2 : seed % 2
  const pool = pools[tier]
  const drop = pool[(seed >>> 1) % pool.length]
  return {
    level,
    grade: drop.grade,
    items: { [drop.id]: stackSize(pos, tier, drop) },
    milestone: tier >= 3,
    exclusive: level === 200,
    bundle: level === bundleLevel,
  }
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
  // This extra reward is per season, outside the repeating overflow cycle.
  if (p.claimed < bundleLevel && through >= bundleLevel) s.bundleChoices[p.number] ??= null
  p.claimed = through
  return count
}
export function transition(s, now) {
  const number = seasonAt(now).number
  if (number <= s.pass.number) return
  const auto = claim(s)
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
