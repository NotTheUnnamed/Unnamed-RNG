import {
  collection,
  titles,
  groups,
  art,
  item,
  brews,
  packs,
  classification,
  buckets,
} from './catalog.js'
import { achievements, collectors, luckTiers, speedTiers, potions, bundles } from './content.js'
import { ingredients, tier } from './engine.js'
import { byEvent, date, remaining, roman, season, countdown } from './calendar.js'
import { levelOf, xpFor, reward, passId } from './pass.js'
import { settings, presets } from './preferences.js'

export const $ = (sel) => document.querySelector(sel)
export const esc = (v) =>
  String(v)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
export const num = (n) => n.toLocaleString('en-US')
export const icon = (k) => '<i class="fa-solid fa-' + k + '" aria-hidden="true"></i>'
export const btn = (action, text, id = '', cls = '', disabled = false) =>
  '<button data-do="' +
  action +
  '" data-id="' +
  esc(id) +
  '" class="' +
  cls +
  '" ' +
  (disabled ? 'disabled' : '') +
  '>' +
  text +
  '</button>'
export const version = () =>
  btn('calendar', icon('calendar-days') + '<span data-version></span>', '', 'version')
export const progress = (pct, id = '') =>
  '<div class="progress"><b ' + (id ? 'id="' + id + '"' : '') + ' style="width:' + pct + '%"></b></div>'
export const label = (r, name = r.name) =>
  '<strong class="rarity ' + r.bucket + '">' + esc(name) + '</strong>'
export function shortTime(ms) {
  const n = Math.max(0, Math.ceil(ms / 1000)),
    h = Math.floor(n / 3600),
    m = Math.floor((n % 3600) / 60)
  return h ? h + 'h ' + m + 'm' : m ? m + 'm ' + (n % 60) + 's' : n + 's'
}
export function artImage(t, cls = '') {
  return '<img loading="lazy" class="' + cls + '" alt="" src="' + art(t.r) + '">'
}
const titleItems = collection.slice().sort((a, b) => a.r.rank - b.r.rank)
export const pages = [
  ['roll', 'dice-d20', 'Roll'],
  ['titles', 'layer-group', 'Titles'],
  ['potions', 'flask', 'Potions'],
  ['pass', 'medal', 'Pass'],
  ['stats', 'chart-simple', 'Stats'],
  ['settings', 'gear', 'Settings'],
]
export const nav = pages.map(([k, i, v]) => btn('tab', icon(i) + '<span>' + v + '</span>', k)).join('')
export const prefs = {
  search: '',
  filter: 'All',
  sort: 'Rarity ↑',
  rarity: 'All tiers',
  list: false,
  potions: 'Inventory',
  stats: 'Overview',
  category: 'General',
}
const option = (arr, current) =>
  arr.map((v) => '<option ' + (v === current ? 'selected' : '') + '>' + esc(v) + '</option>').join('')
export function tabs(values, current, type) {
  return (
    '<div class="actions sub">' +
    values.map((v) => btn(type, esc(v), v, v === current ? 'selected' : '')).join('') +
    '</div>'
  )
}
function head(name, detail = '') {
  return (
    '<div class="between heading"><h2>' +
    icon(
      {
        Settings: 'gear',
        'Title inventory': 'layer-group',
        Statistics: 'chart-simple',
        Potions: 'flask',
      }[name],
    ) +
    ' ' +
    name +
    '</h2>' +
    detail +
    '</div>'
  )
}
export const listBox =
  '<div class="scroll" tabindex="0" aria-label="Scrollable collection"><div class="spacer"></div></div>'
export function available(t, cal) {
  const r = t.r
  if (r.pass) return classification
  if (r.legacy) return 'Permanently retired'
  if (r.descended) return 'Descendent Potion only'
  if (!r.event) return r.gate ? 'Every ' + num(r.gate) + ' rolls' : 'Standard pool'
  const e = cal.all.find((e) => e.id === r.event)
  return e.name + (e.active ? ' · Active' : ' · Returns ' + date(e.start))
}
export function titleView(s) {
  return (
    head('Title inventory', '<span id="completion"></span>') +
    '<div class="filter"><input type="search" aria-label="Search titles" id="search" placeholder="Search titles or rarities" value="' +
    esc(prefs.search) +
    '">' +
    '<select id="filter" aria-label="Collection">' +
    option(
      [
        'All',
        'Owned',
        'Discovered',
        'Undiscovered',
        'Favorites',
        'Available',
        'Events',
        'Retired',
        'Pass',
      ],
      prefs.filter,
    ) +
    '</select>' +
    '<select id="rarity" aria-label="Tier">' +
    option(['All tiers', ...Object.values(buckets)], prefs.rarity) +
    '</select>' +
    '<select id="sort" aria-label="Sort">' +
    option(['Rarity ↑', 'Rarity ↓', 'Name', 'Quantity', 'Newest'], prefs.sort) +
    '</select>' +
    btn('layout', icon(prefs.list ? 'border-all' : 'list') + '<span class="sr">Switch layout</span>') +
    '</div>' +
    listBox
  )
}
export function filtered(s, cal) {
  const q = prefs.search.toLowerCase().trim()
  const arr = titleItems.filter((t) => {
    const { id, name, r } = t
    if (q && !(name + ' ' + r.type + ' ' + r.id + ' ' + (r.event || '')).toLowerCase().includes(q))
      return false
    if (prefs.rarity !== 'All tiers' && buckets[r.bucket] !== prefs.rarity) return false
    switch (prefs.filter) {
      case 'Owned':
        return s.owned[id]
      case 'Discovered':
        return s.discoveries[id]
      case 'Undiscovered':
        return !s.discoveries[id]
      case 'Favorites':
        return s.favorites.includes(id)
      case 'Events':
        return r.event
      case 'Retired':
        return r.legacy
      case 'Pass':
        return r.pass
      case 'Available':
        return (
          !r.pass && !r.legacy && !r.descended && (!r.event || cal.active.some((e) => e.id === r.event))
        )
      default:
        return true
    }
  })
  if (prefs.sort === 'Rarity ↓') arr.reverse()
  if (prefs.sort === 'Name') arr.sort((a, b) => a.name.localeCompare(b.name))
  if (prefs.sort === 'Quantity') arr.sort((a, b) => (s.owned[b.id] || 0) - (s.owned[a.id] || 0))
  if (prefs.sort === 'Newest')
    arr.sort((a, b) => (s.discoveries[b.id]?.roll ?? -1) - (s.discoveries[a.id]?.roll ?? -1))
  return arr
}
export function titleCard(t, s, cal) {
  const { id, r } = t,
    n = s.owned[id] || 0
  return btn(
    'title',
    artImage(t, 'cover') +
      '<span class="row">' +
      (s.favorites.includes(id) ? icon('star') : '') +
      (s.equipped === id
        ? icon('check') + ' Equipped'
        : n
          ? '×' + num(n)
          : s.discoveries[id]
            ? 'Discovered'
            : icon('lock') + ' Unowned') +
      '</span>' +
      '<span class="ellip">' +
      esc(t.name) +
      '</span><small class="ellip">' +
      label(r) +
      ' · ' +
      r.label +
      '</small>' +
      '<small class="ellip">' +
      (r.pass ? 'Level 200' : r.event || r.legacy || r.descended || r.gate ? available(t, cal) : '') +
      '</small>',
    id,
    'tile title-tile ' + (n ? 'owned ' : '') + (r.pass ? 'exclusive' : ''),
  )
}
export function titleDetails(t, s, cal) {
  const { id, r } = t,
    d = s.discoveries[id],
    n = s.owned[id] || 0,
    f = s.favorites.includes(id),
    on = s.equipped === id
  const note = r.pass
    ? 'Claim level 200 in any season.'
    : r.descended
      ? 'Separate potion draw · 1 in ' + (r.id === 'destitBgImg' ? 333 : 444)
      : 'Base check · 1 in ' +
        num(r.odds) +
        (r.gate ? ' on every ' + num(r.gate) + 'th roll' : '') +
        (r.titles.length > 1
          ? '. Each of the ' + r.titles.length + ' titles is equally likely after this rarity wins.'
          : '')
  return (
    artImage(t, 'poster') +
    '<h3>' +
    label(r) +
    ' · ' +
    esc(r.label) +
    '</h3><p>' +
    available(t, cal) +
    '</p><p class="muted">' +
    note +
    '</p>' +
    '<p>' +
    num(n) +
    ' owned' +
    (d ? ' · First found on roll ' + num(d.roll) + ' at ' + d.luck.toFixed(2) + '× luck' : '') +
    '</p>' +
    '<div class="actions">' +
    (n
      ? btn('equip', on ? 'Unequip' : 'Equip', id, 'gold') +
        btn('favorite', icon('star') + (f ? 'Unfavorite' : 'Favorite'), id)
      : '') +
    (d || r.legacy ? btn('replay', icon('film') + ' Replay', id) : '') +
    (n && !r.pass && !f && !on ? btn('remove', icon('trash') + ' Discard', id) : '') +
    '</div>'
  )
}
export function potionView() {
  return (
    head('Potions', btn('pause', '', '', 'pause')) +
    tabs(['Inventory', 'Crafting', 'Legacy bundles'], prefs.potions, 'potions') +
    '<div id="activeBuffs" class="muted"></div>' +
    listBox
  )
}
export const effect = (p) =>
  '+' +
  num(p.effectPercent) +
  '% ' +
  p.type +
  ' · ' +
  (p.consumeOnRoll
    ? 'Next ' + (p.consumeUses ? p.consumeUses + ' rolls' : 'roll')
    : shortTime(p.durationSeconds * 1000))
export function payout(items) {
  return (
    '<div class="loot">' +
    Object.entries(items)
      .map(
        ([id, n]) =>
          '<span><img alt="" src="' +
          item(brews.get(id).image) +
          '">' +
          num(n) +
          ' × ' +
          brews.get(id).name +
          '</span>',
      )
      .join('') +
    '</div>'
  )
}
export function potionCard(p, s) {
  const isBundle = !!p.items,
    claimed = s.bundles.includes(p.id)
  if (isBundle)
    return btn(
      'pack',
      '<img src="' +
        item(p.image) +
        '" alt=""><b>' +
        p.name +
        '</b><small>' +
        p.description +
        '</small><span>' +
        (claimed ? 'Unobtainable · Claimed' : 'Final free claim') +
        '</span>',
      p.id,
      'tile pack ' + (claimed ? 'retired' : ''),
    )
  const crafting = prefs.potions === 'Crafting'
  const ready = crafting ? ingredients(s, p).every((c) => c.have >= c.n) : s.potions[p.id]
  return (
    '<article class="tile brew ' +
    p.type +
    '"><img alt="" loading="lazy" src="' +
    item(p.image) +
    '"><b>' +
    p.name +
    '</b><small>' +
    effect(p) +
    '</small><div class="between"><span>×' +
    num(s.potions[p.id] || 0) +
    '</span>' +
    btn(crafting ? 'recipe' : 'potion', crafting ? 'Recipe' : 'Details', p.id) +
    (!crafting ? btn('quick', 'Use', p.id, '', !ready) : '') +
    '</div></article>'
  )
}
export const potionList = () =>
  prefs.potions === 'Legacy bundles'
    ? bundles
    : prefs.potions === 'Crafting'
      ? potions.filter((p) => p.craftCost)
      : potions
export function potionInfo(s, id, craft) {
  const p = brews.get(id),
    n = s.potions[id] || 0
  const cost = ingredients(s, p)
  return (
    '<div class="row"><img class="bottle" alt="" src="' +
    item(p.image) +
    '"><div><h3>' +
    effect(p) +
    '</h3><p>' +
    num(n) +
    ' owned</p><small>' +
    (p.eventExclusive || 'Same potion extends its duration. Different effects add together.') +
    '</small></div></div>' +
    (craft
      ? '<small>Favorites and equipped titles are protected.</small>' +
        cost
          .map(
            (c) =>
              '<div class="between line"><span>' +
              c.name +
              '</span><b class="' +
              (c.have >= c.n ? 'ok' : '') +
              '">' +
              num(c.have) +
              ' / ' +
              c.n +
              '</b></div>',
          )
          .join('') +
        btn(
          'craft',
          'Craft one',
          id,
          'gold',
          cost.some((c) => c.have < c.n),
        )
      : '<div class="actions"><input aria-label="Quantity" type="number" id="amount" value="1" min="1" max="' +
        n +
        '">' +
        btn('drink', 'Use potion', id, 'gold', !n) +
        btn('all', 'Use all', id, '', !n) +
        '</div>')
  )
}
export function passView(s) {
  const p = s.pass,
    period = season(p.number)
  return (
    '<div class="passHero"><div><div class="kicker">Unnamed Pass · Season ' +
    roman(p.number) +
    '</div>' +
    '<h2 id="level"></h2><p class="muted">' +
    date(period.start) +
    ' – ' +
    date(period.end) +
    ' · 00:00 UTC</p>' +
    '<span data-until="' +
    period.end +
    '"></span>' +
    progress(0, 'xp') +
    '<small id="xpText"></small></div>' +
    btn('title', '<img src="art/seasoned.webp" alt="Seasoned · Level 200">', passId, 'showcase') +
    '</div>' +
    '<div class="between actions">' +
    btn('claimAll', icon('gift') + ' Claim all', '', 'gold') +
    btn('jump', 'Level 200', 200) +
    btn('jump', 'My level', 'current') +
    btn('archive', icon('clock-rotate-left') + ' Seasons') +
    '</div>' +
    listBox
  )
}
export function passCard(s, level) {
  const p = s.pass,
    award = reward(p.number, level),
    [id, n] = Object.entries(award.items)[0],
    brew = brews.get(id)
  const state = level <= p.claimed ? 'Claimed' : level <= levelOf(p.xp) ? 'Available' : 'Locked'
  return btn(
    'preview',
    '<span class="kicker">Level ' +
      num(level) +
      '</span><img loading="lazy" src="' +
      (award.exclusive ? 'art/seasoned.webp' : item(award.pack?.image || brew.image)) +
      '" alt="">' +
      '<b>' +
      (award.exclusive ? 'Seasoned' : award.pack ? award.pack.name : n + ' × ' + brew.name) +
      '</b><small>' +
      icon(state === 'Locked' ? 'lock' : state === 'Claimed' ? 'check' : 'gift') +
      ' ' +
      state +
      '</small>',
    level,
    'tile reward ' + state + (award.milestone ? ' milestone' : ''),
  )
}
export function passDetails(s, level) {
  const a = reward(s.pass.number, level),
    earned = level <= levelOf(s.pass.xp),
    claimed = level <= s.pass.claimed
  return (
    (a.exclusive
      ? '<img class="poster" src="art/seasoned.webp" alt="Seasoned"><h3>Seasoned · ' +
        classification +
        '</h3>'
      : '') +
    (a.pack ? '<h3>' + a.pack.name + ' + bonus</h3>' : '') +
    payout(a.items) +
    btn(
      'claim',
      claimed
        ? 'Claimed'
        : earned
          ? 'Claim through level ' + num(level)
          : num(xpFor(level)) + ' XP required',
      level,
      'gold',
      claimed || !earned,
    )
  )
}
export function seasonHistory(s) {
  return (
    '<p>' +
    num(s.completions) +
    ' completed seasons</p><p class="muted">Earn 1 XP per roll, 10 extra for a new title and 100 every 1,000 rolls. Overflow continues after level 200. Unclaimed rewards arrive automatically when the season ends.</p>' +
    s.archive
      .map(
        (a) =>
          '<div class="line">Season ' +
          roman(a.number) +
          ' · Level ' +
          num(a.level) +
          ' · ' +
          num(a.xp) +
          ' XP · ' +
          a.auto +
          ' auto-claimed</div>',
      )
      .join('')
  )
}
export function statView() {
  return (
    head('Statistics') +
    tabs(['Overview', 'History', 'Achievements'], prefs.stats, 'stats') +
    (prefs.stats === 'Overview' ? '<div id="metrics" class="scroll"></div>' : listBox)
  )
}
export const historyLine = (h) => {
  const t = titles.get(h.id)
  return (
    '<div class="log"><strong>' +
    label(t.r, t.name) +
    '</strong><small>' +
    esc(t.r.name) +
    ' · ' +
    t.r.label +
    '</small></div>'
  )
}
export const statList = (s) => (prefs.stats === 'History' ? s.history : [...achievements, ...collectors])
export function statCard(a, s) {
  if (a.id)
    return btn(
      'title',
      historyLine(a) +
        '<small>#' +
        num(a.roll) +
        ' · ' +
        a.luck.toFixed(2) +
        '×' +
        (a.saved ? '' : ' · Discarded') +
        '</small>',
      a.id,
      'historyRow',
    )
  const done = s.achievements.includes(a.name)
  const goal = a.count
    ? num(a.count) + (collectors.includes(a) ? ' achievements' : ' rolls')
    : a.timeCount
      ? shortTime(a.timeCount * 1000) + ' played'
      : a.inventoryCount
        ? a.inventoryCount + ' vault items'
        : a.requiredTitle ||
          buckets[a.requiredEventBucket || a.rarityBucket] ||
          (a.minEventTitleCount
            ? a.minEventTitleCount + ' event items'
            : a.minDistinctEventBuckets + ' event collections')
  return (
    '<div class="tile badge ' +
    (done ? 'ok' : '') +
    '">' +
    icon(done ? 'trophy' : 'lock') +
    '<div><b>' +
    esc(a.name) +
    '</b><br><small>' +
    esc(goal) +
    '</small></div></div>'
  )
}
export function metrics(s) {
  const values = [
    ['Total rolls', num(s.rolls)],
    ['Time played', shortTime(s.playMs)],
    ['Titles discovered', num(Object.keys(s.discoveries).length) + ' / ' + titles.size],
    ['Rarest roll', s.best ? titles.get(s.best).r.type : '—'],
    ['Achievements', s.achievements.length + ' / ' + (achievements.length + collectors.length)],
    ['Pass completions', num(s.completions)],
    ['Collector luck', '+' + tier(s, luckTiers) + '%'],
    ['Collector speed', '+' + tier(s, speedTiers) + '%'],
    ['Titles in storage', num(Object.values(s.owned).reduce((a, b) => a + b, 0))],
  ]
  return (
    values
      .map(
        ([name, value]) =>
          '<article><small>' +
          icon(
            [
              'dice-d20',
              'clock',
              'layer-group',
              'gem',
              'trophy',
              'medal',
              'clover',
              'bolt',
              'box-archive',
            ][values.findIndex((v) => v[0] === name)],
          ) +
          ' ' +
          name +
          '</small><h3>' +
          esc(value) +
          '</h3></article>',
      )
      .join('') +
    '<p class="muted">Each eligible rarity gets an independent check. The rarest success wins. Luck raises chances outside the Under 100 tier and filters out base odds below your luck multiplier. If every check misses, you get the most common eligible standard or event rarity.</p>'
  )
}

function field(k, cfg, value) {
  const [text, type, minMax, step] = cfg
  let input
  if (typeof type === 'boolean')
    input = '<input type="checkbox" data-set="' + k + '" ' + (value ? 'checked' : '') + '>'
  else if (Array.isArray(type))
    input =
      '<select data-set="' +
      k +
      '">' +
      type
        .map((v, i) => {
          const n = k === 'fps' ? v : i
          return (
            '<option value="' +
            n +
            '" ' +
            (n === value ? 'selected' : '') +
            '>' +
            (v || 'Unlimited') +
            '</option>'
          )
        })
        .join('') +
      '</select>'
  else
    input =
      '<input type="' +
      (minMax > 1000 ? 'number' : 'range') +
      '" data-set="' +
      k +
      '" min="' +
      type +
      '" max="' +
      minMax +
      '" step="' +
      step +
      '" value="' +
      value +
      '">' +
      (minMax <= 1000 ? '<output>' + value + '%</output>' : '')
  return (
    '<label class="between line"><span>' + text + '</span><span class="row">' + input + '</span></label>'
  )
}
const sectionIcons = [
  'sliders',
  'gamepad',
  'wand-magic-sparkles',
  'gauge-high',
  'volume-high',
  'film',
  'calendar-days',
  'universal-access',
  'bell',
  'hard-drive',
]
export function settingsView(s) {
  const cat = prefs.category
  return (
    head('Settings', version()) +
    '<div class="settings"><div class="categories">' +
    Object.keys(settings)
      .map((c, i) => btn('category', icon(sectionIcons[i]) + c, c, c === cat ? 'selected' : ''))
      .join('') +
    '</div>' +
    '<div class="scroll options"><h3>' +
    cat +
    '</h3>' +
    (['Graphics', 'Performance'].includes(cat)
      ? '<div class="actions">' +
        Object.keys(presets)
          .map((name) => btn('preset', name, name))
          .join('') +
        '</div>'
      : '') +
    Object.entries(settings[cat])
      .map(([k, cfg]) => field(k, cfg, s.settings[k]))
      .join('') +
    (cat === 'Accessibility'
      ? '<p class="muted">Reduced motion follows your system preference, even when switched off here. Photosensitive mode blocks light pulses, shakes and animated profile media.</p>'
      : '') +
    (cat === 'General'
      ? '<div class="actions">' +
        btn('menu', 'Main menu') +
        btn('creator', 'Creator') +
        btn('calendar', 'Event calendar') +
        '</div><p class="muted">Press R to roll, A to toggle Auto Roll and Esc to go back.</p>'
      : '') +
    (cat === 'Gameplay'
      ? '<p class="muted">Discarding affects future duplicates. First discoveries and favorites stay safe.</p>' +
        btn('tiers', 'Discard by tier')
      : '') +
    (cat === 'Data / Save'
      ? '<p>Progress saves automatically on this device. Export a file before changing browsers or clearing site data.</p><div class="actions">' +
        btn('export', icon('download') + ' Export save') +
        btn('import', icon('upload') + ' Import save') +
        btn('backup', 'Create backup') +
        btn('restore', 'Restore backup') +
        '</div><p class="muted">Import supports original encrypted saves. Restoring replaces current progress. Final bundle claims stay closed.</p>' +
        (s.legacy.length
          ? '<h3>Unmatched original records</h3><p>' +
            s.legacy
              .slice(0, 50)
              .map((l) => esc(l.name) + ' · ' + esc(l.rarity))
              .join('<br>') +
            '</p>'
          : '')
      : '') +
    '</div></div>'
  )
}
export function eventView(cal, s, now) {
  return (
    '<p class="muted">Annual calendar · Dates include the last day shown. Events change at midnight UTC.</p>' +
    [...cal.all]
      .sort((a, b) => Number(b.active) - Number(a.active))
      .map((e) => {
        const rows = [...groups.values()].filter((r) => r.event === e.id)
        const all = rows.flatMap((r) => r.entries),
          n = all.filter((t) => s.discoveries[t.id]).length
        return (
          '<details ' +
          (e.active || e === cal.focus ? 'open' : '') +
          '><summary><b style="color:' +
          e.color +
          '">' +
          icon(e.icon) +
          ' ' +
          e.name +
          (e.active ? ' · Live' : '') +
          '</b> ' +
          date(e.start) +
          ' – ' +
          date(e.end - 1) +
          '<small data-event="' +
          e.id +
          '">' +
          countdown(e, now) +
          '</small></summary><p>' +
          e.story +
          '</p>' +
          (all.length
            ? '<small>' +
              n +
              ' / ' +
              all.length +
              ' discovered · ' +
              (e.active ? 'Available now' : 'Unavailable until ' + date(e.start)) +
              '</small><div class="actions">' +
              rows.map((r) => btn('eventGroup', label(r) + ' ' + r.label, r.id)).join('') +
              '</div>'
            : '') +
          '</details>'
        )
      })
      .join('')
  )
}
