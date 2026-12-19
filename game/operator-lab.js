import { titles, collection, groups, brews } from './catalog.js'
import { Engine } from './engine.js'
import { blank } from './save.js'
import { achievements, collectors } from './content.js'
import { grant, xpFor } from './pass.js'
import { crateTypes } from './rewards.js'
import { calendar, roman, seasonAt } from './calendar.js'

export const operatorHelp = [
  ['inspect', 'Read the active state.'],
  ['roll [amount]', 'Run up to 1,000 rolls on the current target.'],
  ['simulate <UTC date>', 'Enter an isolated simulation. Use reset to return to live play.'],
  ['preview <title>', 'Play a reveal, including retired titles and Seasoned.'],
  ['setRolls / addRolls <amount>', 'Change the roll count.'],
  ['setLuck / addLuck <percent>', 'Change the luck bonus.'],
  ['giveTitle / addTitle "rarity" ["title"] <amount>', 'Add copies to the inventory.'],
  ['forceRollTitle "rarity" ["title"]', 'Override the next roll.'],
  ['giveAllTitles', 'Add one of every legacy and rolling title.'],
  ['giveItem "name" <amount>', 'Grant a potion, Normal Crate, Halloween Crate or Dev Crate.'],
  ['giveXP <amount>', 'Grant Season Pass XP.'],
  ['unlimitedPotions', 'Refill every potion to one million.'],
  [
    'giveBuff / removeBuff "name" <duration | uses | forever>',
    'Change an effect. Separate potion groups with commas.',
  ],
  ['giveAchievement / removeAchievement "name"', 'Change an achievement.'],
  ['giveAllAchievements', 'Unlock all achievements.'],
  ['reset', 'Return to live play and clear session overrides. Saved items are kept.'],
  ['logout', 'End admin mode and clear session overrides.'],
]
const names = new Map([...achievements, ...collectors].map((a) => [a.name.toLowerCase(), a.name]))
const canonical = (v = '') => v.normalize('NFKC').toLowerCase().trim()
const groupsByName = new Map()
for (const r of groups.values())
  for (const name of [r.name, r.name.replace(/[『』]/g, ''), r.id, r.type])
    groupsByName.set(canonical(name), r)
export function findAura(first, subtitle = '') {
  const n = canonical(first),
    secondary = canonical(subtitle)
  const r = groupsByName.get(n)
  if (r && secondary) return r.entries.find((t) => canonical(t.name) === secondary)
  return titles.get(first) || collection.find((t) => canonical(t.name) === n) || r?.entries[0]
}
const potion = (name) => {
  const n = canonical(name)
  return (
    brews.get(name) || [...brews.values()].find((p) => canonical(p.name) === n || canonical(p.id) === n)
  )
}
const whole = (v, maximum = 1_000_000) => {
  const n = Number((v || '').replaceAll('_', ''))
  if (!v || !Number.isSafeInteger(n) || Math.abs(n) > maximum)
    throw Error('Enter a whole number in range.')
  return n
}
const amount = (v, maximum) => {
  const n = whole(v, maximum)
  if (n < 1) throw Error('Enter a positive amount.')
  return n
}
const units = {
  y: 31536000,
  mo: 2592000,
  w: 604800,
  d: 86400,
  h: 3600,
  min: 60,
  m: 60,
  s: 1,
  sec: 1,
}
const forever = 3_153_600_000_000
function duration(text) {
  if (text === 'forever') return forever
  if (/^\d+$/.test(text)) return amount(text, forever / 1000) * 1000
  const chunks = [...text.matchAll(/(\d+)(mo|min|sec|y|w|d|h|m|s)/gi)]
  if (!chunks.length || chunks.map((m) => m[0]).join('') !== text.replaceAll(/\s/g, ''))
    throw Error('Use a duration such as 1h 20min.')
  const ms = chunks.reduce(
    (total, [, n, unit]) => total + Number(n) * units[unit.toLowerCase()] * 1000,
    0,
  )
  if (!ms || ms > forever) throw Error('Duration is out of range.')
  return ms
}
export function parseCommand(line) {
  const tokens = []
  let value = '',
    quote = '',
    escaped = false,
    open = false
  function push() {
    if (open) tokens.push(value)
    value = ''
    open = false
  }
  for (const char of line.trim()) {
    if (escaped) {
      value += char
      escaped = false
    } else if (char === '\\' && quote) escaped = true
    else if (quote) {
      if (char === quote) quote = ''
      else value += char
    } else if (char === '"' || (char === "'" && !open)) {
      quote = char
      open = true
    } else if (char === ',' || /\s/.test(char)) {
      push()
      if (char === ',') tokens.push(',')
    } else {
      value += char
      open = true
    }
  }
  if (quote || escaped) throw Error('Close the quoted argument.')
  push()
  return tokens
}
export class OperatorLab {
  constructor(live, owner) {
    this.live = live
    this.game = live
    this.owner = owner
  }
  reset() {
    this.game = this.live
    this.live.adminLuck = 0
    this.live.forced = null
    this.live.refresh()
  }
  find(args) {
    const t = findAura(args[0], args.slice(1).join(' ')) || findAura(args.join(' '))
    if (!t) throw Error('Title or rarity not found. Quote names with spaces.')
    return t
  }
  put(t, count) {
    const s = this.game.s
    if (t.r.discord) throw Error(t.name + ' is awarded through Discord sign-in.')
    if (t.r.pass) {
      if (!this.owner) throw Error('Only the Creator can grant Seasoned with a command.')
      if (s.owned[t.id]) return
      if (count !== 1) throw Error('Seasoned is unique. Enter an amount of 1.')
      s.seasonedGift = true
    }
    s.owned[t.id] = (s.owned[t.id] || 0) + count
    const record = { roll: s.rolls, luck: this.game.m.multiplier, time: s.clock }
    s.discoveries[t.id] ??= { ...record, unseen: true }
    if (this.game.onCopy) for (let i = 0; i < count; i++) this.game.onCopy(t.id, record)
    this.game.inventory(t.r, count)
    this.game.collect()
  }
  buff(args, add) {
    const sets = [[]]
    for (const word of args)
      if (word === ',') sets.push([])
      else sets.at(-1).push(word)
    const parsed = sets.map(([name, ...rest]) => {
      const p = potion(name),
        text = rest.join(' ').toLowerCase()
      if (!p) throw Error('Potion not found. Quote names with spaces.')
      const n = p.consumeOnRoll ? (text === 'forever' ? 1_000_000 : amount(text)) : duration(text)
      return [p, n, text]
    })
    const s = this.game.s
    const now = s.paused || s.clock
    for (const [p, n, text] of parsed) {
      if (add) {
        const buff = (s.effects[p.id] ??= { end: now, uses: 0 })
        if (p.consumeOnRoll) {
          buff.uses = Math.min(1_000_000, buff.uses + n)
          buff.end = now + forever
        } else buff.end = Math.min(now + forever, buff.end + n)
      } else {
        const buff = s.effects[p.id]
        if (!buff) continue
        if (text === 'forever') delete s.effects[p.id]
        else {
          if (p.consumeOnRoll) buff.uses -= n
          else buff.end -= n
          if (buff.end <= now || (p.consumeOnRoll && buff.uses <= 0)) delete s.effects[p.id]
        }
      }
    }
    this.game.refresh()
    return parsed.length + ' effect' + (parsed.length === 1 ? '' : 's') + ' updated.'
  }
  run(command, args) {
    const e = this.game,
      s = e.s
    switch (command) {
      case 'reset':
        this.reset()
        return 'Live game · session overrides cleared.'
      case 'inspect': {
        const cal = calendar(s.clock),
          pass = seasonAt(s.clock)
        const count = Object.values(s.owned).reduce((n, x) => n + x, 0)
        return (
          new Date(s.clock).toISOString() +
          ' · Season ' +
          roman(pass.number) +
          '\n' +
          (cal.active.map((x) => x.name).join(' · ') || 'No annual event') +
          '\n' +
          s.rolls.toLocaleString() +
          ' rolls · ' +
          count.toLocaleString() +
          ' copies · ' +
            e.m.multiplier.toLocaleString() +
          '× luck'
        )
      }
      case 'simulate': {
        const stamp = Date.parse(args.join(' ').replace(/^(\d{4}-\d\d-\d\d)$/, '$1T00:00:00Z'))
        if (!Number.isFinite(stamp) || stamp < 0) throw Error('Enter a UTC date such as 2032-04-01.')
        this.game = new Engine(blank(stamp))
        return this.run('inspect', [])
      }
      case 'setrolls':
      case 'addrolls':
        s.rolls = Math.max(0, (command === 'addrolls' ? s.rolls : 0) + whole(args[0], 1e12))
        e.badges()
        e.collect()
        return s.rolls.toLocaleString() + ' rolls.'
      case 'setluck':
      case 'addluck':
        e.adminLuck = Math.min(
          1e7,
          Math.max(0, (command === 'addluck' ? e.adminLuck || 0 : 0) + whole(args[0], 1e7)),
        )
        e.refresh()
        return '+' + e.adminLuck.toLocaleString() + '% luck.'
      case 'givetitle':
      case 'addtitle': {
        const t = this.find(args.slice(0, -1))
        const n = amount(args.at(-1))
        this.put(t, n)
        return t.name + ' ×' + n.toLocaleString()
      }
      case 'givealltitles': {
        const pool = collection.filter((t) => !t.r.pass && !t.r.discord)
        for (const t of pool) if (!s.owned[t.id]) this.put(t, 1)
        return pool.length + ' distinct titles available.'
      }
      case 'roll': {
        const count = args.length ? amount(args[0], 1000) : 1
        if (e.sceneLocked) throw Error('Wait for the cutscene to finish.')
        const initialXP = s.pass.xp
        let rolls = 0
        for (let i = 0; i < count; i++) {
          if (e !== this.live) e.move(Math.max(s.clock, s.next))
          e.roll(s.clock, false)
          rolls++
          if (e.sceneLocked) break
        }
        if (!this.owner && initialXP < xpFor(200))
          s.pass.xp = Math.min(s.pass.xp, xpFor(200) - 1)
        // A bulk command should never block the UI with hundreds of reveals.
        if (count > 1) e.results = e.results.filter((h) => h.roll === s.rolls)
        return rolls + ' rolls · Last result ' + titles.get(s.history[0].id).name
      }
      case 'forcerolltitle': {
        const t = this.find(args)
        if (t.r.pass || t.r.discord) throw Error('This title is outside the rolling pool.')
        e.forced = t
        return 'Next roll · ' + t.name
      }
      case 'givexp': {
        const before = s.pass.xp
        const limit = !this.owner && before < xpFor(200) ? xpFor(200) - 1 : Number.MAX_SAFE_INTEGER
        s.pass.xp = Math.min(limit, before + amount(args[0], 1e12))
        return '+' + (s.pass.xp - before).toLocaleString() + ' Season XP.'
      }
      case 'giveitem': {
        const name = args.slice(0, -1).join(' ')
        const target = canonical(name)
        const n = amount(args.at(-1))
        const crate = Object.values(crateTypes).find((c) => canonical(c.name) === target) ||
          (target === 'normal crate' ? crateTypes.Potion : null)
        if (crate) {
          s[crate.key] = Math.min(Number.MAX_SAFE_INTEGER, (s[crate.key] || 0) + n)
          return crate.name + ' ×' + n.toLocaleString()
        }
        const p = potion(name)
        if (!p) throw Error('Item not found. Quote names with spaces.')
        grant(s, { [p.id]: n })
        return p.name + ' ×' + n.toLocaleString()
      }
      case 'unlimitedpotions':
        for (const p of brews.values()) s.potions[p.id] = Math.max(1_000_000, s.potions[p.id] || 0)
        return 'Potions refilled.'
      case 'givebuff':
      case 'removebuff':
        return this.buff(args, command === 'givebuff')
      case 'giveachievement':
      case 'removeachievement': {
        const name = names.get(canonical(args.join(' ')))
        if (!name) throw Error('Achievement not found.')
        if (command === 'giveachievement') e.unlock(name)
        else {
          e.unlocked.delete(name)
          s.achievements = s.achievements.filter((x) => x !== name)
        }
        e.refresh()
        return name + (e.unlocked.has(name) ? ' unlocked.' : ' removed.')
      }
      case 'giveallachievements':
        for (const name of names.values()) e.unlock(name)
        e.refresh()
        return names.size + ' achievements unlocked.'
    }
  }
}

export class OperatorSession {
  async handle(game, { command, args }, account) {
    if (command === 'logout') {
      this.controller?.reset()
      this.controller = null
      return { text: 'Logged out.' }
    }
    if (!account?.admin) return { text: 'Discord admin sign-in required.', error: true }
    if (this.controller?.live !== game || this.controller?.owner !== account.owner)
      this.controller = new OperatorLab(game, account.owner)
    try {
      const target = this.controller
      const result = target.run(command, args) ?? 'Unknown command. Type help.'
      const simulation = target.game !== game
      if (simulation) {
        target.game.results = []
        target.game.notes = []
      }
      return { text: (simulation ? 'Simulation · ' : '') + result, simulation }
    } catch (error) {
      return { text: error.message, error: true }
    }
  }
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
