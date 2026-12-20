import { brews, supporterId } from './catalog.js'
import { byEvent, eventLuckTenths } from './calendar.js'
import { luckTiers, speedTiers } from './content.js'
import { tier } from './engine.js'
import { esc, icon, num, shortTime } from './views.js'

const dock = document.querySelector('#buffDock')
const tip = document.createElement('div')
tip.id = 'buffTip'
tip.setAttribute('role', 'tooltip')
tip.hidden = true
document.body.append(tip)
const more = document.createElement('button')
more.className = 'moreBuffs'
let expanded = false,
  hovered,
  current,
  effects = {},
  lastKey
const pause = document.createElement('button')
pause.className = 'dockPause'
pause.dataset.do = 'pause'
const exiting = new Map()
const cards = new Map()
const supporterBuff = {
  name: 'Supporter',
  bonus: '1.3× luck and rewards',
  detail: 'Also increases XP, potions and crate rewards.',
}
const images = {
  basicPotion: 'Basic',
  decentPotion: 'Decent',
  masteryElixir: 'Mastery',
  hellishPotion: 'Hellish',
  boundlessPotion: 'Boundless',
  descendentPotion: 'Descendent',
  bloodyPotion: 'Bloody',
  pumpkinPotion: 'Pumpkin',
}
function hide() {
  hovered?.removeAttribute('aria-describedby')
  hovered = null
  tip.hidden = true
}
function position() {
  if (!hovered?.isConnected) return hide()
  const rect = hovered.getBoundingClientRect()
  const left = Math.min(
    innerWidth - tip.offsetWidth - 10,
    rect.left + (rect.width - tip.offsetWidth) / 2,
  )
  tip.style.left = Math.max(10, left) + 'px'
  tip.style.top = Math.max(8, rect.top - tip.offsetHeight - 9) + 'px'
}
function describe(button) {
  const id = button.dataset.id
  const p = brews.get(id)
  const b = effects[id]
  const event = byEvent.get(id)
  if (!b) return hide()
  hovered = button
  button.setAttribute('aria-describedby', tip.id)
  tip.className = event ? 'eventBuff' : id === supporterId ? 'supporter' : id === 'collector' ? 'collector' : p.type
  tip.style.setProperty('--event-color', event?.color ?? '')
  tip.hidden = false
  if (event) {
    tip.innerHTML = `<b>${esc(b.name)}</b><strong>${b.bonus}</strong><small>${current.paused ? 'Paused · ' : ''}
      <span data-until="${b.end}">${shortTime(b.end - current.clock)}</span> remaining</small>`
  } else if (b.bonus) {
    tip.innerHTML = `<b>${esc(b.name)}</b><strong>${b.bonus}</strong>
      <small>${current.paused ? 'Paused · ' : ''}${b.detail}</small>`
  } else tip.innerHTML = `<b>${p.name}</b><strong>+${num(p.effectPercent)}% ${p.type === 'luck' ? 'Luck' : 'Roll speed'}</strong>
    <small>${current.paused ? 'Paused · ' : ''}${
      b.uses
        ? num(b.uses) + (b.uses === 1 ? ' roll left' : ' rolls left')
        : current.paused
          ? shortTime(b.end - current.paused)
          : '<span data-until="' + b.end + '">' + shortTime(b.end - current.clock) + '</span> remaining'
    }</small>`
  position()
}
function makeCard(id) {
  const p = brews.get(id)
  const event = byEvent.get(id)
  const card = document.createElement('button')
  card.dataset.id = id
  if (event) {
    card.dataset.do = 'calendar'
    card.className = 'buffIcon eventBuff'
    card.style.setProperty('--event-color', event.color)
    card.innerHTML = icon(event.icon) + '<small></small>'
  } else if (id === supporterId) {
    card.dataset.do = 'title'
    card.className = 'buffIcon supporter'
    card.innerHTML = '<b aria-hidden="true">S</b><small></small>'
  } else if (id === 'collector') {
    card.dataset.do = 'collector'
    card.className = 'buffIcon collector'
    card.innerHTML = icon('trophy') + '<small></small>'
  } else {
    card.dataset.do = 'potion'
    card.className = 'buffIcon ' + p.type
    const asset = images[id] || (p.type === 'luck' ? 'Luck' : 'Speed')
    card.innerHTML = '<img alt="" src="art/buffs/' + asset + 'Buff.webp"><small></small>'
    card.setAttribute('aria-label', p.name)
  }
  card.onpointerenter = card.onfocus = () => describe(card)
  card.onpointerleave = card.onblur = hide
  cards.set(id, card)
  return card
}
function layout(animate) {
  const old = new Map()
  if (animate) for (const card of dock.children) old.set(card, card.getBoundingClientRect())
  const ids = Object.keys(effects)
  if (!ids.length) expanded = false
  dock.classList.toggle('expanded', expanded)
  dock.classList.toggle('paused', !!current.paused)
  const visible = ids.slice(0, expanded ? ids.length : 5)
  const next = visible.map((id) => {
    const card = cards.get(id) || makeCard(id)
    const buff = effects[id]
    if (id === 'collector') card.dataset.achievement = buff.name
    if (buff.bonus) {
      card.setAttribute('aria-label', buff.name + ' · ' + buff.bonus + (current.paused ? ' · Paused' : ''))
    }
    card.lastChild.textContent = current.paused ? 'Ⅱ' : buff.uses ? '×' + num(buff.uses) : ''
    return card
  })
  if (expanded) {
    pause.innerHTML = icon(current.paused ? 'play' : 'pause') + (current.paused ? ' Resume boosts' : ' Pause boosts')
    next.push(pause)
  }
  if (ids.length) {
    more.innerHTML =
      icon(expanded ? 'minus' : 'plus') +
      (expanded || ids.length <= 5 ? '' : '<small>' + (ids.length - 5) + ' more</small>')
    more.setAttribute('aria-label', expanded ? 'Collapse buffs' : 'Show all buffs')
    more.setAttribute('aria-expanded', expanded)
    next.push(more)
  }
  for (const card of [...dock.children]) if (!next.includes(card)) card.remove()
  next.forEach((card, i) => {
    if (dock.children[i] !== card) dock.insertBefore(card, dock.children[i] || null)
  })
  if (animate)
    for (const card of next) {
      const before = old.get(card),
        after = card.getBoundingClientRect()
      if (before && before.left === after.left && before.top === after.top) continue
      const transform = before
        ? 'translate(' + (before.left - after.left) + 'px,' + (before.top - after.top) + 'px)'
        : 'scale(.6)'
      card.animate([{ transform }, { transform: 'none' }], { duration: 240, easing: 'ease-out' })
    }
  if (hovered?.isConnected) describe(hovered)
  else hide()
}
function refresh() {
  const motion = !document.body.classList.contains('reduced')
  const expired = [...dock.children].filter(
    (el) => el !== more && el !== pause && !exiting.has(el) && !effects[el.dataset.id],
  )
  if (!motion || !expired.length) {
    if (!exiting.size) layout(motion)
    return
  }
  if (expired.includes(hovered)) hide()
  for (const card of expired) {
    const shrink = card.animate([{ transform: 'scale(1)' }, { transform: 'scale(0)', opacity: 0 }], {
      duration: 210,
      easing: 'ease-in',
      fill: 'forwards',
    })
    exiting.set(card, shrink)
    shrink.onfinish = () => {
      // Wait for staggered expirations before measuring the old row positions.
      if ([...exiting.values()].some((a) => a.playState !== 'finished')) return
      for (const a of exiting.values()) a.cancel()
      exiting.clear()
      layout(true)
    }
  }
}
more.onclick = () => {
  if (exiting.size) return
  expanded = !expanded
  layout(!document.body.classList.contains('reduced'))
}
window.addEventListener('resize', position)
dock.addEventListener('scroll', position)
export function showBuffs(s, visible, supporter, events) {
  current = s
  dock.hidden = !visible
  if (!visible) hide()
  const best = luckTiers.find((t) => s.achievements.includes(t.name))
  const speed = tier(s, speedTiers)
  const eventKey = events.map((event) => event.id + ':' + event.end).join('|')
  const key = s.paused + ':' + supporter + ':' + best?.name + ':' + speed + ':' + eventKey + JSON.stringify(s.effects)
  if (key === lastKey) return
  lastKey = key
  effects = s.effects
  if (best) {
    const bonus = '+' + best.value + '% Luck' + (speed ? ' · +' + speed + '% Roll speed' : '')
    effects = { collector: { name: best.name, bonus, detail: 'Permanent achievement bonus' }, ...effects }
  }
  if (supporter) effects = { [supporterId]: supporterBuff, ...effects }
  if (events.length) {
    const eventBuffs = events.map(({ id, name, end }) => [id, { name, end, bonus: eventLuckTenths / 10 + '× final luck' }])
    effects = { ...Object.fromEntries(eventBuffs), ...effects }
  }
  refresh()
}
