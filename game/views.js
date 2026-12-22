import {
  collection,
  byClass,
  titles,
  groups,
  art,
  item,
  brews,
  packs,
  classification,
  playable,
  buckets,
} from './catalog.js'
import { achievements, collectors, luckTiers, speedTiers, potions, bundles } from './content.js'
import { amount, payoutItems, badges, gradeOf, prizes, badgeTotals, badgeProgress, crateTypes } from './rewards.js'
import { ingredients, tier } from './engine.js'
import { byEvent, date, remaining, roman, countdown, rolloverHour } from './calendar.js'
import { bundleLevel, levelOf, xpFor, reward, pendingChoice, bundleLock } from './pass.js'
import { settings, presets } from './preferences.js'
import { titleType } from './typography.js'
import { joinInActivity, joinInReceipt, monthlyBundle, monthlyClaimed, rewardMonth } from './role-rewards.js'

export const $ = (sel) => document.querySelector(sel)
export const esc = (v) =>
  String(v)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
export const num = (n) => n.toLocaleString('en-US')
export const crateLabel = (quantity, type = 'Potion') => num(quantity) + ' ' + crateTypes[type].name + (quantity === 1 ? '' : 's')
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
  ['quests', 'clipboard-list', 'Quests'],
  ['stats', 'chart-simple', 'Stats'],
  ['settings', 'gear', 'Settings'],
]
export const nav = pages.map(([k, i, v]) => btn('tab', icon(i) + '<span>' + v + '</span>', k)).join('')
export const supporterNav = '<button data-do="tab" data-id="supporter" aria-label="Supporter" hidden>' +
  icon('gem') + '<span>Supporter</span><span class="supporter-nav-short">Perks</span></button>'

const supporterMonth = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const supporterDate = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
})

export function supporterClaim(s, time, busy) {
  const claimed = monthlyClaimed(s, time)
  return '<span>' + supporterMonth.format(rewardMonth(time)) + '</span>' +
    btn('supporterMonthly', icon(claimed ? 'check' : 'gift') +
      (claimed ? ' Claimed this month' : busy ? ' Checking…' : ' Claim monthly bundle'), '', 'gold', claimed || busy)
}

export function supporterActivity(s, accountId, time, rewards) {
  const month = rewardMonth(time)
  const nextMonth = Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1, rolloverHour)
  const activity = (name, status, detail, active) =>
    '<li><div><strong>' + esc(name) + '</strong>' + detail +
    '</div><span class="supporter-status' + (active ? ' active' : '') + '">' + status + '</span></li>'
  const deadline = (label, at) => '<small>' + label + ' ' + supporterDate.format(at) + ' UTC</small>'
  const claimed = monthlyClaimed(s, time)
  const rows = [activity(monthlyBundle.name, claimed ? 'Claimed' : 'Available', deadline('Resets', nextMonth), !claimed)]
  for (const gift of joinInActivity(time, rewards)) {
    const received = Object.hasOwn(s.roleRewards?.receipts ?? {}, joinInReceipt(gift.id))
    const active = time < gift.endsAt
    const eligible = !gift.accounts || gift.accounts.has(accountId)
    const status = received ? 'Received' : active ? eligible ? 'Active' : 'Limited eligibility' : 'Ended'
    const items = Object.entries(gift.items).map(([id, quantity]) => {
      const name = brews.get(id)?.name || Object.values(crateTypes).find((crate) => crate.key === id).name
      return num(quantity) + ' × ' + esc(name)
    }).join(' · ')
    const end = active ? '<small>Ends in <span data-until="' + gift.endsAt + '"></span></small>' : deadline('Ended', gift.endsAt)
    rows.push(activity(gift.name, status, end + '<small>' + items + '</small>', active && eligible && !received))
  }
  return rows.join('')
}

export function supporterView() {
  return `
    <div class="supporter-page">
      <h1>${icon('gem')} Supporter</h1>
      <div class="supporter-bundle">
        <img class="supporter-banner" src="${item(monthlyBundle.image)}" alt="">
        <div class="supporter-bundle-content">
          <p class="kicker">Monthly reward</p>
          <h2>${esc(monthlyBundle.name)}</h2>
          <ul class="supporter-items">${Object.entries(monthlyBundle.items).map(([id, quantity]) => {
            const brew = brews.get(id)
            return '<li><img src="' + item(brew.image) + '" alt=""><span><b>' +
              num(quantity) + '</b>' + esc(brew.name) + '</span></li>'
          }).join('')}</ul>
          <div id="supporter-claim" class="supporter-claim"></div>
          <p class="muted">Claim once per month. Resets on the first at 17:00 UTC.</p>
        </div>
      </div>
      <div class="supporter-extra">
        <div class="supporter-activity">
          <h2>${icon('clock')} Reward activity</h2>
          <ul id="supporter-activity" aria-label="Current and recent rewards"></ul>
        </div>
        <div class="supporter-join">
          <h2>${icon('gift')} Join-in gifts</h2>
          <p>Open the game while signed in with an eligible Supporter account within 24 hours of a gift’s publication. Each gift is awarded once and appears in the rewards popup.</p>
          <p>Join-in gifts don’t stack. Only the latest published gift can be earned, and its window closes for everyone after 24 hours.</p>
        </div>
      </div>
      <div class="supporter-benefits" aria-label="Supporter perks">
        <div><h3>${icon('crown')} Supporter title</h3><p>Exclusive title with the Petrichor theme.</p></div>
        <div><h3>${icon('clover')} 1.3× final luck</h3><p>Multiplies after your other luck bonuses while boosts are active.</p></div>
        <div><h3>${icon('arrow-trend-up')} 1.3× XP and rewards</h3><p>Earn more XP and rewards from quests, the pass, achievements, bundles, drops, and crates.</p></div>
        <div><h3>${icon('box-open')} Welcome gift</h3><p>New Supporters receive 30 Potion Crates once.</p></div>
      </div>
    </div>`
}

export const prefs = {
  search: '',
  filter: 'All',
  sort: 'Rarity ↑',
  rarity: 'All tiers',
  list: false,
  potions: 'Inventory',
  stats: 'Overview',
  category: 'General',
  achievement: '',
  badgeSearch: '',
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
  if (r.discord) return r.label
  if (r.pass) return classification
  if (r.legacy) return 'Permanently retired'
  if (r.descended) return 'Descendent Potion only'
  if (!r.event) return r.gate ? 'Every ' + num(r.gate) + ' rolls' : 'Standard pool'
  const e = cal.all.find((e) => e.id === r.event)
  return e.name + (e.active ? ' · Active' : ' · Returns ' + date(e.start))
}
export function titleView(header) {
  return (
    '<h2 class="workspaceHeading">Title collection</h2>' +
    header +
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
    option(['Rarity ↑', 'Rarity ↓', 'Name', 'Class', 'Quantity', 'Newest'], prefs.sort) +
    '</select>' +
    btn('layout', icon(prefs.list ? 'border-all' : 'list') + '<span class="sr">Switch layout</span>') +
    '</div>' +
    listBox
  )
}
export function filtered(s, cal) {
  const q = prefs.search.toLowerCase().trim()
  const arr = (prefs.sort === 'Class' ? byClass : titleItems).filter((t) => {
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
        return playable(r, cal.active.map((e) => e.id))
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
    (s.discoveries[id]
      ? artImage(t, 'cover')
      : '<span class="lockedAura" aria-hidden="true">' + icon('lock') + '</span>') +
      '<span class="row">' +
      (s.favorites.includes(id) ? icon('star') : '') +
      (s.equipped === id
        ? icon('check') + ' Equipped'
        : n
          ? '×' + num(n)
          : s.discoveries[id]
            ? 'Discovered'
            : 'Locked') +
      '</span>' +
      '<span class="ellip aura-type" style="' + titleType(t) + '">' +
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
    'tile title-tile ' + (s.discoveries[id]?.unseen ? 'newTitle ' : '') + (n ? 'owned ' : '') + (r.pass || r.discord ? 'exclusive' : ''),
  )
}
export function titleDetails(t, s, cal) {
  const { id, r } = t,
    d = s.discoveries[id],
    n = s.owned[id] || 0,
    f = s.favorites.includes(id)
  const note = r.discord
    ? r.creator ? 'Awarded when the creator signs in with Discord.' : 'Supporters unlock this title and its theme, Petrichor. While signed in, you get 1.3× final luck, reward quantities and XP with any title equipped.'
    : r.pass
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
    (d ? artImage(t, 'poster') : '') +
    '<h3 class="aura-type" style="' + titleType(t) + '">' +
    esc(t.name) +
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
    (d && !r.discord ? ' · First found on roll ' + num(d.roll) + ' at ' + num(d.luck) + '× luck' : '') +
    '</p>' +
    '<div class="actions">' +
    (n
      ? btn('findCopy', 'View in storage', t.name, 'gold') +
        btn('favorite', icon('star') + (f ? ' Unfavorite' : ' Favorite'), id)
      : '') +
    (d ? btn('replay', icon('film') + ' Replay', id) : '') +
    '</div>'
  )
}
export function potionView() {
  return (
    head(
      'Potions',
      '<div class="actions">' +
        btn('crate', icon('box-open') + ' <span id="crateCount"></span>', '', 'crateButton') +
        btn('pause', '', '', 'pause') +
        '</div>',
    ) +
    tabs(['Inventory', 'Crafting', 'Legacy bundles'], prefs.potions, 'potions') +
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
          '<span class="' +
          gradeOf[id] +
          '"><img alt="" src="' +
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
export function bundleOffer(p, s, cal) {
  const lock = bundleLock(p, s, cal)
  if (lock) return lock
  if (pendingChoice(s)) return 'Choose this bundle'
  return s.bundleChoices[s.pass.number] ? 'Chosen this season' : 'Claim pass level ' + bundleLevel
}
export function potionCard(p, s, cal) {
  if (p.items)
    return btn(
      'pack',
      '<img src="' +
        item(p.image) +
        '" alt=""><b>' +
        p.name +
        '</b><small>' +
        p.description +
        '</small><span>' +
        bundleOffer(p, s, cal) +
        '</span>',
      p.id,
      'tile pack',
    )
  const crafting = prefs.potions === 'Crafting'
  const ready = crafting ? ingredients(s, p).every((c) => c.have >= c.n) : s.potions[p.id]
  return (
    '<article class="tile brew ' +
    p.type +
    ' ' +
    gradeOf[p.id] +
    '"><small class="grade">' +
    gradeOf[p.id] +
    '</small><img alt="" loading="lazy" src="' +
    item(p.image) +
    '"><b>' +
    p.name +
    '</b><small>' +
    effect(p) +
    '</small><div class="between"><span>×' +
    num(s.potions[p.id] || 0) +
    '</span>' +
    btn(crafting ? 'recipe' : 'potion', crafting ? 'Recipe' : 'Details', p.id) +
    (!crafting ? btn('quick', '<span>Use</span><span>Use all</span>', p.id, 'quickUse', !ready) : '') +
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
    `<div class="brewInfo ${gradeOf[id]} ${p.type}">
      <div class="brewArt"><img class="bottle" alt="" src="${item(p.image)}"><small class="grade">${gradeOf[id]}</small></div>
      <dl><div><dt>${icon(p.type === 'luck' ? 'clover' : 'bolt')} ${p.type === 'luck' ? 'Luck' : 'Roll speed'}</dt><dd>+${num(p.effectPercent)}%</dd></div>
      <div><dt>${icon('clock')} Duration</dt><dd>${p.consumeOnRoll ? (p.consumeUses || 1) + (p.consumeUses > 1 ? ' rolls' : ' roll') : shortTime(p.durationSeconds * 1000)}</dd></div>
      <div><dt>${icon('box-archive')} Owned</dt><dd>${num(n)}</dd></div></dl></div>
      <small class="brewNote">${p.eventExclusive ? p.eventExclusive + ' · ' : ''}${p.consumeOnRoll ? 'Extra bottles add more rolls.' : 'Extra bottles extend the duration.'} Different effects stack.</small>
      <div class="separator">${craft ? 'Ingredients' : 'Use potions'}</div>` +
    (craft
      ? '<small>Locked copies and the equipped copy are protected.</small>' +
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
      : '<div class="actions potionActions"><input aria-label="Quantity" type="number" id="amount" value="1" min="1" max="' +
        n +
        '">' +
        btn('drink', 'Use potion', id, 'gold', !n) +
        btn('all', 'Use all', id, '', !n) +
        '</div>')
  )
}
export function passDetails(s, level, cal) {
  const a = reward(s.pass.number, level, s.supporter, s),
    earned = level <= levelOf(s.pass.xp),
    claimed = level <= s.pass.claimed
  return (
    (a.exclusive
      ? '<img class="poster" src="art/seasoned.webp" alt="Seasoned"><h3>Seasoned · ' +
        classification +
        '</h3>'
      : '') +
    (a.bundle
      ? '<h3>Choose one legacy bundle</h3><p>Claim level ' + bundleLevel +
        ' each season to earn one choice. Unused choices carry over to future seasons.</p>' +
        (s.bundleChoices[s.pass.number]
          ? '<p>Chosen this season · ' + esc(packs.get(s.bundleChoices[s.pass.number]).name) + '</p>'
          : '') +
        btn('showBundles', pendingChoice(s) ? 'Choose a bundle' : 'View bundles') +
        '<div class="separator">Also included</div>'
      : '') +
    '<div class="separator ' +
    a.grade +
    '">' +
    a.grade +
    ' reward</div>' +
    (a.milestone ? '<p class="rewardXP">Milestone · Includes a triple potion stack</p>' : '') +
    payout(a.items) +
    (a.crates ? '<p>' + icon('box-open') + ' ' + crateLabel(a.crates, cal.halloween ? 'Halloween' : 'Potion') + '</p>' : '') +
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
    ' completed seasons</p><p class="muted">Rolls earn 1 XP, rising to 2 at 1 in 100, 5 at 1 in 1,000 and 15 at 1 in 10,000. Each further tenfold increase triples XP. New titles add 10 XP and every 1,000th roll adds 100. Quests and achievements also award XP. The first level costs 300 XP. Each level costs 290 more until level 200. Overflow costs 58,300 XP per level. Unclaimed rewards arrive automatically when the season ends.</p>' +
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
    (prefs.stats === 'Overview'
      ? '<div id="metrics" class="scroll"></div>'
      : prefs.stats === 'Achievements'
        ? '<section class="badgeBoard"><aside id="badgeDetail"></aside><div class="badgeShelf">' +
          '<label class="stockSearch">' +
          icon('magnifying-glass') +
          '<input type="search" id="badgeSearch" aria-label="Search achievements" placeholder="Search achievements" value="' +
          esc(prefs.badgeSearch) +
          '"></label>' +
          listBox +
          '</div></section>'
        : listBox)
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
let totals
function goalText(a) {
  if (a.count) return num(a.count) + (collectors.includes(a) ? ' achievements' : ' rolls')
  if (a.timeCount != null)
    return a.timeCount ? shortTime(a.timeCount * 1000) + ' played' : 'Start playing'
  if (a.inventoryCount) return a.inventoryCount + ' vault items'
  return (
    a.requiredTitle ||
    buckets[a.requiredEventBucket || a.rarityBucket] ||
    (a.minEventTitleCount
      ? a.minEventTitleCount + ' event items'
      : a.minDistinctEventBuckets + ' event collections')
  )
}
export function statList(s) {
  if (prefs.stats === 'History') return s.history
  totals = badgeTotals(s)
  const q = prefs.badgeSearch.trim().toLowerCase()
  const results = badges.filter((a) => (a.name + ' ' + goalText(a)).toLowerCase().includes(q))
  if (!results.some((a) => a.name === prefs.achievement)) {
    prefs.achievement = (
      results.find((a) => s.achievements.includes(a.name) && !s.claimedBadges.includes(a.name)) ||
      results[0]
    )?.name
  }
  return results
}
export function badgeDetail(s) {
  const a = badges.find((a) => a.name === prefs.achievement)
  if (!a) return '<p class="muted">No matching achievements.</p>'
  const done = s.achievements.includes(a.name)
  const claimed = s.claimedBadges.includes(a.name)
  const { items, luck, speed, xp } = prizes.get(a.name)
  return `<div class="badgeHero">${icon(done ? 'trophy' : 'lock')}
    <h3>${esc(a.name)}</h3><small>${esc(goalText(a))}</small></div>
    <div class="separator">Rewards</div>
    ${payout(payoutItems(items, s.supporter, s))}<p class="rewardXP">+${num(amount(xp, s.supporter))} Season XP</p>
    ${luck ? '<div class="permanent">Collector tier · automatic<b>+' + luck + '% luck' + (speed ? ' · +' + speed + '% speed' : '') + '</b><small>Only your highest tier applies.</small></div>' : ''}
    ${btn('badgeClaim', claimed ? 'Claimed' : done ? 'Claim reward' : a.unobtainable ? 'Retired' : 'Locked', a.name, 'gold', claimed || !done)}`
}
export function statCard(a, s) {
  if (a.id)
    return btn(
      'title',
      historyLine(a) +
        '<small>#' +
        num(a.roll) +
        ' · ' +
        num(a.luck) +
        '×' +
        (a.saved ? '' : ' · Discarded') +
        '</small>',
      a.id,
      'historyRow',
    )
  const done = s.achievements.includes(a.name)
  const claimed = s.claimedBadges.includes(a.name)
  const [value, goal] = badgeProgress(a, s, totals)
  const count = Math.min(goal, value)
  const detail = a.timeCount != null ? shortTime(count * 1000) : num(count)
  const selected = prefs.achievement === a.name
  return btn(
    'badgeSelect',
    `<span class="badgeText"><b>${esc(a.name)}</b><small>${esc(goalText(a))}</small></span>
    <span class="badgeState">${done ? (claimed ? 'Claimed' : 'Claim') : a.unobtainable ? 'Retired' : detail + ' / ' + (a.timeCount != null ? shortTime(goal * 1000) : num(goal))}
    ${icon(claimed ? 'check' : done ? 'gift' : 'lock')}</span>
    ${progress(done ? 100 : goal ? (count / goal) * 100 : 0)}`,
    a.name,
    'badgeRow ' + (selected ? 'selected ' : '') + (claimed ? 'taken' : done ? 'ready' : ''),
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
    (cat === 'Graphics'
      ? '<p class="muted">Keep the game updated while you switch tabs. Turn this off to reduce background activity. Background Auto Roll is controlled in Gameplay. Your browser can still suspend tabs.</p>'
      : '') +
    (cat === 'Accessibility'
      ? '<p class="muted">Warnings include the startup notice, potion use and quest rerolls. Discarding a title or replacing save data still requires confirmation.</p><p class="muted">Reduced motion follows your system preference. Photosensitive mode blocks light pulses, shakes and animated profile media.</p>'
      : '') +
    (cat === 'General'
      ? '<div class="actions">' +
        btn('menu', 'Main menu') +
        btn('creator', 'Creator') +
        btn('calendar', 'Event calendar') +
        '</div><p class="muted">Press R to roll, A to toggle Auto Roll and Esc to go back.</p>'
      : '') +
    (cat === 'Gameplay'
      ? '<p class="muted">Each roll equips its title. Music starts at 1 in 100, except on April Fools when every title has music. Skipping keeps your title and music. Only first discoveries and favorites go to storage when skipped.</p>' +
        btn('tiers', 'Skip by tier')
      : '') +
    (cat === 'Data / Save'
      ? (s.account ? '<p>Discord account · <span id="syncStatus">' + esc(s.sync) + '</span></p>' +
          btn('sync', icon('cloud-arrow-up') + ' Sync now') : '<p>Guest progress saves in this browser. Export before clearing site data.</p>') +
        '<div class="actions">' +
        btn('export', icon('download') + ' Export save') +
        btn('import', icon('upload') + ' Import save') +
        btn('backup', 'Create backup') +
        btn('restore', 'Restore backup') +
        btn('resetData', 'Reset Data', '', 'danger') +
        '</div><p class="muted">Import supports original encrypted saves. Restoring replaces current progress. Spent bundle choices stay closed.</p>' +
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
    '<p class="muted">Annual calendar · Start and end times are 17:00 UTC on the dates shown.</p>' +
    [...cal.all]
      .sort((a, b) => Number(b.active) - Number(a.active))
      .map((e) => {
        const rows = [...groups.values()].filter((r) => r.event === e.id)
        const all = rows.flatMap((r) => r.entries),
          n = all.filter((t) => s.discoveries[t.id]).length
        const expanded = e.active || e === cal.focus
        return `<section class="eventCard" style="--event:${e.color}">
          <button class="eventToggle" data-do="eventToggle" aria-expanded="${expanded}" aria-controls="event-${e.id}">
            <span class="eventIcon">${icon(e.icon)}</span>
            <span><b>${e.name}${e.active ? ' · Live' : ''}</b>
              <span>${date(e.start)} – ${date(e.end)}</span>
              <small data-event="${e.id}">${countdown(e, now)}</small>
            </span>${icon('chevron-down')}
          </button>
          <div class="eventBody" id="event-${e.id}" ${expanded ? '' : 'inert'}><div>
            <p>${e.story}</p>
            ${all.length ? '<small>' + n + ' / ' + all.length + ' discovered · ' +
              (e.active ? 'Available now' : 'Unavailable until ' + date(e.start)) +
              '</small><div class="actions">' +
              rows.map((r) => btn('eventGroup', label(r) + ' ' + r.label, r.id)).join('') + '</div>' : ''}
          </div></div>
        </section>`
      })
      .join('')
  )
}
