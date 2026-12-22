import { brews, creator, supporter } from './catalog.js'
import { crateTypes } from './rewards.js'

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
const supporterUpdateGift = {
  id: 'roster-thank-you-1',
  items: {
    [crateTypes.Halloween.key]: 20,
    [crateTypes.Potion.key]: 50,
    descendentPotion: 10,
    luckyPotion: 100_000,
    speedPotion: 100_000,
  },
}
const supporterWelcomeGift = {
  id: 'potion-1',
  previousId: 'crates-1',
  items: { [crateTypes.Potion.key]: 30 },
}

// Each new gift gets its own ID. Keep existing IDs when adding more gifts.
const roles = [
  {
    flag: 'supporter', name: 'Supporter', title: supporter,
    gifts: (account) => [originalSupporters.has(account.id) ? supporterUpdateGift : supporterWelcomeGift],
  },
  { flag: 'owner', name: 'Creator', title: creator },
]
const crates = new Map(Object.values(crateTypes).map((crate) => [crate.key, crate.name]))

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

export function awardRoleRewards(game, account) {
  const { s } = game
  if (s.roleRewards?.accountId !== account.id) delete s.roleRewards
  const newTitles = []
  let awarded = false
  // Award Supporter first so a new Creator finishes with Creator equipped.
  for (const { flag, name, title, gifts } of roles) {
    if (account[flag] !== true) continue
    const { receipts } = (s.roleRewards ??= { accountId: account.id, receipts: {} })
    const receive = (id, items) => {
      receipts[id] = items.length ? { role: name, items } : null
      awarded ||= items.length > 0
    }
    if (title) {
      const t = awardDiscordTitle(game, title)
      const id = flag + ':title'
      if (!Object.hasOwn(receipts, id)) {
        if (t) newTitles.push(t)
        receive(id, t ? [[1, t.name + ' title']] : [])
      }
    }
    for (const gift of gifts?.(account) ?? []) {
      const id = flag + ':' + gift.id
      if (Object.hasOwn(receipts, id)) continue
      if (gift.previousId && Object.hasOwn(receipts, flag + ':' + gift.previousId)) continue
      const items = []
      for (const [key, quantity] of Object.entries(gift.items)) {
        const crate = crates.get(key)
        const inventory = crate ? s : s.potions
        const before = inventory[key] || 0
        inventory[key] = Math.min(Number.MAX_SAFE_INTEGER, before + quantity)
        if (inventory[key] > before) items.push([inventory[key] - before, crate || brews.get(key).name])
      }
      receive(id, items)
    }
  }
  return { newTitles, awarded }
}
