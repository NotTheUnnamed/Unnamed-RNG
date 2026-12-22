import { brews, creator, packs, supporter } from './catalog.js'
import { crateTypes } from './rewards.js'
import { rolloverOffset } from './calendar.js'
import { responseTime } from './deployment.js'

// Snapshot of the verified Supporter roster at release, including the Creator.
// Leave this list fixed when adding future Supporters to the Discord backend.
const originalSupporters = new Set([
  '848614538873405480',
  '1001560164635258900',
  '855777460163444817',
  '1248988886605103222',
  '478866862537441291',
  '1069010374206169088',
  '1208538859403485254',
  '611204110955446301',
])
const joinInWindow = 24 * 60 * 60 * 1000
const supporterWelcomeGift = {
  id: 'potion-1',
  previousId: 'crates-1',
  items: { [crateTypes.Potion.key]: 30 },
}

export const monthlyBundle = packs.get('potionTransactionStarter')
export const rewardMonth = (time) => new Date(time - rolloverOffset)
const monthKey = (time) => 'supporter:monthly-' + rewardMonth(time).toISOString().slice(0, 7)
export const monthlyClaimed = (s, time) => Object.hasOwn(s.roleRewards?.receipts ?? {}, monthKey(time))
export const joinInReceipt = (id) => 'supporter:' + (id === 'roster-thank-you-1' ? id : 'join-in-' + id)

export function activeJoinInReward(time, accountId, rewards) {
  let latest
  for (const reward of rewards)
    if (reward.publishedAt <= time && (!latest || reward.publishedAt >= latest.publishedAt)) latest = reward
  if (!latest || time >= latest.publishedAt + joinInWindow) return
  if (!latest.accounts || latest.accounts.has(accountId)) return latest
}

export function joinInActivity(time, rewards) {
  return rewards.filter((reward) => reward.publishedAt <= time)
    .sort((a, b) => b.publishedAt - a.publishedAt)
    .slice(0, 2)
    .map((reward, i, recent) => ({
      ...reward,
      endsAt: Math.min(reward.publishedAt + joinInWindow, recent[i - 1]?.publishedAt ?? Infinity),
    }))
}

const roles = [
  { flag: 'supporter', name: 'Supporter', title: supporter },
  { flag: 'owner', name: 'Creator', title: creator },
]
const crates = new Map(Object.values(crateTypes).map((crate) => [crate.key, crate.name]))

export function parseJoinInRewards(data) {
  const ids = new Set()
  if (!Array.isArray(data)) throw Error('Invalid Supporter reward list.')
  return data.map((gift) => {
    const publishedAt = Date.parse(gift?.publishedAt)
    const { id, name, roster, items } = gift ?? {}
    if (typeof id !== 'string' || !/^[a-z0-9-]+$/.test(id) || ids.has(id) ||
        typeof name !== 'string' || !name.trim() || !Number.isFinite(publishedAt) ||
        (roster !== undefined && roster !== 'original') ||
        !items || typeof items !== 'object' || Array.isArray(items) || !Object.keys(items).length ||
        !Object.entries(items).every(([key, count]) => (crates.has(key) || brews.has(key)) &&
          Number.isSafeInteger(count) && count > 0))
      throw Error('Invalid Supporter join-in gift.')
    ids.add(id)
    return { id, name, publishedAt, accounts: roster === 'original' ? originalSupporters : undefined, items }
  })
}

export async function fetchJoinInRewards() {
  const url = new URL('./supporter-gifts.json', import.meta.url)
  url.searchParams.set('minute', Math.floor(Date.now() / 60_000))
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(3500) })
  const time = responseTime(response)
  return { time, rewards: parseJoinInRewards(await response.json()) }
}

function creditGift(s, accountId, id, items) {
  const { receipts } = (s.roleRewards ??= { accountId, receipts: {} })
  if (Object.hasOwn(receipts, id)) return false
  const credited = []
  for (const [key, quantity] of Object.entries(items)) {
    const crate = crates.get(key)
    const inventory = crate ? s : s.potions
    const before = inventory[key] || 0
    inventory[key] = Math.min(Number.MAX_SAFE_INTEGER, before + quantity)
    if (inventory[key] > before) credited.push([inventory[key] - before, crate || brews.get(key).name])
  }
  receipts[id] = credited.length ? { role: 'Supporter', items: credited } : null
  return true
}

export function claimMonthlyBundle(game, account, time) {
  const { s } = game
  if (account.supporter !== true || !Number.isFinite(time) ||
      (s.roleRewards && s.roleRewards.accountId !== account.id)) return false
  return creditGift(s, account.id, monthKey(time), monthlyBundle.items)
}

export function awardDiscordTitle(game, group) {
  const { s } = game
  const t = group.entries[0]
  if (s.owned[t.id]) return
  const record = { roll: s.rolls, luck: 1, time: s.clock }
  s.owned[t.id] = 1
  s.discoveries[t.id] = { ...record, unseen: true }
  const serial = game.onCopy(t.id, record)
  s.equipped = t.id
  s.stock.equipped = serial
  s.stock.equippedLocked = false
  game.note(t.name + ' title unlocked')
  return t
}

export function awardRoleRewards(game, account, { time, rewards = [] } = {}) {
  const { s } = game
  if (s.roleRewards?.accountId !== account.id) delete s.roleRewards
  const newTitles = []
  let awarded = false
  // Award Supporter first so a new Creator finishes with Creator equipped.
  for (const { flag, name, title } of roles) {
    if (account[flag] !== true) continue
    const { receipts } = (s.roleRewards ??= { accountId: account.id, receipts: {} })
    const t = awardDiscordTitle(game, title)
    const id = flag + ':title'
    if (!Object.hasOwn(receipts, id)) {
      if (t) newTitles.push(t)
      receipts[id] = t ? { role: name, items: [[1, t.name + ' title']] } : null
      awarded ||= !!t
    }
  }
  if (account.supporter === true) {
    const welcome = supporterWelcomeGift
    if (!originalSupporters.has(account.id) && !Object.hasOwn(s.roleRewards.receipts, 'supporter:' + welcome.previousId))
      awarded = creditGift(s, account.id, 'supporter:' + welcome.id, welcome.items) || awarded
    const gift = activeJoinInReward(time, account.id, rewards)
    if (gift) awarded = creditGift(s, account.id, joinInReceipt(gift.id), gift.items) || awarded
  }
  return { newTitles, awarded }
}
