import { esc } from './views.js'
import { item } from './catalog.js'

const account = '611204110955446301'
const endpoint =
  document.querySelector('meta[name=creator-endpoint]')?.content ||
  (location.hostname.endsWith('.github.io') ? null : '/api/creator')
const publicLookup = 'https://japi.rest/discord/v1/user/' + account
const cdn = 'https://cdn.discordapp.com/'
const valid = (id) => typeof id === 'string' && /^(a_)?[a-f0-9]{16,64}$/i.test(id)
let data = {},
  next = 0,
  pending

async function lookup() {
  for (const url of new Set([endpoint, publicLookup])) {
    if (!url) continue
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000), credentials: 'omit' })
      if (!res.ok) continue
      const response = await res.json()
      const user = url === publicLookup ? response?.data : response
      if (user?.id !== account) continue
      data = user
      next = Date.now() + (url === publicLookup ? 3600000 : 900000)
      return
    } catch {}
  }
  next = Date.now() + 60000
}
export function updateCreator() {
  if (pending) return pending
  if (Date.now() < next) return Promise.resolve()
  pending = lookup().finally(() => {
    pending = null
  })
  return pending
}
function media(folder, hash, size, animated) {
  const animate = animated && hash.startsWith('a_')
  return (
    cdn +
    folder +
    '/' +
    account +
    '/' +
    hash +
    (animate ? '.webp?animated=true&' : '.png?') +
    'size=' +
    size
  )
}
export function portrait(animated = false) {
  return valid(data.avatar)
    ? media('avatars', data.avatar, 256, animated)
    : data.id
      ? cdn + 'embed/avatars/' + ((BigInt(account) >> 22n) % 6n) + '.png'
      : item('unnamed_pfp')
}
export function profile(o) {
  const animated = !o.safe && !o.reduced && !matchMedia('(prefers-reduced-motion:reduce)').matches
  const asset = data.avatar_decoration_data?.asset
  const deco = valid(asset) ? cdn + 'avatar-decoration-presets/' + asset + '.png?size=256' : null
  const color = Number.isInteger(data.accent_color)
    ? '#' + (data.accent_color & 0xffffff).toString(16).padStart(6, '0')
    : '#17142b'
  const banner = valid(data.banner)
    ? 'url(' + media('banners', data.banner, 1024, animated) + ')'
    : 'none'
  return `<div class="creatorProfile">
    <div class="banner" style="background-color:${color};background-image:${banner}"></div>
    <div class="avatar"><img alt="" src="${portrait(animated)}">
      ${deco ? `<img class="deco" ${animated ? '' : 'data-freeze hidden'} alt="" src="${deco}">` : ''}
    </div>
    <h3>${esc(data.global_name || 'The Unnamed')}</h3>
    <small>@${esc(data.username || 'not.unnamed')}</small>
    <p>Creator of Unnamed’s RNG</p>
    <div class="creatorLinks">
      <a class="btn discord" href="https://discord.gg/m6k7Jagm3v" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-discord" aria-hidden="true"></i>Rolling Simulator's Discord</a>
      <a class="btn" href="https://github.com/NotTheUnnamed/Unnamed-RNG" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-github" aria-hidden="true"></i>GitHub</a>
      <a class="btn simulator" href="https://www.rollingsimulator.com" target="_blank" rel="noopener noreferrer"><img src="art/simulator.webp" alt="">Sol's RNG Rolling Simulator</a>
    </div></div>`
}
// Discord supplies decorations as PNGs which may be animated. Display a
// single decoded frame when motion or light effects are disabled.
export function freezeDecoration(img) {
  const canvas = document.createElement('canvas')
  canvas.className = 'deco'
  canvas.width = canvas.height = 256
  canvas.getContext('2d').drawImage(img, 0, 0, 256, 256)
  img.replaceWith(canvas)
}
