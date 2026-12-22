export const VERSION = '2.0.0'
export const rolloverHour = 17
export const rolloverOffset = rolloverHour * 3_600_000
export const EPOCH = Date.UTC(2026, 11, 16, rolloverHour)
export const eventLuckTenths = 12
const DAY = 86400000
export const events = [
  [
    'winter',
    'Winter',
    1,
    7,
    2,
    7,
    'snowflake',
    '#b4eeff',
    'Winter Fest returns with snowfall and its original potion stock in the legacy vault.',
  ],
  [
    'valentines',
    'Valentine’s',
    2,
    13,
    2,
    15,
    'heart',
    '#ff96bc',
    'Falling hearts herald the return of Heart and its four titles.',
  ],
  [
    'easter',
    'Easter',
    3,
    25,
    4,
    20,
    'egg',
    '#fcdf87',
    'Look for the golden star, Easter Egg and Easter Bunny.',
  ],
  [
    'fools',
    'April Fools',
    4,
    1,
    4,
    1,
    'masks-theater',
    '#dcadff',
    'The version 0.0 prank returns with its swapped sounds. Easter rolls continue.',
  ],
  [
    'summer',
    'Summer',
    6,
    20,
    8,
    20,
    'sun',
    '#6ddffa',
    'Four coastal rarities return, from Wave to Tidal Wave.',
  ],
  [
    'halloween',
    'Halloween',
    10,
    20,
    11,
    5,
    'ghost',
    '#ffaf6b',
    'Finish all four daily quests for Halloween Crates with a chance at Bloody and Pumpkin potions.',
  ],
  [
    'christmas',
    'Christmas',
    12,
    20,
    12,
    27,
    'tree',
    '#8ce6b4',
    'Ten original holiday rarities return, from Crimson Stocking to North Star.',
  ],
].map(([id, name, m, d, lastM, lastD, icon, color, story]) => ({
  id,
  name,
  m,
  d,
  lastM,
  lastD,
  icon,
  color,
  story,
}))
export const byEvent = new Map(events.map((e) => [e.id, e]))

export function calendar(now) {
  const year = new Date(now).getUTCFullYear()
  const all = events
    .map((e) => {
      const y = year + (now >= Date.UTC(year, e.lastM - 1, e.lastD + 1, rolloverHour) ? 1 : 0)
      const start = Date.UTC(y, e.m - 1, e.d, rolloverHour),
        end = Date.UTC(y, e.lastM - 1, e.lastD + 1, rolloverHour)
      return { ...e, start, end, active: start <= now, at: start <= now ? end : start }
    })
    .sort((a, b) => a.at - b.at)
  const active = all.filter((e) => e.active)
  return {
    all,
    active,
    halloween: active.some((e) => e.id === 'halloween'),
    focus: active[0] || all[0],
    next: all[0].at,
    key: active.map((e) => e.id).join('|'),
  }
}

export function addMonths(t, n) {
  const d = new Date(t),
    day = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + n)
  const end = new Date(d)
  end.setUTCMonth(end.getUTCMonth() + 1, 0)
  d.setUTCDate(Math.min(day, end.getUTCDate()))
  return d.getTime()
}
export function season(number) {
  return { number, start: addMonths(EPOCH, 2 * (number - 1)), end: addMonths(EPOCH, 2 * number) }
}
function months(a, b) {
  const x = new Date(a),
    y = new Date(b)
  return (y.getUTCFullYear() - x.getUTCFullYear()) * 12 + y.getUTCMonth() - x.getUTCMonth()
}
export function seasonAt(t) {
  let n = Math.max(1, 1 + Math.floor(months(EPOCH, t) / 2))
  if (n > 1 && season(n).start > t) n--
  return season(n)
}
const numerals = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
]
export function roman(n) {
  if (n >= 4000) return '(' + roman(Math.floor(n / 1000)) + ')' + roman(n % 1000)
  let s = ''
  for (const [v, c] of numerals) {
    s += c.repeat(Math.floor(n / v))
    n %= v
  }
  return s
}

export function nextLaunch(now, cal = calendar(now)) {
  const current = seasonAt(now)
  const beforeSeason = now < current.start
  const seasonStart = beforeSeason ? current.start : current.end
  const seasonName = 'Season ' + roman(current.number + Number(!beforeSeason))
  const event = cal.all.find((entry) => entry.start > now)
  if (event?.start === seasonStart) return { at: seasonStart, title: seasonName + ' and ' + event.name + ' start in' }
  if (event && event.start < seasonStart) return { at: event.start, title: event.name + ' starts in' }
  return { at: seasonStart, title: seasonName + ' starts in' }
}

export function remaining(now, until) {
  if (until <= now) return '0 seconds'
  let m = months(now, until)
  if (addMonths(now, m) > until) m--
  const parts = []
  function append(value, unit) {
    if (value) parts.push(value + ' ' + unit + (value === 1 ? '' : 's'))
  }
  append(Math.floor(m / 12), 'year')
  append(m % 12, 'month')
  let ms = until - addMonths(now, m)
  if (m === 0 && ms >= 14 * DAY) {
    append(Math.floor(ms / (7 * DAY)), 'week')
    ms %= 7 * DAY
  }
  for (const [size, unit] of [
    [DAY, 'day'],
    [3600000, 'hour'],
    [60000, 'minute'],
    [1000, 'second'],
  ]) {
    if (parts.length === 2) break
    append(Math.floor(ms / size), unit)
    ms %= size
  }
  return parts.join(', ') || '1 second'
}
export const date = (t) =>
  new Date(t).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
export const countdown = (e, now) =>
  e.name + (e.active ? ' ends in ' : ' starts in ') + remaining(now, e.at)
export const versionText = (now, cal = calendar(now)) =>
  'v' + VERSION + ' · ' + countdown(cal.focus, now)
