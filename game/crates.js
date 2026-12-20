import { crateTypes, drawCrate, grades, maxCrates, amount } from './rewards.js'
import { btn, esc, icon, num, tabs } from './views.js'
import { brews, item } from './catalog.js'
import { dailyCrates } from './quests.js'

function card(drop, odds = false, equal = false) {
  const p = brews.get(drop.id)
  return `<div class="prize ${drop.grade}">
    <small>${odds ? (equal ? '1 in ' + brews.size : num(drop.weight / 100) + '%') : drop.grade}</small>
    <img src="${item(p.image)}" alt="">
    <b>${esc(p.name)}</b><span>×${drop.quantity}</span></div>`
}
export function crateInfo(s, cal, type) {
  const halloween = type === 'Halloween'
  const dev = type === 'Dev'
  const { key, pool } = crateTypes[type]
  const count = s[key]
  const locked = halloween && !cal.halloween
  const info = halloween
    ? 'Earn and open these during Halloween. Unopened crates carry over to next Halloween.'
    : dev ? 'Each potion has the same chance. Dev Crates are granted by admins.'
      : 'Earn ' + dailyCrates + ' crates for completing the daily board and a crate every 25 Season Pass levels. During Halloween the daily board awards Halloween Crates.'
  const choices = ['Potion']
  if (cal.halloween || s.halloweenCrates || halloween) choices.push('Halloween')
  if (s.devCrates || dev) choices.push('Dev')
  return `${choices.length > 1 ? tabs(choices, type, 'crate') : ''}
    <div class="crateHeader"><span>${icon(halloween ? 'ghost' : 'box-open')}</span>
    <div><h3>${num(count)} owned</h3><small>${info}</small></div></div>
    <div class="openChoices">${locked || !count ? btn('openCrate', locked ? 'Opens during Halloween' : 'Open one', type, 'gold', true)
      : Array.from({ length: Math.min(count, maxCrates) }, (_, i) => openButton(type, i + 1)).join('')}</div>
    <div class="separator">Drop chances</div>
    <div class="oddsList">${[...pool]
      .reverse()
      .map((drop) => card({ ...drop, quantity: amount(drop.quantity, s.supporter, s, drop.id) }, true, dev))
      .join('')}</div>`
}

function openButton(type, count, disabled = false) {
  return `<button data-do="openCrate" data-id="${type}" data-count="${count}"
    class="gold" ${disabled ? 'disabled' : ''}>Open ${count}</button>`
}

let context
export function enableChimes() {
  try {
    context ??= new AudioContext()
    context.resume().catch(() => {})
  } catch {} // Opening still works without Web Audio.
}
function chime(settings, grade, row) {
  const gain = settings.volume * settings.roll / 10000
  if (!gain || document.hidden || context?.state !== 'running') return
  const rank = grades.indexOf(grade)
  const tick = rank < 0
  const notes = tick ? [1] : [1, 1.25, 1.5, 2, 2.5].slice(0, rank + 1)
  const start = context.currentTime
  notes.forEach((interval, i) => {
    const at = start + i * 0.075
    const oscillator = context.createOscillator()
    const envelope = context.createGain()
    oscillator.type = tick ? 'triangle' : 'sine'
    oscillator.frequency.value = tick ? 820 + row * 60 : (392 + rank * 65) * interval
    envelope.gain.setValueAtTime(0, at)
    envelope.gain.linearRampToValueAtTime(gain * (tick ? 0.14 : 0.32), at + 0.004)
    const end = at + (tick ? 0.045 : 0.42 + 0.09 * rank)
    envelope.gain.exponentialRampToValueAtTime(0.0001, end)
    oscillator.connect(envelope).connect(context.destination)
    oscillator.start(at)
    oscillator.stop(end)
  })
}

export function spinCrate(drops, left, settings) {
  const { type } = drops[0]
  const { pool } = crateTypes[type]
  const reel = document.createElement('div')
  reel.className = 'crateBatch' + (drops.length > 1 ? ' multiple' : '')
  const stop = 31
  const repeat = Math.max(1, Math.min(left, drops.length))
  reel.innerHTML = drops.map((drop) => {
    const cards = Array.from({ length: stop + 6 }, (_, i) => card(i === stop ? drop : drawCrate(undefined, pool)))
    return `<div class="crateLane">
      <div class="reel" aria-hidden="true"><div class="reelStrip">${cards.join('')}</div></div>
      <div class="win" role="status">Opening…</div></div>`
  }).join('') + `<div class="actions">${btn('crate', 'Crates · ' + num(left) + ' left', type)}
    ${openButton(type, repeat, true)}</div>`
  return {
    reel,
    play() {
      let finished = 0
      let lastTick = -Infinity
      const reduced = document.body.classList.contains('reduced')
      reel.querySelectorAll('.crateLane').forEach((lane, i) => {
        const strip = lane.querySelector('.reelStrip')
        const drop = drops[i]
        const transform = (n) => 'translateX(-' + (100 * n + 50) + '%)'
        strip.style.transform = transform(stop)
        function show() {
          if (!reel.isConnected) return
          strip.children[stop].classList.add('winner')
          const result = lane.querySelector('.win')
          result.classList.add(drop.grade)
          result.innerHTML = '<small>' + drop.grade + '</small><b>' + num(drop.quantity) +
            ' × ' + esc(brews.get(drop.id).name) + '</b>'
          chime(settings(), drop.grade, i)
          if (!reduced && grades.indexOf(drop.grade) >= 2)
            result.animate([{ transform: 'scale(.88)' }, { transform: 'scale(1.04)' }, { transform: 'none' }], 400)
          if (++finished === drops.length) reel.querySelector('[data-do=openCrate]').disabled = !left
        }
        if (reduced) return setTimeout(show, i * 150)
        const animation = strip.animate([{ transform: transform(3) }, { transform: transform(stop) }], {
          delay: i * 105, duration: 3850 + i * 125, easing: 'cubic-bezier(.13,.52,.22,1)', fill: 'backwards',
        })
        animation.onfinish = show
        let prior = 3
        const tick = (time) => {
          if (!reel.isConnected || animation.playState === 'finished') return
          const cardIndex = Math.round(3 + (stop - 3) * animation.effect.getComputedTiming().progress)
          if (cardIndex !== prior && time - lastTick > 55) {
            lastTick = time
            chime(settings(), null, i)
          }
          prior = cardIndex
          requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      })
    },
  }
}
