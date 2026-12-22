import { titles, groups, brews, packs, buckets } from './catalog.js'
import { luckTiers, speedTiers, achievements, collectors, goodbye, spawns } from './content.js'
import { calendar, eventLuckTenths, seasonAt } from './calendar.js'
import { grant, claim, transition, pendingChoice, bundleLevel, bundleLock, descendedBundle } from './pass.js'
import { compile, sample, integer } from './rng.js'
import { validSetting, presets } from './preferences.js'
import {
  DAY,
  boardXP,
  dailyCrates,
  utcDay,
  markQuest,
  markQuestRoll,
  claimQuest,
  rerollQuest,
  reconcileDay,
} from './quests.js'
import { stockAbility } from './stock.js'
import { earned, addXP, rollXP, maxCrates, crateTypes, drawCrate, prizes, inVault } from './rewards.js'

const milestone = (key) => achievements.filter((a) => a[key] != null).sort((a, b) => a[key] - b[key])
const rollGoals = milestone('count'),
  timeGoals = milestone('timeCount'),
  vaultGoals = milestone('inventoryCount')
const eventGoals = achievements.filter((a) => a.minEventTitleCount || a.minDistinctEventBuckets)
export const triggersScene = (r, first, settings) =>
  settings.cinema && (r.pass || (r.rank >= settings.threshold && (!settings.onlyNew || first)))
const single = new Map(
  achievements.map((a) => [a.rarityBucket || a.requiredRarityClass || a.requiredEventBucket, a.name]),
)
export const tier = (s, defs) => defs.find((x) => s.achievements.includes(x.name))?.value || 0
export function modifiers(s, adminLuck = 0, supporter = false, eventCount = calendar(s.clock).active.length) {
  const m = { luck: 0, speed: 0, potionLuck: 0, descendent: false, supporter }
  if (!s.paused) {
    m.luck = tier(s, luckTiers) + adminLuck
    m.speed = tier(s, speedTiers)
    for (const id in s.effects) {
      const p = brews.get(id)
      m[p.type] += p.effectPercent
      if (p.type === 'luck') m.potionLuck += p.effectPercent
      if (id === 'descendentPotion') m.descendent = true
    }
  }
  const events = s.paused ? 0 : eventCount
  const supporterLuck = supporter && !s.paused
  // Apply final luck multipliers to base luck and additive boosts at integer precision.
  m.luckScale = 10 ** (events + Number(supporterLuck))
  const scaledLuck = (100 + m.luck) * eventLuckTenths ** events * (supporterLuck ? 13 : 1)
  m.luck = (scaledLuck - 100 * m.luckScale) / m.luckScale
  m.multiplier = scaledLuck / (100 * m.luckScale)
  m.delay = Math.max(100, Math.round(500 / (1 + m.speed / 100)))
  return m
}
export function ingredients(s, p) {
  const result = []
  for (const [key, n] of Object.entries(p.craftCost?.classes || {})) {
    const r = groups.get(key)
    const usable = s.stock
      ? r.entries.filter((t) => stockAbility(s, t.id) > 0)
      : r.entries.filter((t) => !s.favorites.includes(t.id) && s.equipped !== t.id)
    const have = usable.reduce((v, t) => v + (s.stock ? stockAbility(s, t.id) : s.owned[t.id] || 0), 0)
    result.push({ name: r.name, n, have, usable })
  }
  for (const [id, n] of Object.entries(p.craftCost?.potions || {}))
    result.push({ id, name: brews.get(id).name, n, have: s.potions[id] || 0 })
  return result
}
function craft(s, p) {
  if (!p?.craftCost) return false
  const cost = ingredients(s, p)
  if (cost.some((c) => c.n > c.have)) return false
  for (const c of cost) {
    if (c.id) {
      s.potions[c.id] -= c.n
      continue
    }
    for (const t of c.usable) {
      const take = Math.min(s.owned[t.id] || 0, c.n)
      if (take) s.owned[t.id] -= take
      c.n -= take
      if (!c.n) break
    }
  }
  grant(s, { [p.id]: 1 })
  return true
}
function pickup(now, config) {
  return { at: now + config.minDelayMs + integer(config.maxDelayMs - config.minDelayMs) }
}
export class Engine {
  constructor(state, onCopy) {
    const s = (this.s = state)
    this.onCopy = onCopy
    this.notes = []
    this.results = []
    this.playing = false
    this.hidden = false
    this.sceneLocked = false
    this.supporterUntil = 0
    this.drops = []
    this.calendar = calendar(s.clock)
    this.end = seasonAt(s.clock).end
    this.dayEnd = (s.daily.day + 1) * DAY
    this.unlocked = new Set(s.achievements)
    this.eventBuckets = new Set()
    this.eventCount = 0
    this.vault = 0
    this.rollIndex = this.timeIndex = this.vaultIndex = 0
    this.badges(s.clock)
    for (const b of s.buckets) this.unlock(single.get(b))
    for (const id in s.owned) if (s.owned[id]) this.inventory(titles.get(id).r, s.owned[id])
    this.collect()
    this.refresh()
    this.notes = []
  }
  note(text, category) {
    if ((!category || this.s.settings[category]) && this.notes.length < 8) this.notes.push(text)
  }
  unlock(name) {
    if (!name || this.unlocked.has(name)) return
    this.unlocked.add(name)
    this.s.achievements.push(name)
    this.note('Achievement · ' + name, 'badges')
    this.newBadge = true
  }
  collect() {
    if (!this.newBadge) return
    this.newBadge = false
    const n = this.unlocked.size
    for (const a of collectors) if (n >= a.count) this.unlock(a.name)
    this.refresh()
  }
  badges() {
    while (this.s.rolls >= rollGoals[this.rollIndex]?.count)
      this.unlock(rollGoals[this.rollIndex++].name)
    while (this.s.playMs >= timeGoals[this.timeIndex]?.timeCount * 1000)
      this.unlock(timeGoals[this.timeIndex++].name)
  }
  inventory(r, n) {
    this.unlock(single.get(r.id))
    if (inVault(r)) {
      this.vault += n
      while (this.vault >= vaultGoals[this.vaultIndex]?.inventoryCount)
        this.unlock(vaultGoals[this.vaultIndex++].name)
    }
    if (r.bucket.startsWith('event')) {
      this.eventCount += n
      this.eventBuckets.add(r.bucket)
      this.unlock(single.get(r.bucket))
      for (const a of eventGoals)
        if (
          this.eventCount >= a.minEventTitleCount ||
          this.eventBuckets.size >= a.minDistinctEventBuckets
        )
          this.unlock(a.name)
    }
  }
  setSupporterUntil(until) {
    this.supporterUntil = until
    this.refresh()
  }
  refresh() {
    const m = modifiers(this.s, this.adminLuck, this.s.clock < this.supporterUntil, this.calendar.active.length)
    if (!this.table || this.m.luck !== m.luck || this.key !== this.calendar.key) {
      this.key = this.calendar.key
      this.table = compile(m.luck, this.key, m.luckScale)
    }
    this.m = m
    // A suspended tab can have rolls due on both sides of session expiry.
    this.expiry = m.supporter ? this.supporterUntil : Infinity
    this.consumed = []
    if (!this.s.paused)
      for (const id in this.s.effects) {
        const b = this.s.effects[id]
        this.expiry = Math.min(this.expiry, b.end)
        if (b.uses) this.consumed.push(id)
      }
  }
  move(t) {
    const s = this.s
    const elapsed = t - s.clock
    const questTime = this.playing && (!this.hidden || this.running)
    if (this.playing) s.playMs += elapsed
    if (t >= this.dayEnd) {
      if (questTime) this.quest('online', Math.max(0, this.dayEnd - s.clock))
      const day = utcDay(t)
      const rewards = reconcileDay(s, day, this.m.supporter)
      if (rewards) this.note('Daily quest rewards collected')
      this.dayEnd = (day + 1) * DAY
      if (questTime) this.quest('online', t - day * DAY)
    } else if (questTime) this.quest('online', elapsed)
    s.clock = t
    if (t >= this.end) {
      transition(s, t, this.m.supporter)
      this.end = seasonAt(t).end
    }
    if (t >= this.calendar.next) {
      this.calendar = calendar(t)
      this.refresh()
    }
    if (t >= this.expiry) {
      if (!s.paused)
        for (const id in s.effects) if (s.effects[id].end <= t) this.expire(id)
      this.refresh()
    }
    this.badges()
    this.collect()
  }
  quest(metric, amount) {
    if (amount && markQuest(this.s.daily, metric, amount)) this.completeDay()
  }
  completeDay() {
    // Online time can finish yesterday's board while crossing midnight.
    const halloween = calendar(this.s.daily.day * DAY).halloween
    const key = halloween ? 'halloweenCrates' : 'crates'
    const count = earned(this.s, key, dailyCrates, this.m.supporter)
    this.s.daily.crateCount = count
    const xp = addXP(this.s, boardXP, this.m.supporter)
    this.s[key] = Math.min(Number.MAX_SAFE_INTEGER, this.s[key] + count)
    this.note('Daily quests complete · +' + xp + ' XP · +' + count + ' ' + (halloween ? 'Halloween' : 'Potion') + ' Crates')
  }
  expire(id) {
    delete this.s.effects[id]
    this.note(brews.get(id).name + ' expired', 'buffs')
  }
  roll(t, auto, forced = null) {
    const s = this.s,
      m = this.m
    const number = ++s.rolls
    const { id, r } = forced || this.forced || sample(this.table, number, m.descendent)
    this.forced = null
    if (markQuestRoll(s.daily, r, auto, m)) this.completeDay()
    const first = !s.discoveries[id],
      luck = m.multiplier
    const skipped = s.discard.includes(r.bucket) || r.rank < s.settings.skip
    const saved = !skipped || first || s.favorites.includes(id)
    if (first) s.discoveries[id] = { roll: s.rolls, luck, time: t, unseen: true }
    if (saved) {
      s.owned[id] = (s.owned[id] || 0) + 1
      const serial = this.onCopy?.(id, { roll: s.rolls, luck, time: t })
      if (!skipped) {
        s.equipped = id
        if (s.stock) {
          s.stock.equipped = serial
          s.stock.equippedLocked = false
        }
      }
      this.inventory(r, 1)
    }
    if (!s.buckets.includes(r.bucket)) {
      s.buckets.push(r.bucket)
      this.unlock(single.get(r.bucket))
    }
    if (!s.best || titles.get(s.best).r.rank < r.rank) s.best = id
    const h = { id, roll: s.rolls, luck, first, saved }
    s.history.unshift(h)
    if (s.history.length > 80) s.history.pop()
    if (!skipped && !this.hidden && triggersScene(r, first, s.settings)) {
      this.results.push(h)
      if (this.playing) this.sceneLocked = true
    }
    const baseXP = rollXP(r.descended ? 333 : r.rank)
    h.xp = addXP(s, baseXP + (first ? 10 : 0) + (s.rolls % 1000 === 0 ? 100 : 0), m.supporter)
    s.next = t + m.delay + (auto ? 5 : 0)
    let update = false
    for (const key of this.consumed) {
      if (!--s.effects[key].uses) {
        this.expire(key)
        update = true
      }
    }
    this.badges()
    this.collect()
    if (update) this.refresh()
  }
  get running() {
    return this.playing && !this.sceneLocked && this.s.auto && (!this.hidden || this.s.settings.background)
  }
  advance(now, limit = 25000) {
    const s = this.s
    now = Math.max(now, s.clock)
    if (this.running) {
      while (this.running && s.next <= now) {
        if (!limit--) return false
        this.move(Math.max(s.clock, s.next))
        this.roll(s.clock, true)
      }
    }
    this.move(now)
    if (this.playing)
      spawns.forEach((cfg, i) => {
        const drop = (this.drops[i] ??= pickup(now, cfg))
        if (now >= drop.at + cfg.lifespanMs) this.drops[i] = pickup(now, cfg)
        else if (now >= drop.at && !drop.id) {
          let draw = integer(10000)
          drop.id =
            cfg.rareSpawns.find((x) => (draw -= Math.round(x.chance * 10000)) < 0)?.potionId ||
            cfg.potionId
          drop.until = drop.at + cfg.lifespanMs
        }
      })
    return true
  }
  action({ type, id, value }) {
    const s = this.s,
      t = s.clock,
      p = brews.get(id),
      supporter = this.m.supporter
    switch (type) {
      case 'play':
        this.playing = true
        s.next = Math.max(s.next, t)
        break
      case 'menu':
        this.playing = false
        this.drops = []
        break
      case 'visibility':
        this.hidden = !!value
        // A reveal can be in flight when the tab hides, before the UI sees it.
        if (this.hidden) this.sceneLocked = false
        if (this.running) s.next = Math.max(s.next, t)
        break
      case 'scene':
        this.sceneLocked = !this.hidden && !!value
        if (!value) s.next = Math.max(t, s.next)
        break
      case 'roll':
        if (this.playing && !this.sceneLocked && !s.auto && t >= s.next) this.roll(t, false)
        break
      case 'unlock':
        if (!s.unlocked && s.rolls >= 1000 && s.potions.speedPotion && s.potions.luckyPotion) {
          s.potions.speedPotion--
          s.potions.luckyPotion--
          s.unlocked = true
          this.note('Auto Roll unlocked permanently')
        }
        break
      case 'auto':
        if (s.unlocked) {
          s.auto = !s.auto
          if (s.auto) s.next = Math.max(s.next, t)
          this.note(s.auto ? 'Auto Roll enabled' : 'Auto Roll disabled')
        }
        break
      case 'openCrate': {
        const type = id || 'Potion'
        if (!Object.hasOwn(crateTypes, type)) break
        const { key, pool } = crateTypes[type]
        const count = value ?? 1
        if (!Number.isInteger(count) || count < 1 || count > maxCrates || s[key] < count) break
        s[key] -= count
        return Array.from({ length: count }, () => {
          const drop = drawCrate(undefined, pool)
          const quantity = earned(s, drop.id, drop.quantity, supporter)
          grant(s, { [drop.id]: quantity })
          return { ...drop, type, quantity }
        })
      }
      case 'badgeClaim':
        if (this.unlocked.has(id) && prizes.has(id) && !s.claimedBadges.includes(id)) {
          const prize = prizes.get(id)
          grant(s, prize.items, 1, supporter)
          addXP(s, prize.xp, supporter)
          s.claimedBadges.push(id)
          this.note('Reward collected · ' + id)
        }
        break
      case 'questClaim':
        if (value === s.daily.day && claimQuest(s, Number(id), supporter)) this.note('Quest reward collected')
        break
      case 'questAll':
        if (value === s.daily.day) {
          let total = 0
          for (let i = 0; i < s.daily.slots.length; i++) if (claimQuest(s, i, supporter)) total++
          if (total) this.note('Quest rewards collected')
        }
        break
      case 'questReroll':
        if (
          value?.day === s.daily.day &&
          s.daily.slots[Number(id)]?.id === value.key &&
          rerollQuest(s.daily, Number(id))
        )
          this.note('Quest replaced')
        break
      case 'claim':
        if (id === s.pass.number) {
          const before = s.pass.claimed
          const n = claim(s, value, supporter)
          if (before < bundleLevel && s.pass.claimed >= bundleLevel)
            this.note('Choose one bundle in Potions → Legacy bundles')
          if (n) this.note(n + ' pass reward' + (n === 1 ? '' : 's') + ' collected')
        }
        break
      case 'bundle': {
        const pack = packs.get(id)
        if (!pack || !value || value !== pendingChoice(s)) break
        const lock = bundleLock(pack, s, this.calendar)
        if (lock) {
          this.note(lock + '. Your choice is saved.')
          break
        }
        grant(s, pack.items, 1, supporter)
        s.bundleChoices[value] = id
        if (id === descendedBundle) s.lastDescendedSeason = s.pass.number
        this.note(pack.name + ' claimed')
        break
      }
      case 'goodbye':
        if (!s.goodbye) {
          grant(s, goodbye, 1, supporter)
          s.goodbye = true
          this.note('Spoid stash claimed')
        }
        break
      case 'equip':
        if (id === null || (s.owned[id] && titles.has(id))) s.equipped = id
        break
      case 'archiveStage':
        if (Number.isInteger(value) && value > (s.archiveStage || 0) && value <= 4) s.archiveStage = value
        break
      case 'seen':
        if (id && s.discoveries[id]) delete s.discoveries[id].unseen
        if (!id) for (const d of Object.values(s.discoveries)) delete d.unseen
        break
      case 'favorite':
        if (titles.has(id) && s.owned[id]) toggle(s.favorites, id)
        break
      case 'discard':
        if (Object.hasOwn(buckets, id) && id !== 'pass') toggle(s.discard, id)
        break
      case 'remove':
        if (
          titles.has(id) &&
          !titles.get(id).r.pass &&
          !titles.get(id).r.discord &&
          !s.favorites.includes(id) &&
          s.equipped !== id &&
          s.owned[id]
        ) {
          s.owned[id] = value === 'all' ? 0 : s.owned[id] - 1
          this.recount()
        }
        break
      case 'pickup':
        if (this.drops[id]?.id && this.drops[id].at === value && this.drops[id].until > t) {
          const key = this.drops[id].id
          grant(s, { [key]: 1 }, 1, supporter)
          this.drops[id] = pickup(t, spawns[id])
          this.note('Found ' + brews.get(key).name)
        }
        break
      case 'craft':
        if (craft(s, p)) {
          this.recount()
          this.note('Crafted ' + p.name)
        } else this.note('Missing ingredients')
        break
      case 'use':
        if (!p || !Number.isSafeInteger(value) || value < 1 || !(s.potions[id] >= value)) break
        s.potions[id] -= value
        this.quest(p.type === 'luck' ? 'luckPotion' : 'speedPotion', value)
        this.quest('mixed', value)
        {
          const b = (s.effects[id] ??= { end: s.paused || t, uses: 0 })
          b.end = Math.min(Number.MAX_SAFE_INTEGER, b.end + p.durationSeconds * 1000 * value)
          if (p.consumeOnRoll) b.uses += (p.consumeUses || 1) * value
        }
        this.refresh()
        this.note(p.name + (s.paused ? ' queued' : ' activated'), 'buffs')
        break
      case 'pause':
        if (s.paused) {
          for (const b of Object.values(s.effects))
            b.end = Math.min(Number.MAX_SAFE_INTEGER, b.end + t - s.paused)
          s.paused = 0
        } else s.paused = t
        this.refresh()
        break
      case 'setting':
        if (validSetting(id, value)) {
          s.settings[id] = value
          if (id === 'background' && this.running) s.next = Math.max(t, s.next)
        }
        break
      case 'preset':
        if (Object.hasOwn(presets, id)) Object.assign(s.settings, presets[id])
        break
      case 'dismiss':
        s.announcement = ''
        break
    }
  }
  recount() {
    this.vault = this.eventCount = 0
    this.eventBuckets.clear()
    for (const id in this.s.owned)
      if (this.s.owned[id]) this.inventory(titles.get(id).r, this.s.owned[id])
  }
}
function toggle(a, k) {
  const i = a.indexOf(k)
  if (i < 0) a.push(k)
  else a.splice(i, 1)
}
