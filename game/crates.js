import { cratePool, drawCrate } from './rewards.js'
import { btn, esc, icon, num } from './views.js'
import { brews, item } from './catalog.js'

function card(drop, odds = false) {
  const p = brews.get(drop.id)
  return `<div class="prize ${drop.grade}">
    <small>${odds ? num(drop.weight / 100) + '%' : drop.grade}</small>
    <img src="${item(p.image)}" alt="">
    <b>${esc(p.name)}</b><span>×${drop.quantity}</span></div>`
}
export function crateInfo(count) {
  return `<div class="crateHeader"><span>${icon('box-open')}</span>
    <div><h3>${num(count)} owned</h3><small>Complete all four daily quests to earn one crate. Each crate contains one random stack.</small></div></div>
    ${btn('openCrate', icon('gift') + ' Open one', '', 'gold', !count)}
    <div class="separator">Drop chances</div>
    <div class="oddsList">${[...cratePool]
      .reverse()
      .map((drop) => card(drop, true))
      .join('')}</div>`
}
export function spinCrate(drop, left) {
  const stop = 31
  const cards = Array.from({ length: stop + 5 }, (_, i) => card(i === stop ? drop : drawCrate()))
  const reel = document.createElement('div')
  reel.innerHTML = `<div class="reel" aria-hidden="true"><div class="reelStrip">${cards.join('')}</div></div>
    <div class="win ${drop.grade}" role="status">Opening…</div>
    <div class="actions">${btn('crate', 'View chances')}${btn('openCrate', 'Open another · ' + num(left) + ' left', '', 'gold', true)}</div>`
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
