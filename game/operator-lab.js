import { titles, collection, groups, brews } from './catalog.js'
import { Engine } from './engine.js'
import { blank } from './save.js'
import { achievements, collectors } from './content.js'
import { grant } from './pass.js'
import { calendar, roman, seasonAt } from './calendar.js'
import { compile, sample } from './rng.js'

export const operatorHelp = [
  ['inspect', 'Read the lab state.'],
  ['roll [amount]', 'Run up to 1,000 test rolls.'],
  ['simulate <UTC date>', 'Start a new lab at that date.'],
  ['preview <title>', 'Play a reveal, including retired titles and Seasoned.'],
  ['setRolls / addRolls <amount>', 'Change the lab roll count.'],
  ['setLuck / addLuck <percent>', 'Change the lab luck bonus.'],
  ['giveTitle / addTitle "rarity" ["title"] <amount>', 'Add copies to the lab inventory.'],
  ['forceRollTitle "rarity" ["title"]', 'Override the next lab roll.'],
  ['giveAllTitles', 'Add one of every legacy and rolling title.'],
  ['givePotion "name" <amount>', 'Change the lab potion inventory.'],
  ['unlimitedPotions', 'Refill every potion to one million.'],
  [
    'giveBuff / removeBuff "name" <duration | uses | forever>',
    'Change an effect. Separate potion groups with commas.',
  ],
  ['giveAchievement / removeAchievement "name"', 'Change a lab achievement.'],
  ['giveAllAchievements', 'Unlock all achievements in the lab.'],
  ['reset', 'Clear the lab.'],
  ['logout', 'Leave admin mode and discard the lab.'],
]
const names = new Map([...achievements, ...collectors].map((a) => [a.name.toLowerCase(), a.name]))
const canonical = (v = '') => v.normalize('NFKC').toLowerCase().trim()
const groupsByName = new Map()
for (const r of groups.values())
  for (const name of [r.name, r.id, r.type]) groupsByName.set(canonical(name), r)
export function findAura(first, subtitle = '') {
  const n = canonical(first),
    secondary = canonical(subtitle)
  const r = groupsByName.get(n)
  if (r && secondary) return r.entries.find((t) => canonical(t.name) === secondary)
  return titles.get(first) || collection.find((t) => canonical(t.name) === n) || r?.entries[0]
}
const potion = (name) => {
  const n = canonical(name)
  return brews.get(name) || [...brews.values()].find((p) => canonical(p.name) === n)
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
const units = { y: 31536000, mo: 2592000, w: 604800, d: 86400, h: 3600, min: 60, m: 60, s: 1, sec: 1 }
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
  constructor(preview, now) {
    this.preview = preview
    this.now = now
    this.reset(now())
  }
  reset(now) {
    this.game = new Engine(blank(now))
    this.extra = 0
    this.forced = null
  }
  find(args) {
    const t = findAura(args[0], args.slice(1).join(' ')) || findAura(args.join(' '))
    if (!t) throw Error('Title or rarity not found. Quote names with spaces.')
    return t
  }
  put(t, count) {
    if (t.r.pass) throw Error('Seasoned is only awarded by the Unnamed Pass.')
    const s = this.game.s
    s.owned[t.id] = (s.owned[t.id] || 0) + count
    s.discoveries[t.id] ??= { roll: s.rolls, luck: 1 + this.game.m.luck / 100, time: s.clock }
    this.game.inventory(t.r, count)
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
    for (const [p, n, text] of parsed) {
      if (add) {
        const buff = (s.effects[p.id] ??= { end: s.clock, uses: 0 })
        if (p.consumeOnRoll) {
          buff.uses = Math.min(1_000_000, buff.uses + n)
          buff.end = s.clock + forever
        } else buff.end = Math.min(s.clock + forever, buff.end + n)
      } else {
        const buff = s.effects[p.id]
        if (!buff) continue
        if (text === 'forever') delete s.effects[p.id]
        else {
          if (p.consumeOnRoll) buff.uses -= n
          else buff.end -= n
          if (buff.end <= s.clock || (p.consumeOnRoll && buff.uses <= 0)) delete s.effects[p.id]
        }
      }
    }
    this.game.refresh()
    return parsed.length + ' lab effect' + (parsed.length === 1 ? '' : 's') + ' updated.'
  }
  run(command, args) {
    const e = this.game,
      s = e.s
    switch (command) {
      case 'reset':
        this.reset(this.now())
        return 'Lab reset.'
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
          (1 + (this.extra + e.m.luck) / 100).toLocaleString() +
          '× luck'
        )
      }
      case 'preview': {
        const t = this.find(args)
        this.preview(t)
        return 'Preview queued · ' + t.name
      }
      case 'simulate': {
        const stamp = Date.parse(args.join(' ').replace(/^(\d{4}-\d\d-\d\d)$/, '$1T00:00:00Z'))
        if (!Number.isFinite(stamp) || stamp < 0) throw Error('Enter a UTC date such as 2032-04-01.')
        this.reset(stamp)
        return this.run('inspect', [])
      }
      case 'setrolls':
      case 'addrolls':
        s.rolls = Math.max(0, (command === 'addrolls' ? s.rolls : 0) + whole(args[0], 1e12))
        e.badges()
        e.collect()
        return s.rolls.toLocaleString() + ' lab rolls.'
      case 'setluck':
      case 'addluck':
        this.extra = Math.min(
          1e7,
          Math.max(0, (command === 'addluck' ? this.extra : 0) + whole(args[0], 1e7)),
        )
        return '+' + this.extra.toLocaleString() + '% lab luck.'
      case 'givetitle':
      case 'addtitle': {
        const t = this.find(args.slice(0, -1))
        const n = amount(args.at(-1))
        this.put(t, n)
        return t.name + ' ×' + n.toLocaleString()
      }
      case 'givealltitles':
        for (const t of collection) if (!t.r.pass && !s.owned[t.id]) this.put(t, 1)
        return collection.length - 1 + ' distinct titles available in the lab.'
      case 'roll': {
        const count = args.length ? amount(args[0], 1000) : 1
        let last, bonus, pool, table
        for (let i = 0; i < count; i++) {
          const next = Math.max(s.clock, s.next)
          e.move(next)
          const m = e.m
          if (this.extra && (bonus !== m.luck || pool !== e.calendar.key)) {
            bonus = m.luck
            pool = e.calendar.key
            table = compile(bonus + this.extra, pool)
          }
          const selected = this.forced || sample(table || e.table, s.rolls + 1, m.descendent)
          this.forced = null
          e.roll(next, false, selected)
          last = selected.name
          e.results = []
          e.notes = []
        }
        return count + ' lab rolls · Last result ' + last
      }
      case 'forcerolltitle': {
        const t = this.find(args)
        if (t.r.pass) throw Error('Seasoned is only awarded by the Unnamed Pass.')
        this.forced = t
        return 'Next lab roll · ' + t.name
      }
      case 'givepotion': {
        const p = potion(args[0])
        if (!p) throw Error('Potion not found. Quote names with spaces.')
        const n = amount(args[1])
        grant(s, { [p.id]: n })
        return p.name + ' ×' + n.toLocaleString()
      }
      case 'unlimitedpotions':
        for (const p of brews.values()) s.potions[p.id] = Math.max(1_000_000, s.potions[p.id] || 0)
        return 'Lab potions refilled.'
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
        return names.size + ' achievements unlocked in the lab.'
    }
  }
}
