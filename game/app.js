import * as v from './views.js'
import { $, btn, icon, num, prefs, esc } from './views.js'
import { titles, groups, brews, packs, art, animatedArt, item, buckets, posterCenter, supporterId } from './catalog.js'
import { calendar, versionText, remaining, countdown, roman, nextLaunch } from './calendar.js'
import { triggersScene } from './engine.js'
import { legacyKeys } from './save.js'
import { archiveProgressKey } from './archive.js'
import { xpFor, levelOf, passId, bundleLevel, pendingChoice, bundleLock } from './pass.js'
import { WindowList, RewardRail } from './virtual.js'
import * as boards from './workspaces.js'
import { Sky, Cinema, Mixer } from './cinema.js'
import { profile, updateCreator, portrait, freezeDecoration } from './profile.js'
import { song } from './music.js'
import { integer } from './rng.js'
import { defaults } from './preferences.js'
import { paintWhenIdle, syncControl, setupControls } from './controls.js'
import { showBuffs } from './buffs.js'
import { crateInfo, spinCrate, enableChimes } from './crates.js'
import { preload } from './preload.js'
import { titleType } from './typography.js'
import { crateTypes, prizes, payoutItems } from './rewards.js'
import { accountInUse, acceptDiscordReturn, discordSession, discordLogin, discordLogout, rememberSession, discordEndpoint } from './discord.js'
import { latestPublishedAt } from './deployment.js'
import { fetchJoinInRewards } from './role-rewards.js'

const sky = new Sky($('#dust')),
  audio = new Mixer(),
  cinema = new Cinema($('#movie'), audio)
audio.configure(defaults)
const page = $('#page'),
  dialog = $('#modal'),
  loader = $('#loading'),
  restoreUI = $('#restoreUI')
let s,
  worker,
  playing = false,
  tab = 'menu',
  view,
  rows,
  offset = 0,
  cal = calendar(Date.now()),
  m
let uiTimer,
  toastTimer,
  wallKey = '',
  lastSettings = '',
  lastVolume = 40,
  release,
  dialogKey = '',
  lastClock = 0,
  tipIndex = 0,
  stageMode = 'equipment'
let discordAccount, guestRolls, syncStatus, exitSave
let monthlyBusy = false
let recentSupporterRewards = [], activityCheckedAt = -Infinity
let afterRevealNotice
let restorePointer
const shownRoleRewards = new Set()
const discordReturnError = acceptDiscordReturn()
const clientId = crypto.randomUUID()
let titleTab = 'Storage',
  questSelection = 0,
  copyRows = [],
  copySelected = null,
  copyCursor,
  copyTimer,
  stockRequest = 0
const positions = {}
const showingStock = () => tab === 'titles' && titleTab === 'Storage'
const now = () => Math.max(lastClock, Date.now() + offset)
const tips = [
  'Favorite titles to protect them from crafting.',
  'Claim pass level 500 to choose a legacy bundle in Potions.',
  'Reach level 200 to unlock Seasoned permanently.',
]
const set = (sel, text) => {
  const el = $(sel)
  if (el && el.textContent !== String(text)) el.textContent = text
}
const html = (sel, text) => {
  const el = $(sel)
  if (el && el.source !== text) {
    el.innerHTML = el.source = text
  }
}
const send = (type, id, value) => worker?.postMessage({ type, id, value })
cinema.onPlayback = (active) => {
  send('scene', null, active)
  if (!active && worker && loader.hidden) {
    apply()
    render()
    refreshList()
    if (showingStock()) requestCopies(copyCursor?.anchor, copyCursor?.back)
    if (afterRevealNotice && !document.hidden) toast(afterRevealNotice)
    afterRevealNotice = null
    announce()
  }
}
function toast(text) {
  clearTimeout(toastTimer)
  set('#toast', text)
  toastTimer = setTimeout(() => set('#toast', ''), 3600)
}
function open(key, title, body) {
  dialogKey = key
  cinema.blocked = true
  dialog.innerHTML =
    '<div class="between"><h2 id="dialogTitle">' +
    esc(title) +
    '</h2><button aria-label="Close" data-do="close">' +
    icon('xmark') +
    '</button></div><div>' +
    body +
    '</div>'
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
  dialog.querySelector('button').focus()
}
function confirmAction(title, body, callback, { label = 'Confirm', danger = false, optional = false } = {}) {
  if (optional && !s.settings.warnings) {
    dialog.close()
    callback()
    return
  }
  open(
    'confirm',
    title,
    '<p>' +
      body +
      '</p><div class="actions">' +
      btn('close', 'Cancel') +
      '<button id="confirm" class="' + (danger ? 'danger' : 'gold') + '">' + esc(label) + '</button></div>',
  )
  $('#confirm').onclick = () => {
    dialog.close()
    callback()
  }
}
dialog.addEventListener(
  'load',
  (e) => {
    if (e.target.matches('img[data-freeze]')) freezeDecoration(e.target)
  },
  true,
)
$('#by img').onerror = (e) => {
  if (e.target.src.startsWith('https://')) e.target.src = item('unnamed_pfp')
}
for (const popup of [dialog, $('#terminalHelp')]) {
  popup.addEventListener('click', (e) => {
    if (e.target !== popup) return
    const { left, right, top, bottom } = popup.getBoundingClientRect()
    if (e.clientX < left || e.clientX >= right || e.clientY < top || e.clientY >= bottom) popup.close()
  })
}
dialog.onclose = () => {
  if (dialog.open) return
  dialogKey = ''
  cinema.blocked = false
  cinema.next()
  announce()
}
$('#terminalHelp').addEventListener('close', announce)
dialog.addEventListener(
  'error',
  (e) => {
    if (e.target.matches('.deco')) e.target.remove()
    else if (e.target.matches('.avatar img') && e.target.src.startsWith('https://'))
      e.target.src = item('unnamed_pfp')
  },
  true,
)
function announce() {
  if (!worker || !s || !loader.hidden || document.hidden || dialog.open || cinema.current || $('#terminalHelp').open)
    return
  if (s.announcement) {
    const text = s.announcement
    s.announcement = ''
    send('dismiss')
    open(
      'announce',
      text.startsWith('Season') ? 'A new season' : 'Save information',
      '<p>' + esc(text) + '</p>' + btn('close', 'Continue', '', 'gold'),
    )
    return
  }
  const rewards = s.roleRewards
  if (revealing() || !rewards || rewards.accountId !== discordAccount?.id) return
  const pending = Object.entries(rewards.receipts).filter(([id, receipt]) => receipt && !shownRoleRewards.has(id))
  if (!pending.length) return
  const roles = new Map()
  for (const [, { role, items }] of pending) {
    if (!roles.has(role)) roles.set(role, [])
    roles.get(role).push(...items)
  }
  const summary = [...roles].map(([role, items]) =>
    '<section><h3>' + esc(role) + '</h3><ul>' + items.map(([quantity, name]) =>
      '<li>' + (quantity === 1 ? '' : num(quantity) + ' × ') + esc(name) + '</li>',
    ).join('') + '</ul></section>',
  ).join('')
  open('roleRewards', 'New role rewards', summary + btn('close', 'Continue', '', 'gold'))
  const ids = pending.map(([id]) => id)
  for (const id of ids) shownRoleRewards.add(id)
  send('seenRoleRewards', null, ids)
}
function updateRestoreUI() {
  let opacity = 0
  if (restorePointer && document.body.classList.contains('focus')) {
    const { left, right, top, bottom } = restoreUI.getBoundingClientRect()
    const { x, y } = restorePointer
    const distance = Math.hypot(Math.max(left - x, x - right, 0), Math.max(top - y, y - bottom, 0))
    opacity = Math.max(0, 1 - distance / 333)
  }
  restoreUI.style.setProperty('--restore-opacity', opacity)
}
function clearRestorePointer() {
  restorePointer = undefined
  updateRestoreUI()
}
function toggleInterface() {
  document.body.classList.toggle('focus')
  updateRestoreUI()
}
window.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return
  restorePointer = { x: e.clientX, y: e.clientY }
  if (document.body.classList.contains('focus')) updateRestoreUI()
}, { passive: true })
document.documentElement.addEventListener('pointerleave', clearRestorePointer)
window.addEventListener('blur', clearRestorePointer)
function progress(p, text) {
  $('#loaded').style.width = p + '%'
  $('.boot-meter').setAttribute('aria-valuenow', Math.round(p))
  set('#status', text)
}
function fail(message) {
  worker?.terminate()
  worker = null
  clearTimeout(uiTimer)
  release?.()
  cinema.clear()
  audio.pause()
  if (dialog.open) dialog.close()
  for (const el of document.querySelectorAll('main section,nav')) el.hidden = true
  loader.hidden = false
  document.body.classList.add('boot', 'boot-error')
  $('#warning').hidden = true
  $('#loadSequence').hidden = false
  $('#stream').hidden = true
  $('#retry').hidden = false
  $('#retry').onclick = () => location.reload()
  if (discordSession()) {
    const guest = document.createElement('button')
    guest.textContent = 'Sign out and play as guest'
    guest.onclick = () => {
      discordLogout()
      location.reload()
    }
    $('#retry').after(guest)
  }
  progress(0, message)
}
async function serverTime() {
  try {
    const before = Date.now()
    const res = await fetch('art/star.svg?time', {
      method: 'GET',
      cache: 'no-store',
      signal: AbortSignal.timeout(3500),
    })
    await res.arrayBuffer()
    const stamp = Date.parse(res.headers.get('Date')) + 1000 * (Number(res.headers.get('Age')) || 0)
    const after = Date.now()
    // A suspended tab can resume long after the server sent this response.
    if (res.ok && Number.isFinite(stamp) && after >= before && after - before < 3500) {
      const diff = Math.round(stamp + 500 - (before + after) / 2)
      offset = Math.abs(diff) < 2000 ? 0 : diff
      if (worker) worker.postMessage({ type: 'time', offset })
    }
  } catch {}
}
let nextSync = 0
function sync() {
  if (performance.now() > nextSync) {
    nextSync = performance.now() + 900000
    serverTime()
    updateCreator().then(() => {
      if ($('#by img').getAttribute('src') !== portrait()) $('#by img').src = portrait()
    })
  }
}
// A fast streak keeps its backdrop. Only the two most recent textures are
// retained, and a slow network response cannot overwrite a newer scene.
let backIndex = 0,
  backRequest
function backdrop(key, printed = false) {
  if (key === wallKey) return
  wallKey = key
  const picture = (backRequest = new Image())
  picture.onload = () => {
    if (backRequest !== picture) return
    const pair = [$('#wall'), $('#echo')]
    backIndex = 1 - backIndex
    pair[backIndex].classList.toggle('printed', printed)
    pair[backIndex].style.backgroundImage = 'url("' + picture.src + '")'
    // CSS position percentages align the same point on the image and viewport.
    // Move that point to the viewport center, including when cover crops the sides.
    const center = posterCenter(key) * 100
    pair[backIndex].style.backgroundPositionX = 'calc(' + center + '% + ' + (50 - center) + 'vw)'
    pair[backIndex].classList.add('lit')
    pair[1 - backIndex].classList.remove('lit')
  }
  picture.src = key
}
let panelArt, artTab
function paintBackdrop(visible, o) {
  if (artTab !== tab || !s.discoveries[panelArt]) {
    artTab = tab
    const unlocked = Object.keys(s.discoveries)
    panelArt = unlocked.length ? unlocked[integer(unlocked.length)] : null
  }
  const animateArt = !o.safe && !o.reduced && o.quality && !matchMedia('(prefers-reduced-motion: reduce)').matches
  backdrop(
    tab === 'roll' && visible
      ? animateArt ? animatedArt(visible) : art(visible)
      : tab !== 'menu' && tab !== 'roll' && panelArt
        ? art(titles.get(panelArt).r)
        : 'art/menu-nebula.webp',
    tab === 'roll' && !!visible?.discord,
  )
  document.body.classList.toggle('equipped', !!visible && tab === 'roll')
}
function startReveal() {
  if (!cinema.queue.size || document.hidden || dialog.open) return
  cinema.blocked = false
  cinema.next()
}
const revealing = () => !!cinema.current || !!cinema.queue.size
function apply(results = []) {
  if (!s) return
  const o = s.settings
  const key = JSON.stringify(o) + cal.key
  const eq = titles.get(s.equipped)?.r
  const event = o.decorations ? cal.active[0] : null
  if (lastSettings !== key) {
    sky.apply(o, cal)
    audio.configure(o)
    cinema.o = o
    cinema.fools = cal.key.includes('fools')
    if (!o.cinema) cinema.clear(true)
    document.title =
      "Unnamed's RNG — " + (event?.id === 'fools' ? 'April Fools · 0.0' : 'The Final Update')
    html('#active', cal.active.map((e) => '<span>' + icon(e.icon) + ' ' + e.name + '</span>').join(''))
    html('[data-do=sound]', icon(o.volume ? 'volume-high' : 'volume-xmark'))
    const mute = $('[data-do=sound]')
    mute.title = o.volume ? 'Mute sound' : 'Enable sound'
    mute.setAttribute('aria-label', mute.title)
    lastSettings = key
  }
  // Queue the reveal before changing any visible equipment or starting music.
  if (loader.hidden && o.cinema && results.length) {
    cinema.blocked = true
    for (const h of results) {
      const t = titles.get(h.id)
      if (!triggersScene(t.r, h.first, o)) continue
      cinema.enqueue(t, !t.r.pass)
    }
    if (cinema.queue.size) paintWhenIdle(startReveal)
    else cinema.blocked = dialog.open
  }
  if (!revealing()) paintBackdrop(eq, o)
  // The loading song stays in control while the saved equipment arrives.
  if (!loader.hidden) return
  const menuMusic = {
    winter: 'main',
    valentines: 'main',
    easter: 'mainEvent2',
    fools: 'mainEvent2',
    summer: 'mainEvent3',
    christmas: 'legacy-commonChristmas',
    halloween: 'mainEvent3',
  }[event?.id]
  const music = song(eq, cinema.fools)
  const inMenu = !playing && !eq
  if (
    audio.trackVolume !== o.music ||
    audio.menuVolume !== o.menu ||
    audio.inMenu !== inMenu ||
    audio.menuMusic !== menuMusic ||
    audio.equipped !== music ||
    audio.muted !== !o.volume
  ) {
    audio.trackVolume = o.music
    audio.menuVolume = o.menu
    audio.inMenu = inMenu
    audio.menuMusic = menuMusic
    audio.equipped = music
    audio.muted = !o.volume
    audio.ambient()
  }
}
function clocks() {
  clearTimeout(uiTimer)
  const t = now()
  if (tab === 'supporter') {
    updateSupporterPage(t)
    if (!document.hidden) refreshSupporterActivity()
  }
  if (t >= cal.next || (t < cal.focus.start && cal.focus.active)) {
    cal = calendar(t)
    apply()
    if (dialogKey === 'calendar') openCalendar()
    if (['titles', 'potions', 'pass'].includes(tab)) refreshList()
  }
  for (const node of document.querySelectorAll('[data-version]')) {
    const text = versionText(t, cal)
    if (node.textContent !== text) node.textContent = text
  }
  for (const node of document.querySelectorAll('[data-until]')) {
    const text = remaining(t, Number(node.dataset.until))
    if (node.textContent !== text) node.textContent = text
  }
  for (const node of document.querySelectorAll('[data-event]')) {
    const text = countdown(
      cal.all.find((e) => e.id === node.dataset.event),
      t,
    )
    if (node.textContent !== text) node.textContent = text
  }
  const launch = nextLaunch(t, cal)
  const toLaunch = launch.at - t
  const imminent = toLaunch < 3600000
  const timer = $('#launchCountdown')
  timer.hidden = !loader.hidden || !imminent
  if (!timer.hidden) {
    const seconds = Math.ceil(toLaunch / 1000)
    timer.dataset.urgency = toLaunch < 60000 ? 'minute' : toLaunch < 600000 ? 'ten' : 'hour'
    set('#launchCountdownTitle', launch.title)
    set('#launchCountdownTime', Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'))
  }
  if (!document.hidden) {
    sync()
    const interval =
      imminent || cal.focus.at - t < 86400000 ||
      dialog.open ||
      tab === 'pass' ||
      tab === 'supporter' ||
      (s && Object.keys(s.effects).length)
        ? 1000
        : 60000
    const launchCheck = imminent ? toLaunch + 2 : toLaunch - 3600000 + 2
    uiTimer = setTimeout(clocks, Math.min(cal.next - t + 2, launchCheck, interval - (t % interval) + 2))
  }
}
function openCalendar() {
  open('calendar', 'Annual events', v.eventView(cal, s || { discoveries: {} }, now()))
}
function go(next) {
  if (next === 'supporter' && !s.supporter) return
  view?.destroy()
  if (view && $('.scroll')) positions[tab] = $('.scroll').scrollTop
  clearTimeout(copyTimer)
  stockRequest++
  if (next !== 'titles' || !showingStock()) {
    copyRows = []
    copySelected = null
    copyCursor = null
  }
  view = null
  tab = next
  set('#toast', '')
  document.body.classList.remove('focus')
  document.body.dataset.page = tab
  $('header [data-do=focus]').hidden = tab !== 'roll'
  $('#menu').hidden = tab !== 'menu'
  $('#arena').hidden = tab !== 'roll'
  $('#nav').hidden = tab === 'menu'
  document.body.classList.toggle('inside', tab !== 'menu')
  page.hidden = ['menu', 'roll'].includes(tab)
  for (const el of document.querySelectorAll('#nav button'))
    el.setAttribute('aria-pressed', el.dataset.id === tab)
  cinema.blocked = dialog.open
  cinema.next()
  page.replaceChildren()
  if (!page.hidden) {
    page.innerHTML = {
      titles: () => (showingStock() ? boards.stockView() : v.titleView(boards.titleNav('Collection'))),
      potions: v.potionView,
      pass: boards.passView,
      quests: boards.questsView,
      stats: v.statView,
      settings: v.settingsView,
      supporter: v.supporterView,
    }[tab](s)
    if ($('#badgeSearch'))
      $('#badgeSearch').oninput = (e) => {
        prefs.badgeSearch = e.target.value
        refreshList(true)
      }
    if ($('.spacer')) {
      view = new WindowList($('.scroll'), (i) =>
        ({
          titles: () => v.titleCard(rows[i], s, cal),
          potions: () => v.potionCard(rows[i], s, cal),
          stats: () => v.statCard(rows[i], s),
        })[tab](),
      )
      refreshList(true)
      if (tab !== 'pass') $('.scroll').scrollTop = positions[tab] || 0
    }
    if (tab === 'pass') {
      view = new RewardRail($('.rail-scroll'), (level) => boards.railCard(s, level, cal))
      refreshList(true)
    }
    if (showingStock()) {
      requestCopies(copyCursor?.anchor, copyCursor?.back)
      $('#stockSearch').oninput = (e) => {
        boards.copyPrefs.search = e.target.value
        clearTimeout(copyTimer)
        copyTimer = setTimeout(() => requestCopies(), 160)
      }
      $('#stockSort').onchange = (e) => {
        boards.copyPrefs.sort = e.target.value
        $('#copyList').scrollTop = 0
        requestCopies()
      }
    } else if (tab === 'titles')
      for (const k of ['search', 'sort', 'filter', 'rarity'])
        $('#' + k).oninput = (e) => {
          prefs[k] = e.target.value
          refreshList(true)
        }
  }
  setupControls(page)
  apply()
  render()
  clocks()
}
function refreshList(reset = false) {
  if (!view) return
  let w, h
  if (tab === 'titles') {
    rows = v.filtered(s, cal)
    w = prefs.list ? 999 : innerWidth <= 700 ? 11 : 14
    h = prefs.list ? 8 : 10.5
  } else if (tab === 'potions') {
    rows = v.potionList()
    const pack = prefs.potions === 'Legacy bundles'
    w = pack ? 18 : innerWidth <= 700 ? 11 : 14
    h = pack ? 20 : 16.5
  } else if (tab === 'stats') {
    rows = v.statList(s)
    w = 999
    h = prefs.stats === 'History' ? 6.5 : 5.85
    if (prefs.stats === 'Achievements') html('#badgeDetail', v.badgeDetail(s))
  } else {
    const level = levelOf(s.pass.xp)
    view.set(Math.max(bundleLevel, level + 25), reset ? Math.max(0, level - 1) : undefined)
    return
  }
  view.set(rows.length, w, h, reset ? 0 : undefined)
}
function requestCopies(anchor = null, back = false) {
  copyCursor = { anchor, back }
  send('stockQuery', ++stockRequest, { ...boards.copyPrefs, anchor, back })
}
function drawCopies() {
  if (!showingStock()) return
  const focused = document.activeElement?.matches('.copyTile') && document.activeElement.dataset.id
  html('#copyList', boards.copyTiles(copyRows, s, copySelected))
  if (focused) $('#copyList [data-id="' + focused + '"]')?.focus({ preventScroll: true })
  html('#copyDetail', boards.copyDetail(copySelected, s, cal))
  if (dialogKey === 'copy' && copySelected)
    html('#modal > div:last-child', boards.copyDetail(copySelected, s, cal))
}
function receiveCopies(data) {
  if (!showingStock() || stockRequest !== data.query) return
  const last = copySelected
  const result = data.inventory
  copyRows = result.rows
  copySelected =
    copyRows.find((row) => row.id === last?.id && row.serial === last?.serial) || copyRows[0]
  if (
    dialogKey === 'copy' &&
    (!last || !copySelected || copySelected.id !== last.id || copySelected.serial !== last.serial)
  )
    dialog.close()
  drawCopies()
  set('#copyTotal', num(result.total) + (result.total === 1 ? ' copy' : ' copies'))
  $('[data-do=copyBack]').disabled = !result.before
  $('[data-do=copyNext]').disabled = !result.after
}
function paintGame(drops) {
  render()
  html(
    '#drops',
    drops.map((x, i) => x.id
      ? '<button data-do="pickup" data-id="' + i + '" data-at="' + x.at +
        '"><img alt="" src="' + item(brews.get(x.id).image) + '">Collect ' +
        brews.get(x.id).name + '</button>'
      : '').join(''),
  )
  if (!document.hidden) {
    announce()
    clocks()
  }
}
function paintList() {
  view?.draw()
}
function selectCopy(i) {
  copySelected = copyRows[i]
  if (!copySelected) return
  if (s.discoveries[copySelected.id]?.unseen) send('seen', copySelected.id)
  drawCopies()
  if (matchMedia('(max-width: 700px)').matches)
    open('copy', 'Stored title', boards.copyDetail(copySelected, s, cal))
}
function renderQuests() {
  if (tab !== 'quests') return
  const board = $('#questBoard')
  const button = board.contains(document.activeElement) ? document.activeElement : null
  const focus = button?.dataset.do
  const id = button?.dataset.id
  html('#questBoard', boards.questBoard(s, questSelection, cal))
  if (focus && !button.isConnected)
    [...board.querySelectorAll('button')]
      .find((b) => b.dataset.do === focus && b.dataset.id === id)
      ?.focus({ preventScroll: true })
}
function updateSupporterPage(time = now()) {
  html('#supporter-claim', v.supporterClaim(s, time, monthlyBusy))
  html('#supporter-activity', v.supporterActivity(s, discordAccount?.id, time, recentSupporterRewards))
}
async function refreshSupporterActivity() {
  const stamp = performance.now()
  if (stamp - activityCheckedAt < 60_000) return
  activityCheckedAt = stamp
  try {
    const { rewards } = await fetchJoinInRewards()
    recentSupporterRewards = rewards
    if (tab === 'supporter') updateSupporterPage()
  } catch {
    // Retain the last list so its visible expiration times can still advance.
  }
}
function render() {
  if (revealing()) return
  const level = levelOf(s.pass.xp),
    n = s.pass.number,
    bar = xpFor(level),
    cost = xpFor(level + 1) - bar
  const xp = s.pass.xp - bar,
    pct = (xp / cost) * 100
  const pending = s.achievements.some((name) => prizes.has(name) && !s.claimedBadges.includes(name))
  const unseen = Object.values(s.discoveries).some((d) => d.unseen)
  for (const [id, show] of Object.entries({
    stats: pending, Achievements: pending, pass: level > s.pass.claimed,
    quests: s.daily.slots.some((slot) => slot.reward && !slot.claimed), titles: unseen,
  })) {
    const button = $(id === 'Achievements' ? '[data-do=stats][data-id=Achievements]' : '#nav [data-id=' + id + ']')
    if (!button) continue
    button.classList.toggle('hasNotice', show)
    if (show) button.setAttribute('aria-description', id === 'titles' ? 'New titles' : 'Unclaimed rewards')
    else button.removeAttribute('aria-description')
  }
  const mark = $('[data-do=seen]')
  if (mark) mark.hidden = !unseen
  showBuffs(s, tab !== 'menu', m.supporter, cal.active)
  if (tab === 'supporter') updateSupporterPage()
  if (tab === 'menu') {
    set('#playLabel', s.rolls ? 'Continue' : 'Play')
    set('#seasonLabel', 'Season ' + roman(n))
  }
  if (tab === 'roll') {
    html(
      '#hud',
      '<div class="kicker">Total rolls</div><b>' +
        num(s.rolls) +
        '</b><small>' +
        icon('clover') +
        ' ' +
        num(m.multiplier) +
        '× luck · ' +
        m.delay +
        ' ms</small>',
    )
    html(
      '#auto',
      icon(!s.unlocked ? 'lock' : s.auto ? 'toggle-on' : 'toggle-off') +
        ' Auto Roll' +
        (s.unlocked ? (s.auto ? ' · On' : ' · Off') : ''),
    )
    $('#auto').setAttribute('aria-pressed', s.auto)
    $('#roll').disabled = s.auto
    html(
      '#passMini',
      '<span class="kicker">Season ' +
        roman(n) +
        '</span><small>Lv. ' +
        num(level) +
        '</small>' +
        v.progress(pct) +
        (level > s.pass.claimed ? '<small>' + num(level - s.pass.claimed) + ' to claim</small>' : ''),
    )
    const h = s.history[0]
    const shown = stageMode === 'equipment' ? null : h
    const t = titles.get(shown?.id ?? s.equipped)
    const stageKey = shown ? String(shown.roll) : 'equipped:' + (s.equipped ?? '')
    if (t && $('#stage').dataset.roll !== stageKey) {
      $('#stage').dataset.roll = stageKey
      html(
        '#stage',
        t.r.discord
          ? '<img class="exclusivePoster" src="' + art(t.r) + '" alt="' + esc(t.r.label) + '">'
          : '<div class="disc"></div><div class="result' +
          (document.hidden ? '' : ' show') +
          (shown?.saved === false ? ' discarded' : '') +
          '" data-tier="' +
          t.r.bucket +
          '" aria-live="' +
          (s.auto ? 'off' : 'polite') +
          '"><div class="kicker">' +
          (!shown ? 'Equipped' : shown.first ? 'New discovery' : shown.saved ? 'Roll #' + num(shown.roll) : 'Duplicate discarded') +
          (shown?.xp ? ' · +' + num(shown.xp) + ' XP' : '') +
        '</div><h2 class="aura-type" style="' + titleType(t) + '">' +
          v.label(t.r, t.name === t.r.type ? t.r.name : t.name) +
          '</h2><div class="odds">' +
          esc(t.r.name) +
          ' <span>' +
          t.r.label +
          '</span></div></div>',
      )
      if (
        !document.hidden && !s.settings.reduced &&
        s.settings.quality &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        const el = $('#roll')
        el.getAnimations().forEach((a) => a.cancel())
        el.animate([{ '--wait': '1' }, { '--wait': '0' }], m.delay)
      }
    } else if (!t) {
      $('#stage').dataset.roll = ''
      html(
        '#stage',
        '<img src="art/emblem.webp" alt="" class="sigil"><h2 class="prompt">Roll your first title</h2><p class="muted">' +
          (s.settings.tips ? 'Discover titles, craft potions and earn Season XP.' : '') +
          '</p>',
      )
    }
    html(
      '#recent',
      h
        ? '<p class="kicker">' +
            icon('clock-rotate-left') +
            ' Recent rolls</p>' +
            s.history.slice(0, 7).map(v.historyLine).join('')
        : '',
    )
  }
  if (tab === 'titles')
    set(
      '#completion',
      showingStock()
        ? num(Object.values(s.owned).reduce((n, x) => n + x, 0)) + ' stored'
        : Object.keys(s.discoveries).length + ' / ' + titles.size + ' discovered',
    )
  renderQuests()
  if (tab === 'potions') {
    set('.pause', s.paused ? 'Resume boosts' : 'Pause boosts')
    set('#crateCount', 'Crates · ' + num(s.crates + s.halloweenCrates + s.devCrates))
  }
  if (tab === 'pass') {
    set('#level', 'Level ' + num(level) + (level > 200 ? ' · Overflow' : ''))
    set('#xpText', num(xp) + ' / ' + num(cost) + ' XP')
    $('#xp').style.width = pct + '%'
    $('[data-do=claimAll]').disabled = s.pass.claimed >= level
  }
  if (tab === 'stats' && prefs.stats === 'Overview') html('#metrics', v.metrics(s))
}
function receive({ data }) {
  if (data.expired) {
    discordLogout()
    fail('Discord session expired. Sign in again to continue your account save.')
    const login = document.createElement('button')
    login.textContent = 'Sign in with Discord'
    login.onclick = () => discordLogin().catch((error) => progress(0, error.message))
    $('#retry').after(login)
    $('#retry').textContent = 'Continue as guest'
    return
  }
  if (data.account) showDiscordAccount(data.account)
  if (data.guestUnavailable) toast('Guest save unavailable. Your account save is separate.')
  if (data.guestRolls !== undefined) guestRolls = data.guestRolls
  if (data.exitSave) {
    exitSave = data
    return
  }
  if (data.sync) {
    if (data.sync === 'in-use') {
      exitSave = null
      fail(accountInUse)
      return
    }
    if (data.sync === 'saved' || data.sync === 'conflict') exitSave = null
    if (data.sync !== syncStatus && ['offline', 'conflict'].includes(data.sync)) toast(syncMessages[data.sync])
    if (data.sync === 'conflict' && !dialog.open && !document.hidden && !revealing())
      confirmAction('Another device saved progress', syncMessages.conflict, () => location.reload(), { label: 'Reload' })
    syncStatus = data.sync
    if (s) s.sync = syncMessages[syncStatus]
    set('#syncStatus', syncMessages[syncStatus])
    return
  }
  if (data.error) {
    fail(data.error)
    return
  }
  if (data.file) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      data.file instanceof Blob ? data.file : new Blob([data.file], { type: 'application/json' }),
    )
    a.download = 'Unnamed-RNG-' + new Date().toISOString().slice(0, 10) + '.json'
    a.hidden = true
    document.body.append(a)
    a.click()
    setTimeout(() => {
      URL.revokeObjectURL(a.href)
      a.remove()
    }, 2000)
    return
  }
  if (data.inventory) {
    paintWhenIdle(receiveCopies, data)
    return
  }
  if (!data.state) return
  if (data.kind === 'resetData') {
    try {
      if (!discordAccount) for (const key of [...legacyKeys, archiveProgressKey]) localStorage.removeItem(key)
    } catch {}
    location.reload()
    return
  }
  const old = s
  s = data.state
  s.supporter = data.modifiers.supporter
  $('#nav [data-id="supporter"]').hidden = !s.supporter
  s.account = !!discordAccount
  s.sync = syncMessages[syncStatus] || 'Sync pending'
  lastClock = s.clock
  offset = data.offset
  const seasonChanged = old && old.pass.number !== s.pass.number
  const replacedSave = ['import', 'restore'].includes(data.kind)
  if (replacedSave || data.kind === 'copyEquip' || (old?.equipped !== s.equipped && !data.changed))
    stageMode = 'equipment'
  else if (old && data.changed && old.history[0]?.roll !== s.history[0]?.roll) stageMode = 'roll'
  m = data.modifiers
  if (data.reply) {
    operatorReplies.get(data.replyId)?.(data.reply)
    operatorReplies.delete(data.replyId)
  }
  if (now() >= cal.next) {
    cal = calendar(now())
    if (dialogKey === 'calendar') openCalendar()
    if (['titles', 'potions', 'pass'].includes(tab)) refreshList()
  }
  if (!old || !loader.hidden) return apply()
  if (tab === 'supporter' && !s.supporter) go(playing ? 'roll' : 'menu')
  if (seasonChanged || replacedSave) {
    if (dialog.open) dialog.close()
    if (terminal) terminal.archive.stage = s.archiveStage || 0
    cinema.clear()
    $('#stage').dataset.roll = ''
    go(tab)
  }
  apply(document.hidden ? [] : data.results)
  const live = !document.hidden || s.settings.alwaysLoaded
  const backgroundRollView = document.hidden && tab === 'roll' && playing && s.settings.background &&
    (s.auto || data.changed || data.kind === 'auto')
  const autoClick = playing && s.auto && live && (!document.hidden || s.settings.background)
  const manualClick = data.kind === 'roll' && !document.hidden
  if (data.changed && !revealing() && (autoClick || manualClick)) audio.play('roll', 'click')
  if (
    live && !revealing() &&
    showingStock() &&
    (data.changed ||
      ['copyEquip', 'copyLock', 'copyDiscard', 'craft', 'claim', 'operator', 'seen'].includes(data.kind))
  )
    requestCopies(copyCursor?.anchor, copyCursor?.back)
  if (data.notes?.length) {
    const notice = data.notes.slice(0, 3).join(' · ')
    if (revealing()) afterRevealNotice = notice
    else toast(notice)
  }
  if (live) {
    if (data.kind === 'openCrate' && dialogKey === 'crate' && dialog.open) {
      if (data.drop) {
        const crate = crateTypes[data.drop[0].type]
        const spin = spinCrate(data.drop, s[crate.key], () => s.settings)
        open('crate', crate.name, '')
        $('#modal > div:last-child').append(spin.reel)
        spin.play()
      } else showCrates()
    }
    if (data.changed && s.settings.notify && s.history[0]?.first && tab !== 'roll') {
      const notice = 'Discovered ' + titles.get(s.history[0].id).name
      if (revealing()) afterRevealNotice = notice
      else toast(notice)
    }
    if (
      data.kind === 'claim' &&
      s.pass.claimed > old.pass.claimed &&
      !s.settings.reduced &&
      s.settings.quality &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      $('.seasonExperience')?.animate(
        [{ borderColor: '#fff', transform: 'translateY(-4px)' }, { transform: 'none' }],
        500,
      )
    if (view && !revealing()) {
      if (
        (tab === 'titles' &&
          ((data.changed && ['Newest', 'Quantity'].includes(prefs.sort)) ||
            Object.keys(old.discoveries).length !== Object.keys(s.discoveries).length ||
            data.kind !== 'tick')) ||
        tab === 'pass' ||
        tab === 'stats'
      )
        paintWhenIdle(refreshList)
      else if (data.kind !== 'tick' || tab === 'titles') paintWhenIdle(paintList)
    }
    if (
      tab === 'settings' &&
      ['preset', 'setting'].includes(data.kind) &&
      document.activeElement?.tagName !== 'INPUT'
    ) {
      for (const input of page.querySelectorAll('[data-set]')) {
        const val = s.settings[input.dataset.set]
        if (input.type === 'checkbox') input.checked = val
        else input.value = val
        syncControl(input)
      }
    }
  }
  if (backgroundRollView) paintGame(data.drops)
  else if (live) paintWhenIdle(paintGame, data.drops)
}

function activate(id, n) {
  const p = brews.get(id)
  if (!Number.isSafeInteger(n) || n < 1 || n > s.potions[id]) {
    toast('Choose a quantity you own')
    return
  }
  if (p.consumeOnRoll || n > 1)
    confirmAction(
      'Use ' + p.name + '?',
      num(n) + ' × ' + v.effect(p) + '. This consumes the selected potions.',
      () => send('use', id, n),
      { optional: true },
    )
  else {
    dialog.close()
    send('use', id, n)
  }
}
function showCrates(type) {
  type ||= cal.halloween ? 'Halloween' : 'Potion'
  open('crate', type + ' Crates', crateInfo(s, cal, type))
}
function auto() {
  if (s.unlocked) send('auto')
  else {
    const ready = s.rolls >= 1000 && s.potions.luckyPotion && s.potions.speedPotion
    open(
      'auto',
      'Unlock Auto Roll',
      '<p>Roll 1,000 times, then spend one Lucky Potion and one Speed Potion to unlock Auto Roll permanently.</p>' +
        v.progress(Math.min(100, s.rolls / 10)) +
        '<p>' +
        num(s.rolls) +
        ' rolls · ' +
        num(s.potions.luckyPotion || 0) +
        ' Lucky · ' +
        num(s.potions.speedPotion || 0) +
        ' Speed</p>' +
        btn('unlock', 'Spend and unlock', '', 'gold', !ready) +
        btn('tab', 'Potions', 'potions'),
    )
  }
}
function requestRoll() {
  if (cinema.current || cinema.queue.size || s.auto) return
  audio.unlock()
  if (!playing) {
    playing = true
    send('play')
    if (tab === 'menu') go('roll')
  }
  send('roll')
}
function importFile() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.json,.txt'
  input.onchange = async () => {
    const f = input.files[0]
    if (!f) return
    if (f.size > 768000000) {
      toast('File exceeds 768 MB')
      return
    }
    const value = await f.text()
    confirmAction(
      'Import save?',
      (discordAccount ? 'Replace your account’s progress on all devices with ' : 'Replace this device’s progress with ') +
        esc(f.name) +
        '? Your current save will become the backup.',
      () => send('import', null, value),
    )
  }
  input.click()
}
document.addEventListener('click', (e) => {
  if (terminal?.opened && !cinema.current && !$('#terminalHelp').open &&
      !e.target.closest('#terminal, #consoleButton, #terminalHelp')) terminal.close()
  const b = e.target.closest('button[data-do]')
  if (!b) return
  const { do: action, id } = b.dataset
  if (action === 'calendar') {
    if (s) {
      openCalendar()
      clocks()
    }
    return
  }
  if (!s) return
  audio.unlock()
  switch (action) {
    case 'close':
      dialog.close()
      break
    case 'terminal':
      toggleTerminal()
      break
    case 'discord':
      if (discordAccount) {
        signOutDiscord().then(() => toast('Signed out of Discord.'))
      } else {
        discordLogin().catch((error) => toast(error.message))
      }
      break
    case 'focus':
      toggleInterface()
      break
    case 'sound':
      if (s.settings.volume) lastVolume = s.settings.volume
      send('setting', 'volume', s.settings.volume ? 0 : lastVolume)
      break
    case 'full':
      ;(document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
      ).catch(() => toast('Fullscreen is unavailable'))
      break
    case 'play':
    case 'tab':
      dialog.close()
      if (action === 'play' || id === 'roll') {
        playing = true
        send('play')
        go('roll')
      } else go(id)
      break
    case 'menu':
      playing = false
      send('menu')
      cinema.clear()
      go('menu')
      break
    case 'supporterMonthly':
      claimSupporterMonth()
      break
    case 'creator':
      open('creator', 'The Unnamed', profile(s.settings))
      updateCreator().then(() => {
        if (dialogKey === 'creator') html('#modal > div:last-child', profile(s.settings))
      })
      break
    case 'goodbye':
      open(
        'farewell',
        'The Final Update',
        '<p>Thank you for every roll, from the first Common to the last impossible find. See you next season.</p><p class="kicker">The Unnamed</p>' +
          '<p class="muted" role="status">Last updated · <span id="publishedAt">Checking…</span></p>' +
          btn(
            'stash',
            s.goodbye ? 'Spoid stash claimed' : 'Claim the farewell spoid stash',
            '',
            'gold',
            s.goodbye,
          ),
      )
      latestPublishedAt().then((date) => {
        const label = $('#publishedAt')
        if (!label) return
        if (!date) {
          label.textContent = 'Unavailable'
          return
        }
        const time = document.createElement('time')
        time.dateTime = date.toISOString()
        time.textContent = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
        label.replaceChildren(time)
      })
      break
    case 'stash':
      send('goodbye')
      dialog.close()
      break
    case 'auto':
      auto()
      break
    case 'unlock':
    case 'favorite':
    case 'craft':
      send(action, id)
      dialog.close()
      break
    case 'pickup':
      send('pickup', Number(id), Number(b.dataset.at))
      break
    case 'title':
      if (s.discoveries[id]?.unseen) send('seen', id)
      open('title', titles.get(id).name, v.titleDetails(titles.get(id), s, cal))
      break
    case 'eventToggle': {
      const expanded = b.getAttribute('aria-expanded') !== 'true'
      b.setAttribute('aria-expanded', expanded)
      b.nextElementSibling.inert = !expanded
      break
    }
    case 'eventGroup': {
      const r = groups.get(id)
      open(
        'event',
        r.type,
        '<img class="poster" alt="" src="' +
          art(r) +
          '"><div class="actions">' +
          r.entries.map((t) => btn('title', esc(t.name), t.id)).join('') +
          '</div>' +
          btn('calendar', 'Back to calendar'),
      )
      break
    }
    case 'replay':
      if (id === supporterId && !s.owned[id]) break
      dialog.close()
      cinema.blocked = false
      cinema.enqueue(titles.get(id))
      break
    case 'titleTab':
      titleTab = id
      go('titles')
      break
    case 'findCopy':
      dialog.close()
      titleTab = 'Storage'
      boards.copyPrefs.search = id
      copyCursor = null
      go('titles')
      break
    case 'copyDetail':
      selectCopy(Number(id))
      break
    case 'copyScope':
      boards.copyPrefs.scope = id
      copyCursor = null
      go('titles')
      break
    case 'copyFilter':
      boards.copyPrefs.locked = !boards.copyPrefs.locked
      b.setAttribute('aria-pressed', boards.copyPrefs.locked)
      requestCopies()
      break
    case 'copyNext':
    case 'copyBack':
      requestCopies(action === 'copyBack' ? copyRows[0] : copyRows.at(-1), action === 'copyBack')
      $('#copyList').scrollTop = 0
      break
    case 'copyRefresh':
      requestCopies()
      break
    case 'copyEquip':
    case 'copyLock': {
      const copy = copySelected
      if (!copy) break
      send(action, action === 'copyEquip' && id === 'unequip' ? null : copy.id, copy.serial)
      break
    }
    case 'copyDiscard': {
      const copy = copySelected
      if (copy)
        confirmAction(
          'Discard this copy?',
          esc(titles.get(copy.id).name) + ' will stay in your collection.',
          () => send('copyDiscard', copy.id, copy.serial),
        )
      break
    }
    case 'badgeSelect':
      prefs.achievement = id
      refreshList()
      break
    case 'collector':
      prefs.stats = 'Achievements'
      prefs.badgeSearch = ''
      prefs.achievement = b.dataset.achievement
      go('stats')
      view.jump(rows.findIndex((row) => row.name === prefs.achievement))
      break
    case 'badgeClaim':
      send(action, id)
      break
    case 'crate':
      showCrates(id)
      break
    case 'openCrate':
      enableChimes()
      for (const button of dialog.querySelectorAll('[data-do=openCrate]')) button.disabled = true
      send('openCrate', id, Number(b.dataset.count))
      break
    case 'questSelect':
      questSelection = Number(id)
      renderQuests()
      clocks()
      break
    case 'questClaim':
    case 'questAll':
      send(action, id, s.daily.day)
      break
    case 'questReroll': {
      const { day, slots } = s.daily
      const index = Number(id)
      confirmAction(
        'Reroll this quest?', 'The new quest starts at zero progress.',
        () => send(action, id, { day, key: slots[index].id }),
        { optional: true },
      )
      break
    }
    case 'railStep':
      view?.step(id === 'back' ? -1 : 1)
      break
    case 'layout':
      prefs.list = !prefs.list
      refreshList(true)
      html(
        '[data-do=layout]',
        icon(prefs.list ? 'border-all' : 'list') + '<span class="sr">Switch layout</span>',
      )
      break
    case 'potions':
    case 'category':
    case 'stats':
      prefs[action] = id
      go(tab)
      if (action === 'category')
        $('.categories .selected').scrollIntoView({ block: 'nearest', inline: 'center' })
      if (view) view.jump(0)
      break
    case 'showBundles':
      dialog.close()
      prefs.potions = 'Legacy bundles'
      go('potions')
      view.jump(0)
      break
    case 'pack': {
      const p = packs.get(id),
        season = pendingChoice(s),
        locked = !!bundleLock(p, s, cal)
      open(
        'bundle',
        p.name,
        '<img class="poster" alt="" src="' +
          item(p.image) +
          '"><p>' +
          p.description +
          '</p>' +
          v.payout(payoutItems(p.items, s.supporter, s)) +
          '<p>' +
          (season
            ? 'This uses your one bundle choice from Season ' + roman(Number(season)) + '.'
            : 'Claim pass level ' + bundleLevel + ' each season to choose one bundle.') +
          '</p>' +
          btn('bundle', v.bundleOffer(p, s, cal), id, 'gold', !season || locked),
      )
      break
    }
    case 'bundle':
      send(action, id, pendingChoice(s))
      dialog.close()
      break
    case 'potion':
    case 'recipe':
      open('potion', brews.get(id).name, v.potionInfo(s, id, action === 'recipe'))
      break
    case 'quick':
    case 'drink':
    case 'all': {
      const useAll = action === 'all' || (action === 'quick' && (e.shiftKey || page.hasAttribute('data-use-all')))
      activate(id, useAll ? s.potions[id] : action === 'drink' ? Number($('#amount').value) : 1)
      break
    }
    case 'jump':
      view.jump(id === 'current' ? Math.max(0, levelOf(s.pass.xp) - 1) : Number(id) - 1)
      break
    case 'archive':
      open('archive', 'Season archive', v.seasonHistory(s))
      break
    case 'preview':
      open('preview', 'Level ' + num(Number(id)), v.passDetails(s, Number(id), cal))
      break
    case 'claim':
    case 'claimAll':
      send('claim', s.pass.number, action === 'claim' ? Number(id) : undefined)
      dialog.close()
      break
    case 'tiers':
      open(
        'tiers',
        'Skip titles by tier',
        Object.entries(buckets)
          .filter(([k]) => k !== 'pass')
          .map(
            ([k, name]) =>
              '<label class="between line">' +
              name +
              '<input data-tier="' +
              k +
              '" type="checkbox" ' +
              (s.discard.includes(k) ? 'checked' : '') +
              '></label>',
          )
          .join(''),
      )
      break
    case 'restore':
      confirmAction('Restore backup?', 'This replaces current progress and pauses Auto Roll.', () =>
        send('restore'),
      )
      break
    case 'resetData':
      confirmAction(
        'Reset game data?',
        (discordAccount ? 'This resets your account on all devices and clears backups here.' : 'This permanently clears guest progress, settings and backups on this device.') + ' Export first to keep a copy.',
        () => send('resetData'),
        { label: 'Reset Data', danger: true },
      )
      break
    case 'import':
      importFile()
      break
    case 'roll':
      requestRoll()
      break
    case 'sync':
      set('#syncStatus', 'Syncing…')
      send('sync')
      break
    case 'seen':
    case 'preset':
    case 'pause':
    case 'backup':
    case 'export':
      send(action, id)
      break
  }
})
document.addEventListener('input', (e) => {
  const a = e.target
  if (a.dataset.tier) send('discard', a.dataset.tier)
  if (!a.dataset.set) return
  if (a.type === 'range') syncControl(a)
  if (a.value !== '' && a.validity.valid)
    send('setting', a.dataset.set, a.type === 'checkbox' ? a.checked : Number(a.value))
})
const syncPotionShortcut = (e) => page.toggleAttribute('data-use-all', e.shiftKey)
window.addEventListener('keydown', syncPotionShortcut, true)
window.addEventListener('keyup', syncPotionShortcut, true)
window.addEventListener('blur', () => page.removeAttribute('data-use-all'))
document.addEventListener('keydown', (e) => {
  if (
    !s ||
    !loader.hidden ||
    e.defaultPrevented ||
    e.repeat ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey
  )
    return
  const editing = e.target.closest?.('input, textarea, select, [role=combobox], [contenteditable]')
  const blocked = dialog.open || cinema.current || $('#terminalHelp').open
  if (e.code === 'KeyA' && !editing && (s.unlocked || (!blocked && !cinema.queue.size))) {
    e.preventDefault()
    audio.unlock()
    auto()
    return
  }
  if (blocked) return
  if ((e.code === 'Backquote' || e.key === '`') && !editing) {
    e.preventDefault()
    toggleTerminal()
    return
  }
  if (terminal?.opened) {
    if (e.key === 'Escape') terminal.expanded ? terminal.setSize(false) : terminal.close()
    return
  }
  if (editing) return
  if (e.code === 'KeyR') {
    e.preventDefault()
    requestRoll()
    return
  }
  if (e.key === 'Escape') {
    if (document.body.classList.contains('focus')) {
      document.body.classList.remove('focus')
      return
    }
    if (tab === 'roll') {
      playing = false
      send('menu')
      cinema.clear()
      go('menu')
    } else go(playing ? 'roll' : 'menu')
  } else if (tab === 'roll') {
    audio.unlock()
    if (e.code === 'KeyH') toggleInterface()
  }
})
document.addEventListener('visibilitychange', () => {
  if (!s) return
  send('visibility', null, document.hidden)
  if (document.hidden) {
    page.removeAttribute('data-use-all')
    clearRestorePointer()
    cinema.clear(true)
    audio.pause()
    $('#stage .result')?.classList.remove('show')
    clearTimeout(uiTimer)
  } else {
    if (discordAccount) refreshSession()
    audio.ambient()
    sky.apply(s.settings, cal)
    render()
    if (showingStock()) requestCopies(copyCursor?.anchor, copyCursor?.back)
    refreshList()
    clocks()
    cinema.next()
    announce()
  }
})
function resize() {
  if (!s) return
  if (document.body.classList.contains('focus')) updateRestoreUI()
  sky.apply(s.settings, cal)
  view?.resize()
}
window.addEventListener('resize', resize)
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', resize)
window.addEventListener('pagehide', () => {
  const session = discordSession()
  if (worker && session?.id && discordAccount?.id === session.id) {
    const url = discordEndpoint()
    url.search = new URLSearchParams({ action: 'save', account: session.id, client: clientId, close: '1' })
    const payload = exitSave?.accountId === session.id ? exitSave.exitSave : null
    fetch(url, {
      method: 'POST', keepalive: true, redirect: 'error', body: payload || '{}',
      headers: {
        Authorization: 'Bearer ' + session.token, 'X-Discord-Proof': session.proof,
        'Content-Type': payload ? 'application/octet-stream' : 'application/json',
      },
    }).catch(() => {})
  }
  release?.()
  audio.pause()
})
window.addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload()
})
function introChoice() {
  const reduced = $('#bootReduced')
  reduced.checked = s.settings.reduced
  if (!s.settings.warnings) {
    $('#loadSequence').hidden = false
    return reduced.checked
  }
  $('#warning').hidden = false
  return new Promise((resolve) => {
    $('#loadStart').onclick = () => {
      $('#warning').hidden = true
      $('#loadSequence').hidden = false
      const fools = cal.key.includes('fools')
      const songs = [...new Set([...groups.values()].filter((r) => !r.discord).map((r) => song(r, fools)).filter(Boolean))]
      audio.fadeInMenu(songs[integer(songs.length)])
      resolve(reduced.checked)
    }
  })
}

async function prepareAssets(signal) {
  await preload(({ loaded, total, complete, count, phase }) => {
    if (signal.aborted) return
    progress((100 * loaded) / total, phase)
    set(
      '#loadCount',
      num(complete) +
        ' / ' +
        num(count) +
        ' · ' +
        Math.round(loaded / 1_000_000) +
        ' / ' +
        Math.round(total / 1_000_000) +
        ' MB',
    )
  }, signal)
  signal.throwIfAborted()
  await Promise.all([
    $('#logo').decode(),
    document.fonts.load('650 32px Cinzel'),
    document.fonts.load('500 16px Outfit'),
  ])
}

async function loadAssets() {
  const retry = $('#retry'),
    stream = $('#stream')
  stream.hidden = false
  while (true) {
    const controller = new AbortController()
    const skipped = new Promise((resolve) => {
      stream.onclick = () => {
        resolve()
        controller.abort()
      }
    })
    try {
      // Service worker registration and font loading cannot be aborted.
      await Promise.race([prepareAssets(controller.signal), skipped])
      break
    } catch (e) {
      controller.abort()
      progress(0, e.message || 'The asset cache could not be prepared.')
      document.body.classList.add('boot-error')
      const choice = await new Promise((resolve) => {
        retry.hidden = false
        retry.onclick = () => resolve(true)
        stream.onclick = () => resolve(false)
        retry.focus()
      })
      retry.hidden = true
      retry.onclick = null
      document.body.classList.remove('boot-error')
      if (!choice) break
    }
  }
  stream.hidden = true
  stream.onclick = null
}

let terminal, terminalLoading, operatorRequest = 0
let discordProfileExpiry
const operatorReplies = new Map()
function operator(command, args = []) {
  return new Promise((resolve) => {
    const id = ++operatorRequest
    operatorReplies.set(id, resolve)
    send('operator', id, { command, args, session: discordSession() })
  })
}
const syncMessages = {
  pending: 'Saved locally · Sync pending',
  saved: 'Saved to your Discord account.',
  offline: 'Saved on this device. Cloud sync will retry when online.',
  conflict: 'Another device saved progress. Reload to use it. Your local progress will be kept as a backup.',
}
let checkingSession = false
async function refreshSession() {
  if (!worker || !discordAccount || checkingSession || guestRolls !== undefined) return
  checkingSession = true
  const result = await operator('account')
  checkingSession = false
  if (result.account) showDiscordAccount(result.account)
  else if (result.status === 401) receive({ data: { expired: true } })
  else {
    clearTimeout(discordProfileExpiry)
    discordProfileExpiry = setTimeout(refreshSession, 60000)
  }
}
async function claimSupporterMonth() {
  if (!s.supporter || tab !== 'supporter' || monthlyBusy) return
  monthlyBusy = true
  updateSupporterPage()
  const result = await operator('supporterMonthly')
  monthlyBusy = false
  if (result.account) showDiscordAccount(result.account)
  else if (result.status === 401) receive({ data: { expired: true } })
  else toast(result.text)
  if (tab === 'supporter') updateSupporterPage()
}
window.addEventListener('online', () => {
  if (discordAccount && s) {
    refreshSession()
    send('sync')
  }
})
function showDiscordAccount(account) {
  if (account && !account.offline) rememberSession(discordSession(), account)
  discordAccount = account
  terminal?.setAccount(account)
  set('#discordLabel', account ? 'Discord · ' + account.username + ' · Sign out' : 'Sign in with Discord')
  const name = account?.displayName || account?.username || 'Guest'
  set('#playerName', name)
  const card = $('.player-card')
  card.title = name + ' · ' + (account ? 'Sign out of Discord' : 'Sign in with Discord')
  card.setAttribute('aria-label', card.title)
  card.querySelector('i').className = account ? 'fa-solid fa-right-from-bracket' : 'fa-brands fa-discord'
  const avatar = $('#playerAvatar')
  avatar.hidden = true
  avatar.onload = () => { avatar.hidden = false }
  avatar.onerror = () => { avatar.hidden = true }
  if (account?.avatarUrl) avatar.src = account.avatarUrl
  else avatar.removeAttribute('src')
  clearTimeout(discordProfileExpiry)
  if (account) discordProfileExpiry = setTimeout(refreshSession, account.offline ? 60000 : 3600000)
}
async function signOutDiscord() {
  clearTimeout(discordProfileExpiry)
  await operator('logout')
  discordLogout()
  location.reload()
}
async function toggleTerminal() {
  if (terminal?.opened) {
    terminal.close()
    return
  }
  if (!terminalLoading) {
    terminalLoading = import('./terminal.js')
      .then(({ Terminal }) => {
        terminal = new Terminal({
          operator,
          archiveStorage: {
            getItem: () => s.archiveStage || 0,
            setItem: (_, stage) => send('archiveStage', null, Number(stage)),
          },
          login: discordLogin,
          logout: signOutDiscord,
          status: () =>
            num(s.rolls) +
            ' rolls · Season ' +
            roman(s.pass.number) +
            '\n' +
            (cal.active.map((e) => e.name).join(' · ') || 'No annual event'),
          preview: (title) => {
            if (title.id === supporterId && !s.owned[title.id])
              throw Error('Sign in with a supporter account to preview this title.')
            dialog.close()
            cinema.blocked = false
            cinema.enqueue(title)
          },
        })
        terminal.setAccount(discordAccount)
      })
      .catch((e) => {
        terminalLoading = null
        toast(e.message)
      })
  }
  await terminalLoading
  terminal?.open()
}
async function start() {
  $('#nav').innerHTML = v.nav + v.supporterNav
  $('[data-do=full]').hidden = !document.fullscreenEnabled
  clocks()
  const showTip = () => set('#tip', s?.settings.tips === false ? '' : tips[tipIndex++ % tips.length])
  showTip()
  const tipsTimer = setInterval(showTip, 3500)
  try {
    if (navigator.locks)
      await new Promise((resolve, reject) => {
        navigator.locks
          .request('unnamed-rng-v2', { ifAvailable: true }, (lock) => {
            if (!lock) {
              reject(Error('Your game is open in another tab. Close it and retry here.'))
              return
            }
            resolve()
            return new Promise((r) => {
              release = r
            })
          })
          .catch(reject)
      })
    const legacy = {}
    let archiveStage = 0, tabId
    try {
      if (release) {
        tabId = sessionStorage.getItem('rng-game-tab') || crypto.randomUUID()
        sessionStorage.setItem('rng-game-tab', tabId)
      }
      archiveStage = Number(localStorage.getItem(archiveProgressKey))
      for (const k of legacyKeys) {
        const value = localStorage.getItem(k)
        if (value !== null) legacy[k] = value
      }
    } catch {}
    const ready = new Promise((resolve, reject) => {
      worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
      worker.onerror = (e) =>
        s ? fail(e.message) : reject(Error(e.message || 'The game worker could not start.'))
      worker.onmessage = (e) => {
        if (e.data.expired) {
          receive(e)
          resolve()
          return
        }
        if (!s && e.data.error) {
          reject(Error(e.data.error))
          return
        }
        receive(e)
        if (s) resolve()
      }
      worker.postMessage({
        type: 'init', legacy, archiveStage, session: discordSession(), hidden: document.hidden, offset,
        client: clientId, tabId,
      })
    })
    await ready
    if (!worker) return
    const reduced = await introChoice()
    if (reduced !== s.settings.reduced) send('setting', 'reduced', reduced)
    progress(1, 'Preparing asset cache')
    await loadAssets()
    if (!worker) return
    loader.hidden = true
    document.body.classList.remove('boot', 'boot-error')
    go('menu')
    $('[data-do=play]').focus({ preventScroll: true })
    if (discordReturnError) toast(discordReturnError)
    if (discordAccount) {
      if (guestRolls !== undefined) {
        dialog.addEventListener('close', () => {
          guestRolls = undefined
          send('guestDecided')
          refreshSession()
        }, { once: true })
        confirmAction('Copy your guest save?',
          'Start this Discord account with the guest progress on this device (' + num(guestRolls) +
          ' rolls)? Your guest save stays separate. Cancel to start fresh.', () => send('guestImport'), { label: 'Copy save' })
      } else if (!discordAccount.offline) await refreshSession()
      if (['offline', 'conflict'].includes(syncStatus)) toast(syncMessages[syncStatus])
    }
    announce()
  } catch (e) {
    fail(e.message)
  } finally {
    clearInterval(tipsTimer)
  }
}
start()
