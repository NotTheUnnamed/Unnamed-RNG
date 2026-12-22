import { brews, creator, supporter } from './catalog.js'
import { crateTypes } from './rewards.js'

// Each new gift gets its own ID. Keep existing IDs when adding more gifts.
const roles = [
  {
    flag: 'supporter', name: 'Supporter', title: supporter,
    gifts: [
      { id: 'potion-1', items: { [crateTypes.Potion.key]: 20 } },
      { id: 'halloween-1', halloween: true, items: { [crateTypes.Halloween.key]: 10 } },
    ],
  },
  { flag: 'owner', name: 'Creator', title: creator, gifts: [] },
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
    for (const gift of gifts) {
      // The original combined gift already included both batches.
      if (Object.hasOwn(receipts, 'supporter:crates-1')) continue
      if (gift.halloween && !game.calendar.halloween) continue
      const id = flag + ':' + gift.id
      if (Object.hasOwn(receipts, id)) continue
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
