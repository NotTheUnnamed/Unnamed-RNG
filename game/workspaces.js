import { titles, brews, art, item } from './catalog.js'
import { roman, season, date } from './calendar.js'
import { amount, payoutItems } from './rewards.js'
import { DAY, boardXP, dailyCrates, quests, questReward } from './quests.js'
import { bundleLevel, levelOf, passId, reward } from './pass.js'
import { esc, btn, icon, num, tabs, label, available, payout, progress, crateLabel } from './views.js'
import { titleType } from './typography.js'

export const copyPrefs = { search: '', scope: 'All', locked: false, sort: 'Rarity' }
export function titleNav(current) {
  return (
    '<div class="between titleNav">' +
    tabs(['Storage', 'Collection'], current, 'titleTab') +
    btn('seen', 'Mark all seen') +
    '<small id="completion" aria-live="off"></small></div>'
  )
}
export function stockView() {
  return (
    '<h2 class="workspaceHeading">Title inventory</h2>' +
    titleNav('Storage') +
    '<div class="storageBoard"><aside id="copyDetail" class="storagePreview"></aside>' +
    '<div class="storageShelf"><div class="storageFilters">' +
    tabs(['All', 'Regular', 'Special'], copyPrefs.scope, 'copyScope') +
    '<div class="storageTools"><label class="stockSearch">' +
    icon('magnifying-glass') +
    '<input type="search" id="stockSearch" aria-label="Search stored titles" placeholder="Search titles" value="' +
    esc(copyPrefs.search) +
    '"></label><select id="stockSort" aria-label="Sort stored titles">' +
    ['Rarity', 'Recent', 'Name']
      .map((n) => '<option' + (n === copyPrefs.sort ? ' selected' : '') + '>' + n + '</option>')
      .join('') +
    '</select><button data-do="copyFilter" aria-pressed="' +
    copyPrefs.locked +
    '" title="Locked copies" aria-label="Locked copies">' +
    icon('lock') +
    '</button></div></div>' +
    '<div class="storageScroll" id="copyList" aria-label="Individual titles" tabindex="0"><p class="muted">Reading storage…</p></div>' +
    '<div class="storageFooter"><span id="copyTotal"></span><div class="actions">' +
    btn('copyBack', icon('chevron-left') + '<span class="sr">Previous copies</span>', '', '', true) +
    btn('copyNext', icon('chevron-right') + '<span class="sr">Next copies</span>', '', '', true) +
    btn('copyRefresh', icon('arrows-rotate') + '<span class="sr">Refresh copies</span>') +
    '</div></div></div></div>'
  )
}
export function copyTiles(rows, state, active) {
  if (!rows.length) return '<p class="storageEmpty muted">No copies found.</p>'
  return rows
    .map((row, i) => {
      const t = titles.get(row.id)
      const selected = active && row.id === active.id && row.serial === active.serial
      const eq = state.equipped === row.id && state.stock.equipped === row.serial
      return (
        '<button class="copyTile ' +
        t.r.bucket +
        (state.discoveries[row.id]?.unseen && state.discoveries[row.id].roll === row.roll ? ' newTitle' : '') +
        (selected ? ' is-current' : '') +
        '" data-do="copyDetail" data-id="' +
        i +
        '" aria-pressed="' +
        !!selected +
        '">' +
        '<img alt="" decoding="async" loading="lazy" src="' +
        art(t.r) +
        '">' +
        '<span class="copyBadges">' +
        (row.locked ? icon('lock') + '<span class="sr">Locked</span>' : '') +
        (eq ? icon('check') + '<span class="sr">Equipped</span>' : '') +
        '</span><b class="aura-type" style="' + titleType(t) + '">' +
        esc(t.name) +
        '</b><small>' +
        (t.r.discord ? 'Discord' : row.roll === null ? esc(t.r.name) : '#' + num(row.roll)) +
        '</small></button>'
      )
    })
    .join('')
}
// Format the actual instant in the device's zone, including DST on that date.
export function acquisitionTime(time) {
  if (time == null) return 'Date unavailable'
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', timeZoneName: 'short',
  }).format(time)
}
export function copyDetail(copy, s, cal) {
  if (!copy) return '<p class="muted">Select a title.</p>'
  const t = titles.get(copy.id),
    on = s.equipped === copy.id && s.stock.equipped === copy.serial
  const details = t.r.discord
    ? '<img class="rewardPoster" alt="' + esc(t.name) + '" src="' + art(t.r) +
      '"><div class="copyFacts"><b>' + esc(t.r.label) + '</b><dl><div><dt>Source</dt><dd>Discord sign-in'
    : '<div class="copyPoster"><img alt="" src="' +
      art(t.r) +
      '"><h3 class="aura-type" style="' + titleType(t) + '">' +
      esc(t.name) +
      '</h3></div>' +
      '<div class="copyFacts"><div>' +
      label(t.r) +
      ' · ' +
      esc(t.r.label) +
      '</div><small>' +
      available(t, cal) +
      '</small><dl><div><dt>Roll</dt><dd>' +
      (copy.roll === null ? 'Unavailable' : num(copy.roll)) +
      '</dd></div><div><dt>Luck</dt><dd>' +
      (copy.luck === null
        ? 'Unavailable'
        : copy.luck.toLocaleString('en-US', { maximumFractionDigits: 4 }) + '×')
  return (
    details +
    '</dd></div><div><dt>Obtained</dt><dd>' +
    acquisitionTime(copy.time) +
    '</dd></div></dl></div><div class="copyActions">' +
    btn('copyEquip', icon(on ? 'check' : 'wand-sparkles') + (on ? ' Unequip' : ' Equip'), on ? 'unequip' : 'equip', 'gold') +
    btn('copyLock', icon(copy.locked ? 'lock-open' : 'lock') + (copy.locked ? ' Unlock' : ' Lock')) +
    btn('replay', icon('film') + ' Replay', copy.id) +
    (copy.id === passId || t.r.discord || copy.locked || on
      ? ''
      : btn('copyDiscard', icon('trash') + ' Discard', '', 'danger')) +
    '</div>'
  )
}

export function passView(s) {
  const period = season(s.pass.number)
  return (
    '<section class="seasonBoard"><div class="seasonHeader">' +
    '<div><p class="kicker">Unnamed’s Pass</p><h2>Season ' +
    roman(s.pass.number) +
    '</h2><div class="seasonDates">' +
    date(period.start) +
    ' – ' +
    date(period.end) +
    ' UTC</div></div>' +
    '<div class="seasonActions"><time data-until="' +
    period.end +
    '"></time>' +
    btn('tab', icon('clipboard-list') + ' Daily quests', 'quests') +
    btn('claimAll', icon('gift') + ' Claim all', '', 'gold') +
    '</div><div class="seasonExperience"><div class="between"><strong id="level"></strong><small id="xpText"></small></div>' +
    progress(0, 'xp') +
    '</div></div>' +
    '<div class="seasonBody"><button data-do="title" data-id="' +
    esc(passId) +
    '" class="seasonFeature">' +
    '<img src="art/seasoned.webp" alt=""><span>Level 200</span><strong>Seasoned</strong></button>' +
    '<div class="rewardTrack"><div class="trackTools between"><div class="actions">' +
    btn('jump', 'My level', 'current') +
    btn('jump', 'Level 200', 200) +
    btn('jump', icon('gift') + ' ' + bundleLevel, bundleLevel) +
    btn('archive', icon('clock-rotate-left') + '<span class="sr">Season archive</span>') +
    '</div>' +
    '<div class="actions">' +
    btn('railStep', icon('chevron-left') + '<span class="sr">Earlier rewards</span>', 'back') +
    btn('railStep', icon('chevron-right') + '<span class="sr">Later rewards</span>', 'next') +
    '</div></div><div class="rail-scroll" tabindex="0" aria-label="Season reward track"><div class="rail-track"></div>' +
    '</div></div></div></section>'
  )
}
export function railCard(s, level, cal) {
  const p = s.pass,
    award = reward(p.number, level, s.supporter, s),
    [id, n] = Object.entries(award.items)[0],
    brew = brews.get(id)
  const state = level <= p.claimed ? 'Claimed' : level <= levelOf(p.xp) ? 'Available' : 'Locked'
  return (
    '<span class="rail-level">Level ' +
    num(level) +
    '</span>' +
    btn(
      'preview',
      '<span class="rail-icon"><img loading="lazy" src="' +
        (award.exclusive ? 'art/seasoned.webp' : item(brew.image)) +
        '" alt=""><strong>' +
        (award.exclusive ? '' : '×' + n) +
        '</strong>' +
        (award.crates ? '<span class="rail-crates" aria-label="' + crateLabel(award.crates, cal.halloween ? 'Halloween' : 'Potion') + '">' +
          icon(cal.halloween ? 'ghost' : 'box-open') + ' ×' + award.crates + '</span>' : '') +
        '</span><b>' +
        (award.exclusive ? 'Seasoned' : award.bundle ? '+ 1 bundle choice' : brew.name) +
        '</b><span class="grade">' +
        (award.milestone ? 'Milestone · 3×' : award.grade) +
        '</span><small>' +
        icon(state === 'Locked' ? 'lock' : state === 'Claimed' ? 'check' : 'gift') +
        ' ' +
        state +
        '</small>',
      level,
      'rail-button ' +
        award.grade +
        ' ' +
        state +
        (award.exclusive ? ' rail-exclusive' : '') +
        (award.milestone ? ' milestone' : ''),
    )
  )
}

export function questsView() {
  return '<h2 class="workspaceHeading">Daily quests</h2><section class="questBoard" id="questBoard"></section>'
}
export function questBoard(s, selected, cal) {
  const q = s.daily,
    day = new Date(q.day * DAY),
    end = (q.day + 1) * DAY,
    slot = q.slots[selected],
    entry = quests.get(slot.id)
  const crates = q.complete ? q.crateCount ?? 1 : amount(dailyCrates, s.supporter)
  const halloween = q.halloweenCrate ?? cal.halloween
  const boost = 1.1 ** Math.floor((q.streak + (q.complete ? 0 : 1)) / 7)
  const claimed = q.slots.filter((slot) => slot.claimed).length
  return (
    '<div class="questHeader between"><div><strong>' +
    day.toISOString().slice(0, 10) +
    '</strong><small>Resets in <span data-until="' +
    end +
    '"></span></small></div>' +
    '<div class="questStreak"><b>' +
    icon('fire-flame-curved') +
    ' ' +
    num(q.streak) +
    ' day streak</b>' +
    '<small>Best ' +
    num(q.best) +
    (boost > 1 ? ' · ' + boost.toPrecision(3) + '× rewards' : '') +
    '</small></div></div>' +
    '<div class="questList">' +
    q.slots
      .map((current, i) => {
        const def = quests.get(current.id)
        const position = Math.min(def.goal, current.progress)
        const currentCount = Math.floor(position / def.unit)
        return (
          '<button data-do="questSelect" data-id="' +
          i +
          '" aria-pressed="' +
          (i === selected) +
          '" class="questRow' +
          (current.claimed ? ' taken' : current.reward ? ' ready' : '') +
          (i === selected ? ' selected' : '') +
          '">' +
          '<span><b>' +
          esc(def.label) +
          '</b><small>' +
          num(currentCount) +
          ' / ' +
          num(def.goal / def.unit) +
          '</small></span><i class="fa-solid fa-' +
          (current.claimed ? 'check' : current.reward ? 'gift' : 'circle') +
          '" aria-hidden="true"></i>' +
          progress((100 * position) / def.goal) +
          '</button>'
        )
      })
      .join('') +
    '<div class="questListFoot between"><small>' +
    claimed +
    ' / 4 claimed</small>' +
    btn(
      'questAll',
      icon('gift') + ' Claim all',
      '',
      '',
      !q.slots.some((slot) => slot.reward && !slot.claimed),
    ) +
    '</div></div><aside class="questDetail"><h3>' +
    esc(entry.label) +
    '</h3><p class="kicker">Reward</p>' +
    payout(payoutItems(questReward(q, slot), s.supporter, s)) +
    '<div class="rewardXP">+' + num(amount(entry.xp, s.supporter)) + ' Season XP</div>' +
    '<div class="questControls">' +
    btn(
      'questClaim',
      slot.claimed ? icon('check') + ' Claimed' : 'Claim reward',
      selected,
      'gold',
      !slot.reward || slot.claimed,
    ) +
    btn(
      'questReroll',
      icon('arrows-rotate') + ' Reroll · ' + q.rerolls + ' left',
      selected,
      '',
      !q.rerolls || !!slot.reward,
    ) +
    '</div><small class="muted">Every 7 days adds 10% to the reward multiplier.</small>' +
    '</aside><div class="questBonus between"><div>' +
    icon(halloween ? 'ghost' : 'box-open') +
    '<span><b>Daily bonus · ' + crateLabel(crates, halloween ? 'Halloween' : 'Potion') + ' · +' + num(amount(boardXP, s.supporter)) + ' XP</b><small>' +
    (q.complete
      ? 'Added to your inventory'
      : q.slots.filter((slot) => slot.reward).length + ' of 4 quests complete') +
    '</small></span></div>' +
    btn('crate', 'Crates · ' + num(s.crates + s.halloweenCrates + s.devCrates), '', 'crateButton') +
    '</div>'
  )
}
