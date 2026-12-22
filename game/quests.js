import { brews } from './catalog.js'
import { addXP, amount } from './rewards.js'
import { grant } from './pass.js'

export const boardXP = 500
export const dailyCrates = 20
export const DAY = 86_400_000
export const utcDay = (time) => Math.floor(time / DAY)

const families = [
  ['rolls', 'Roll % times', [25, 50, 100, 150, 240, 350, 500, 750]],
  ['manual', 'Roll manually % times', [12, 30, 60, 100]],
  ['online', 'Play for % minutes', [4, 8, 12, 18, 24, 30, 40, 50], 60_000],
  ['unboosted', 'Roll % times without a luck potion', [15, 35, 70, 110]],
  ['boosted', 'Roll % times with extra luck', [20, 50, 75, 100]],
  ['quick', 'Roll % times with extra speed', [20, 50, 75, 100]],
  ['uncommon', 'Roll % titles at 1 in 13 or higher', [3, 7, 12, 20]],
  ['rare', 'Roll % titles at 1 in 100 or higher', [1, 2, 4, 8]],
  ['luckPotion', 'Use % luck potions', [1, 2, 3, 5]],
  ['speedPotion', 'Use % speed potions', [1, 2, 3, 5]],
  ['mixed', 'Use % potions of any kind', [1, 2, 3, 5]],
]
const pool = [
  'luckyPotion',
  'speedPotion',
  'fortuneSpoid1',
  'hasteSpoid1',
  'fortuneSpoid2',
  'hasteSpoid2',
  'fortunePotion1',
  'hastePotion1',
]
export const quests = new Map()
families.forEach(([metric, label, goals, unit = 1], family) => {
  goals.forEach((goal, index) => {
    const key = metric + '-' + goal
    const text = goal === 1 ? label.replace('potions', 'potion').replace('titles', 'title') : label
    quests.set(key, {
      key,
      metric,
      family,
      label: text.replace('%', goal),
      goal: goal * unit,
      xp: 50 + index * 20,
      unit,
      items: { [pool[(family * 3 + index) % pool.length]]: 2 + index },
    })
  })
})
const allQuests = [...quests.values()]

function dayWord() {
  return crypto.getRandomValues(new Uint32Array(1))[0]
}
function idAt(seed, day, slot, attempt, excluded, familySet) {
  const candidates = allQuests.filter((q) => !excluded.has(q.key) && !familySet.has(q.family))
  let hash =
    (seed ^
      Math.imul(day, 0x9e3779b9) ^
      Math.imul(slot + 1, 0xa511e9b3) ^
      Math.imul(attempt + 1, 0x85ebca6b)) >>>
    0
  hash = Math.imul(hash ^ (hash >>> 16), 0x21f0aaad)
  hash = Math.imul(hash ^ (hash >>> 15), 0x735a2d97)
  return candidates[((hash ^ (hash >>> 15)) >>> 0) % candidates.length]
}
function freshSlot(q) {
  return { id: q.key, progress: 0, claimed: false }
}
export function startDay(day, seed = dayWord(), streak = 0, best = 0) {
  const board = { day, seed, streak, best, complete: false, rerolls: 2, used: [], slots: [] }
  const families = new Set()
  for (let i = 0; i < 4; i++) {
    const q = idAt(seed, day, i, 0, new Set(board.used), families)
    families.add(q.family)
    board.used.push(q.key)
    board.slots.push(freshSlot(q))
  }
  return board
}
const ceiling = BigInt(Number.MAX_SAFE_INTEGER)
export function questAmount(amount, streak) {
  const groups = Math.floor(streak / 7)
  if (groups > 380) return Number.MAX_SAFE_INTEGER
  const div = 10n ** BigInt(groups)
  // Round to the nearest potion. The daily base is high enough that day 7 shows an increase.
  const earned = (BigInt(amount) * 11n ** BigInt(groups) + div / 2n) / div
  return Number(earned > ceiling ? ceiling : earned)
}
export const rewardStreak = (board) => board.streak + (board.complete ? 0 : 1)
export function questReward(board, slot) {
  if (slot.reward) return slot.reward
  return Object.fromEntries(
    Object.entries(quests.get(slot.id).items).map(([id, n]) => [
      id,
      questAmount(n * 3, rewardStreak(board)),
    ]),
  )
}
export function markQuest(board, metric, amount) {
  for (const slot of board.slots) {
    const q = quests.get(slot.id)
    if (q.metric !== metric || slot.progress === q.goal) continue
    slot.progress = Math.min(q.goal, slot.progress + amount)
    if (slot.progress === q.goal) slot.reward = questReward(board, slot)
  }
  if (!board.complete && board.slots.every((slot) => slot.reward)) {
    board.complete = true
    board.streak++
    board.best = Math.max(board.best, board.streak)
    return true
  }
  return false
}
export function markQuestRoll(board, r, auto, mods) {
  const baseline = mods.potionLuck === 0
  const rank = r.odds || 100
  let completed = false
  for (const slot of board.slots) {
    const { metric, goal } = quests.get(slot.id)
    if (slot.progress >= goal) continue
    if (
      metric === 'rolls' ||
      (metric === 'manual' && !auto) ||
      (metric === 'unboosted' && baseline) ||
      (metric === 'boosted' && !baseline) ||
      (metric === 'quick' && mods.speed > 0) ||
      (metric === 'uncommon' && rank >= 13) ||
      (metric === 'rare' && rank >= 100)
    )
      completed = markQuest(board, metric, 1) || completed
  }
  return completed
}
export function claimQuest(state, index, supporter = false) {
  const slot = state.daily.slots[index]
  if (!slot?.reward || slot.claimed) return false
  grant(state, slot.reward, 1, supporter)
  addXP(state, quests.get(slot.id).xp, supporter)
  slot.claimed = true
  return true
}
export function rerollQuest(board, index) {
  const slot = board.slots[index]
  if (!slot || slot.reward || !board.rerolls) return false
  const families = new Set(board.slots.filter((_, i) => i !== index).map((s) => quests.get(s.id).family))
  const q = idAt(board.seed, board.day, index, 3 - board.rerolls, new Set(board.used), families)
  board.slots[index] = freshSlot(q)
  board.used.push(q.key)
  board.rerolls--
  return true
}
export function reconcileDay(state, day, supporter = false) {
  const old = state.daily
  if (day <= old.day) return 0
  let grants = 0
  old.slots.forEach((_, i) => {
    if (claimQuest(state, i, supporter)) grants++
  })
  state.daily = startDay(day, old.seed, day === old.day + 1 && old.complete ? old.streak : 0, old.best)
  return grants
}
// Keep the most advanced version of a board from the same profile.
// Imports from another profile bring their own seeded board and streak.
export function mergeDaily(current, imported) {
  if (current.seed !== imported.seed || current.day !== imported.day) return imported
  const base =
    current.complete !== imported.complete
      ? current.complete
        ? current
        : imported
      : current.rerolls <= imported.rerolls
        ? current
        : imported
  const other = base === current ? imported : current
  const board = structuredClone(base)
  board.slots = board.slots.map((slot) => {
    const matching = other.slots.find((quest) => quest.id === slot.id)
    if (!matching) return slot
    const furthest = matching.progress > slot.progress ? { ...matching } : slot
    furthest.claimed = slot.claimed || matching.claimed
    return furthest
  })
  board.complete = board.slots.every((slot) => slot.reward)
  board.streak =
    Math.max(current.streak - Number(current.complete), imported.streak - Number(imported.complete)) +
    Number(board.complete)
  board.best = Math.max(current.best, imported.best, board.streak)
  return board
}
export function validDaily(d, time) {
  const n = (x) => Number.isSafeInteger(x) && x >= 0
  return (
    d &&
    d.day === utcDay(time) &&
    n(d.seed) &&
    d.seed <= 0xffffffff &&
    n(d.streak) &&
    n(d.best) &&
    d.streak <= d.best &&
    typeof d.complete === 'boolean' &&
    (d.halloweenCrate === undefined || typeof d.halloweenCrate === 'boolean') &&
    (d.crateCount === undefined || [1, 2, dailyCrates, amount(dailyCrates, true)].includes(d.crateCount)) &&
    n(d.rerolls) &&
    d.rerolls <= 2 &&
    Array.isArray(d.used) &&
    d.used.length === 6 - d.rerolls &&
    new Set(d.used).size === d.used.length &&
    d.used.every((x) => quests.has(x)) &&
    Array.isArray(d.slots) &&
    d.slots.length === 4 &&
    new Set(d.slots.map((x) => x?.id)).size === 4 &&
    d.slots.every((slot) => {
      const q = quests.get(slot?.id)
      if (
        !q ||
        !d.used.includes(slot.id) ||
        !n(slot.progress) ||
        slot.progress > q.goal ||
        typeof slot.claimed !== 'boolean' ||
        (slot.progress === q.goal) !== !!slot.reward ||
        (slot.claimed && !slot.reward)
      )
        return false
      return (
        !slot.reward ||
        (Object.keys(slot.reward).length === 1 &&
          Object.entries(slot.reward).every(
            ([id, qty]) => brews.has(id) && id in q.items && n(qty) && qty > 0,
          ))
      )
    }) &&
    d.complete === d.slots.every((x) => !!x.reward)
  )
}
