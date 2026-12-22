import { Engine, ingredients } from './engine.js'
import { CloudSave } from './cloud.js'
import { Store } from './storage.js'
import { Stock, importStock, stockAbility } from './stock.js'
import { blank, decode, validate } from './save.js'
import { brews, supporter, supporterId } from './catalog.js'
import { grant, passId } from './pass.js'
import { mergeDaily } from './quests.js'
import { verifiedDiscord } from './discord.js'
import { awardDiscordTitle, awardRoleRewards, claimMonthlyBundle, fetchJoinInRewards } from './role-rewards.js'
import { siteTime } from './deployment.js'

const store = new Store()
let operator, cloud, accountId, firstGuest
let game,
  stock,
  timer,
  lastEvent,
  offset = 0,
  chain = Promise.resolve(),
  stopped = false

// The copy persists with its original timestamp, but a save is never proof of membership.
function playerState(s) {
  if (!s.owned[supporterId] || game.m.supporter) return s
  const withoutTitle = (map) => {
    const copy = { ...map }
    delete copy[supporterId]
    return copy
  }
  const meta = { ...s.stock, heads: withoutTitle(s.stock.heads), locks: withoutTitle(s.stock.locks) }
  const equipped = s.equipped === supporterId ? null : s.equipped
  if (!equipped) {
    meta.equipped = null
    meta.equippedLocked = false
  }
  return {
    ...s,
    stock: meta,
    equipped,
    owned: withoutTitle(s.owned),
    discoveries: withoutTitle(s.discoveries),
    favorites: s.favorites.filter((id) => id !== supporterId),
  }
}

// Wall time includes sleep. A monotonic lower bound protects settled periods
// and cooldowns against backwards clock adjustments.
let reference = 0,
  mark = performance.now()

function clock() {
  const tick = performance.now()
  const time = Math.max(Date.now() + offset, reference + Math.floor(tick - mark))
  mark = tick
  reference = time
  return time
}

const yieldTask = () => new Promise((resolve) => setTimeout(resolve, 0))

function stop(error) {
  stopped = true
  clearTimeout(timer)
  postMessage({
    error: error.message || 'Unable to save progress. Check available browser storage.',
  })
}

function enqueue(msg) {
  clearTimeout(timer)
  chain = chain
    .then(() => {
      if (!stopped) return step(msg)
    })
    .catch(stop)
}

self.onmessage = ({ data }) => enqueue(data)

function schedule() {
  clearTimeout(timer)
  const s = game.s
  // Low-power mode settles every due roll at its scheduled time in a batch.
  const batch = game.hidden && !s.settings.alwaysLoaded
  const delay = game.running ? (batch ? 10000 : Math.max(5, s.next - clock())) : 15000
  const until = Math.min(
    game.calendar.next,
    game.end,
    game.dayEnd,
    game.expiry,
    ...game.drops.map((x) => x.until || x.at),
  )
  timer = setTimeout(() => enqueue({ type: 'tick' }), Math.max(5, Math.min(delay, until - clock())))
}

function create(state, slot) {
  const inventory = new Stock(state, store, slot)
  inventory.rebuild()
  const engine = new Engine(state, (id, copy) => inventory.add(id, copy))
  return [engine, inventory]
}

async function commit(options) {
  stock.keepSeasoned()
  await stock.flush()
  await store.write(game.s, stock.updates(), options)
  stock.committed()
}

async function loadProgress(msg, now) {
  const type = msg.type
  const raw = type === 'restore' ? await store.get('backup') : msg.value
  if (type === 'restore' && !raw) throw Error('There’s no backup saved on this device.')
  let envelope
  if (type === 'import' && raw.trimStart().startsWith('{')) {
    // Ordinary and early-v2 saves are still accepted.
    const data = JSON.parse(raw)
    if (data?.format === 'unnamed-rng/2-collection') envelope = data
  }
  const restored = await decode(envelope ? envelope.save : raw, now, true)
  if (restored.clock > now + 300000) throw Error('Save is ahead of the clock. Check device time.')
  const portable = envelope ? importStock(restored, envelope.stock) : []
  if (type === 'import' && !envelope && restored.stock) {
    // A core-only v2 snapshot has no acquisition archive. Retain its counts.
    delete restored.stock
  }
  const current = game.s
  restored.bundles = [...new Set([...restored.bundles, ...current.bundles])]
  // Restoring a backup must neither reopen spent choices nor lose pending ones.
  for (const [season, pick] of Object.entries(current.bundleChoices))
    restored.bundleChoices[season] ??= pick
  restored.lastDescendedSeason = Math.max(restored.lastDescendedSeason || 0, current.lastDescendedSeason || 0)
  restored.goodbye ||= current.goodbye
  restored.claimedBadges = [...new Set([...restored.claimedBadges, ...current.claimedBadges])]
  const restoredRewards = restored.roleRewards?.accountId === accountId ? restored.roleRewards : undefined
  const currentRewards = current.roleRewards?.accountId === accountId ? current.roleRewards : undefined
  if (restoredRewards || currentRewards)
    restored.roleRewards = { accountId, receipts: { ...restoredRewards?.receipts, ...currentRewards?.receipts } }
  else delete restored.roleRewards
  restored.auto = false
  const source = type === 'restore' && restored.stock ? store.slots.backup : 'empty'
  const [next, incoming] = create(restored, source)
  next.setSupporterUntil(game.supporterUntil)
  next.advance(now)
  restored.daily = mergeDaily(current.daily, restored.daily)
  if (current.pass.number === restored.pass.number && current.pass.claimed > restored.pass.claimed) {
    restored.pass.claimed = current.pass.claimed
    restored.pass.xp = Math.max(restored.pass.xp, current.pass.xp)
  }
  restored.seasonedGift ||= current.seasonedGift
  if (current.completions || current.seasonedGift) {
    restored.completions = Math.max(restored.completions, current.completions)
    restored.owned[passId] = 1
    restored.discoveries[passId] ??= current.discoveries[passId]
  }
  next.playing = game.playing
  next.hidden = game.hidden
  if (next.m.supporter && current.owned[supporterId]) awardDiscordTitle(next, supporter)
  next.note('Save restored. Auto Roll is paused.')
  incoming.keepSeasoned()
  await incoming.flush()
  validate(restored)
  await store.write(restored, [...portable, ...incoming.updates()], {
    replace: source,
    imported: type === 'import',
  })
  incoming.committed()
  game = next
  stock = incoming
}

async function craft(id) {
  const potion = brews.get(id)
  if (!potion?.craftCost) return
  const costs = ingredients(game.s, potion)
  if (costs.some((c) => c.n > c.have)) return game.note('Missing ingredients')
  // Fold any rolls due before this craft into the snapshot first.
  if (stock.pending.size) await commit()
  for (const c of costs) {
    if (c.id) game.s.potions[c.id] -= c.n
    else {
      let left = c.n
      for (const t of c.usable) {
        const take = Math.min(left, stockAbility(game.s, t.id))
        if (take > 0) left -= await stock.consume(t.id, take)
        if (!left) break
      }
      if (left) throw Error('Inventory records do not match this recipe. Retry to reopen your save.')
    }
  }
  grant(game.s, { [id]: 1 })
  game.recount()
  game.note('Crafted ' + potion.name)
}

async function alterCopy(msg) {
  const { type, id, value } = msg
  if (type === 'copyEquip' && id === null) {
    stock.equip(null, null, false)
    return
  }
  if (!Number.isSafeInteger(value) || value < 0 || !Object.hasOwn(stock.meta.heads, id)) return
  await stock.flush()
  const copy = await stock.copy(id, value)
  if (!copy) return game.note('Copy no longer in storage')
  if (type === 'copyLock') await stock.lock(id, value)
  if (type === 'copyEquip') stock.equip(id, value, copy.locked)
  if (type === 'copyDiscard' && (await stock.discard(id, value))) game.recount()
}

async function step(msg) {
  const { type } = msg
  if (type === 'init') {
    if (game) return
    offset = msg.offset || 0
    let account
    if (msg.session) {
      try {
        account = await verifiedDiscord(msg.session)
      } catch (error) {
        if (error.status === 401) return postMessage({ expired: true })
        if (!msg.session.id) throw Error('Could not verify Discord. Retry when online or continue as a guest.')
      }
      accountId = account?.id || msg.session.id
      if (!/^[0-9]{17,20}$/.test(accountId)) throw Error('Discord account unavailable. Retry or play as a guest.')
      postMessage({ account: account || { id: accountId, username: msg.session.username, offline: true } })
    }
    let s = await store.open(accountId ? {} : msg.legacy, clock(), accountId)
    if (!accountId && s.archiveStage === undefined && Number.isInteger(msg.archiveStage) &&
        msg.archiveStage > 0 && msg.archiveStage <= 4) s.archiveStage = msg.archiveStage
    if (accountId) {
      const session = { ...msg.session, id: accountId, token: account?.renewed || msg.session.token }
      cloud = new CloudSave(store, { ...session, client: msg.client, tab: msg.tabId }, (sync) => postMessage({ sync }))
      s = await cloud.open(s, clock())
      if (!cloud.version && !s.rolls && !cloud.offline) {
        const guest = new Store()
        try {
          const local = await guest.open(msg.legacy, clock())
          if (guest.last && (local.rolls || local.playMs || Object.keys(local.owned).length)) {
            firstGuest = await guest.export()
            cloud.hold = true
            postMessage({ guestRolls: local.rolls })
          }
        } catch {
          postMessage({ guestUnavailable: true })
        } finally { guest.db?.close() }
      }
    }
    reference = Math.max(reference, s.clock)
    ;[game, stock] = create(s)
    game.hidden = msg.hidden
    if (account?.supporter) game.setSupporterUntil(clock() + account.expiresIn)
    if (stock.initial) await commit({ fresh: true })
  }
  if (type === 'guestDecided' && cloud) {
    firstGuest = null
    cloud.hold = false
    void cloud.flush()
    schedule()
    return
  }
  if (type === 'guestImport' && firstGuest) {
    msg.type = 'import'
    msg.value = await firstGuest.text()
    firstGuest = null
    return step(msg)
  }
  if (type === 'time') offset = msg.offset
  const now = Math.max(game.s.clock, clock())
  const previous = game.s.rolls,
    completed = game.s.completions,
    wasSupporter = game.m.supporter
  while (!game.advance(now)) {
    await commit()
    await yieldTask()
  }
  let wrote = false,
    awarded = false,
    drop,
    reply
  if (type === 'resetData') {
    const [next, inventory] = create(blank(now))
    if (accountId && game.s.roleRewards?.accountId === accountId)
      next.s.roleRewards = game.s.roleRewards
    await store.write(next.s, [], { reset: true })
    inventory.committed()
    next.hidden = game.hidden
    game = next
    stock = inventory
    operator = undefined
    wrote = true
  } else if (type === 'import' || type === 'restore') {
    try {
      if (stock.pending.size) await commit()
      await loadProgress(msg, now)
      wrote = true
    } catch (e) {
      game.note((type === 'restore' ? 'Restore failed · ' : 'Import failed · ') + e.message)
      msg.type = 'invalid'
    }
  } else if (type === 'seenRoleRewards') {
    const rewards = game.s.roleRewards
    if (accountId && rewards?.accountId === accountId && Array.isArray(msg.value)) {
      for (const id of msg.value) if (Object.hasOwn(rewards.receipts, id)) rewards.receipts[id] = null
    }
  } else if (type === 'operator') {
    const { command, session } = msg.value
    if (command === 'logout') game.setSupporterUntil(0)
    try {
      const account = command === 'logout' ? null : await verifiedDiscord(session)
      if (account && account.id !== accountId) throw Error('Discord account changed. Reload to switch saves.')
      if (command === 'account' || command === 'supporterMonthly') {
        if (cloud) cloud.session = { ...cloud.session, ...session, id: accountId, token: account.renewed || session.token }
        if (!account.supporter) game.setSupporterUntil(0)
        if (account.supporter === true && Number.isFinite(account.expiresIn) && account.expiresIn > 0)
          game.setSupporterUntil(clock() + account.expiresIn)
        const verified = { ...account, supporter: game.m.supporter }
        if (command === 'supporterMonthly') {
          if (!verified.supporter) throw Error('Sign in with a Supporter account to claim this bundle.')
          if (firstGuest) throw Error('Finish choosing your account save before claiming.')
          const time = await siteTime()
          awarded = claimMonthlyBundle(game, verified, time)
          if (!awarded) game.note('This month’s bundle has already been claimed.')
        } else if (!firstGuest) {
          // Keep gifts pending until the player chooses which save to start from.
          const joinIn = verified.supporter ? await fetchJoinInRewards().catch(() => undefined) : undefined
          const rewards = awardRoleRewards(game, verified, joinIn)
          awarded = rewards.awarded
          if (rewards.newTitles.length && game.s.settings.cinema && !game.hidden) {
            for (const t of rewards.newTitles)
              game.results.push({ id: t.id, first: true, roll: game.s.rolls })
            game.sceneLocked = true
          }
        }

        reply = { account }
      } else {
        const { OperatorSession } = await import('./operator-lab.js')
        operator ??= new OperatorSession()
        reply = await operator.handle(game, msg.value, account)
      }
    } catch (error) {
      reply = { error: true, status: error.status, text: error.message }
    }
  } else if (msg.id === supporterId && !game.m.supporter) game.note('Sign in with a supporter account.')
  else if (type === 'craft') await craft(msg.id)
  else if (['copyEquip', 'copyLock', 'copyDiscard'].includes(type)) await alterCopy(msg)
  else if (!['equip', 'remove'].includes(type)) drop = game.action(msg)

  const s = game.s
  const changed = previous !== s.rolls
  const important =
    (type !== 'tick' && type !== 'stockQuery') ||
    wasSupporter !== game.m.supporter ||
    changed ||
    game.notes.length ||
    s.announcement ||
    game.key !== lastEvent
  lastEvent = game.key
  if (!wrote && (important || (game.playing && type !== 'stockQuery') || !store.last))
    await commit({ backup: type === 'backup' })
  if (cloud && type === 'init' && !firstGuest && !cloud.version) void cloud.flush()
  if (cloud) {
    if (msg.value?.command === 'logout') await cloud.close()
    else if (type === 'resetData') await cloud.flush()
    else if (awarded || ['visibility', 'menu', 'import', 'restore', 'backup', 'sync', 'seenRoleRewards'].includes(type))
      void cloud.flush()
    if (type === 'visibility' && !msg.value) cloud.checkPresence()
  }
  if (type === 'backup') game.note('Backup saved on this device')
  if (type === 'export') postMessage({ file: await store.export() })
  if (type === 'stockQuery') postMessage({ inventory: await stock.query(msg.value, game.m.supporter), query: msg.id })
  if (s.completions > completed && !game.hidden && s.settings.cinema && type !== 'import' && type !== 'restore') {
    game.results.push({ id: passId, first: true, roll: s.rolls })
    game.sceneLocked = true
  }
  if (important || (game.playing && type !== 'stockQuery'))
    postMessage({
      state: playerState(s),
      drop,
      modifiers: game.m,
      reply,
      replyId: msg.id,
      kind: msg.type,
      offset,
      drops: game.drops,
      notes: game.notes,
      results: game.results,
      changed,
    })
  game.notes = []
  game.results = []
  schedule()
}
