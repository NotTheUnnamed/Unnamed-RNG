import { achievements, collectors, luckTiers, speedTiers } from './content.js'
import { groups, titles, brews } from './catalog.js'
import { integer } from './rng.js'

export const maxCrates = 5

// Fractional single-unit payouts (including ordinary roll XP) accumulate
// separately per item so a run of small rewards still earns the full bonus.
export function amount(n, supporter, s, key) {
  if (!supporter) return n
  if (n === 1) return (s?.bonus?.[key] || 0) >= 7 ? 2 : 1
  return Math.min(Number.MAX_SAFE_INTEGER, Math.round(n * 13 / 10))
}
export function payoutItems(items, supporter, s) {
  return Object.fromEntries(Object.entries(items).map(([id, n]) => [id, amount(n, supporter, s, id)]))
}
export function earned(s, key, n, supporter, times = 1) {
  if (!supporter || n !== 1) return amount(n, supporter) * times
  const bonus = s.bonus ??= {}
  const tenths = (bonus[key] || 0) + times * 3
  bonus[key] = tenths % 10
  return times + Math.floor(tenths / 10)
}
export function addXP(s, n, supporter) {
  const xp = earned(s, 'xp', n, supporter)
  s.pass.xp = Math.min(Number.MAX_SAFE_INTEGER, s.pass.xp + xp)
  return xp
}
export function rollXP(rank) {
  if (rank < 100) return 1
  if (rank < 1000) return 2
  return 5 * 3 ** (Math.floor(Math.log10(rank)) - 3)
}

// Weights are hundredths of a percent. Only regular drops feed the pass and badges.
export const cratePool = [
  ['Common', 'luckyPotion', 25, 2500],
  ['Common', 'speedPotion', 25, 2000],
  ['Uncommon', 'fortuneSpoid1', 6, 900],
  ['Uncommon', 'hasteSpoid1', 6, 850],
  ['Uncommon', 'fortunePotion1', 3, 700],
  ['Uncommon', 'hastePotion1', 3, 650],
  ['Uncommon', 'fortuneSpoid2', 4, 500],
  ['Uncommon', 'hasteSpoid2', 4, 500],
  ['Rare', 'fortuneSpoid3', 3, 300],
  ['Rare', 'hasteSpoid3', 3, 300],
  ['Rare', 'fortunePotion2', 2, 200],
  ['Rare', 'hastePotion2', 2, 200],
  ['Rare', 'fortunePotion3', 2, 125],
  ['Rare', 'hastePotion3', 2, 125],
  ['Legendary', 'basicPotion', 2, 70],
  ['Legendary', 'decentPotion', 1, 50],
  ['Legendary', 'hellishPotion', 1, 15],
  ['Mythic', 'masteryElixir', 1, 7],
  ['Mythic', 'boundlessPotion', 1, 5],
  ['Mythic', 'descendentPotion', 1, 3],
].map(crateEntry)
export const halloweenPool = [
  ['Common', 'luckyPotion', 25, 1500],
  ['Common', 'speedPotion', 25, 1500],
  ['Uncommon', 'fortuneSpoid1', 6, 1000],
  ['Uncommon', 'hasteSpoid1', 6, 1000],
  ['Uncommon', 'fortuneSpoid2', 4, 1000],
  ['Uncommon', 'hasteSpoid2', 4, 1000],
  ['Rare', 'fortuneSpoid3', 3, 500],
  ['Rare', 'hasteSpoid3', 3, 500],
  ['Legendary', 'bloodyPotion', 1, 1500],
  ['Mythic', 'pumpkinPotion', 1, 500],
].map(crateEntry)
function crateEntry([grade, id, quantity, weight]) {
  return { grade, id, quantity, weight }
}

export const grades = ['Common', 'Uncommon', 'Rare', 'Legendary', 'Mythic']
export const gradeOf = Object.fromEntries([...cratePool, ...halloweenPool].map(({ id, grade }) => [id, grade]))
const devPool = [...brews.keys()].map((id) => ({
  id, grade: gradeOf[id], quantity: 1, weight: 10000 / brews.size,
}))
export const crateTypes = {
  Potion: { key: 'crates', name: 'Potion Crate', pool: cratePool },
  Halloween: { key: 'halloweenCrates', name: 'Halloween Crate', pool: halloweenPool, seasonal: true },
  Dev: { key: 'devCrates', name: 'Dev Crate', pool: devPool },
}
export const pools = grades.map((grade) => cratePool.filter((p) => p.grade === grade))
export function drawCrate(ticket, pool = cratePool) {
  if (pool === devPool) return pool[ticket ?? integer(pool.length)]
  ticket ??= integer(10000)
  return pool.find(({ weight }) => (ticket -= weight) < 0)
}

export const badges = [...achievements, ...collectors]
const vault = new Set(['under100k', 'under1m', 'transcendent', 'special', 'theDescended', 'goodOldDays'])
export const inVault = (r) => vault.has(r.bucket)
export function badgeTotals(s) {
  let stored = 0,
    events = 0
  const types = new Set()
  for (const [id, n] of Object.entries(s.owned)) {
    if (!n) continue
    const { r } = titles.get(id)
    if (inVault(r)) stored += n
    if (r.bucket.startsWith('event')) {
      events += n
      types.add(r.bucket)
    }
  }
  return { stored, events, types: types.size }
}
export function badgeProgress(a, s, totals) {
  if (a.count) return [collectors.includes(a) ? s.achievements.length : s.rolls, a.count]
  if (a.timeCount != null) return [Math.floor(s.playMs / 1000), a.timeCount]
  if (a.inventoryCount) return [totals.stored, a.inventoryCount]
  if (a.minEventTitleCount) return [totals.events, a.minEventTitleCount]
  if (a.minDistinctEventBuckets) return [totals.types, a.minDistinctEventBuckets]
  return [Number(s.achievements.includes(a.name)), 1]
}
function prize(a) {
  // Permanent collector tiers apply immediately. Consumables require a claim.
  const luck = luckTiers.find((t) => t.name === a.name)?.value
  const speed = speedTiers.find((t) => t.name === a.name)?.value
  const effort = collectors.includes(a)
    ? a.count * 10000
    : (a.count ??
      (a.timeCount != null
        ? a.timeCount * 2
        : a.inventoryCount
          ? a.inventoryCount * 500
          : (groups.get(a.requiredRarityClass)?.rank ??
            (a.minEventTitleCount || a.minDistinctEventBuckets || 1) * 10000)))
  const tier =
    effort >= 10000000 ? 4 : effort >= 500000 ? 3 : effort >= 10000 ? 2 : effort >= 1000 ? 1 : 0
  const pool = pools[tier]
  const index = [...a.name].reduce((sum, c) => sum + c.codePointAt(0), 0) % pool.length
  const drop = pool[index]
  return { luck, speed, xp: [100, 250, 500, 1000, 2500][tier], items: { [drop.id]: tier === 0 ? 5 : drop.quantity } }
}
export const prizes = new Map(badges.map((a) => [a.name, prize(a)]))
