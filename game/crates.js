import { crateTypes, drawCrate } from './rewards.js'
import { btn, esc, icon, num, tabs } from './views.js'
import { brews, item } from './catalog.js'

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
      : 'Complete all four daily quests to earn one crate. During Halloween you earn Halloween Crates instead.'
  const choices = ['Potion']
  if (cal.halloween || s.halloweenCrates || halloween) choices.push('Halloween')
  if (s.devCrates || dev) choices.push('Dev')
  return `${choices.length > 1 ? tabs(choices, type, 'crate') : ''}
    <div class="crateHeader"><span>${icon(halloween ? 'ghost' : 'box-open')}</span>
    <div><h3>${num(count)} owned</h3><small>${info}</small></div></div>
    ${btn('openCrate', locked ? 'Opens during Halloween' : icon('gift') + ' Open one', type, 'gold', !count || locked)}
    <div class="separator">Drop chances</div>
    <div class="oddsList">${[...pool]
      .reverse()
      .map((drop) => card(drop, true, dev))
      .join('')}</div>`
}
export function spinCrate(drop, left) {
  const stop = 31
  const { type } = drop
  const { pool } = crateTypes[type]
  const cards = Array.from({ length: stop + 5 }, (_, i) => card(i === stop ? drop : drawCrate(undefined, pool)))
  const reel = document.createElement('div')
  reel.innerHTML = `<div class="reel" aria-hidden="true"><div class="reelStrip">${cards.join('')}</div></div>
    <div class="win ${drop.grade}" role="status">Opening…</div>
    <div class="actions">${btn('crate', 'View chances', type)}${btn('openCrate', 'Open another · ' + num(left) + ' left', type, 'gold', true)}</div>`
  return {
    reel,
    play() {
      const strip = reel.querySelector('.reelStrip')
      const transform = (i) => 'translateX(-' + (100 * i + 50) + '%)'
      strip.style.transform = transform(stop)
      function show() {
        strip.children[stop].classList.add('winner')
        reel.querySelector('.win').innerHTML =
          '<small>' +
          drop.grade +
          ' · Added to inventory</small><h3>' +
          num(drop.quantity) +
          ' × ' +
          esc(brews.get(drop.id).name) +
          '</h3>'
        reel.querySelector('[data-do=openCrate]').disabled = !left
      }
      if (document.body.classList.contains('reduced')) return show()
      strip.animate([{ transform: transform(3) }, { transform: transform(stop) }], {
        duration: 4550,
        easing: 'cubic-bezier(.09,.6,.17,1)',
      }).onfinish = show
    },
  }
}
