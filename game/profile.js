import { esc, icon } from './views.js'
import { item } from './catalog.js'
const url =
  document.querySelector('meta[name=creator-endpoint]')?.content ||
  (/\.vercel\.app$/.test(location.hostname) ? '/api/creator' : null)
const prefix = 'https://cdn.discordapp.com/'
const account = '611204110955446301'
const valid = (value) => typeof value === 'string' && /^(a_)?[a-f0-9]{16,64}$/i.test(value)
let data = {},
  next = 0
export async function updateCreator() {
  if (!url || Date.now() < next) return
  next = Date.now() + 900000
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000), credentials: 'omit' })
    if (response.ok) data = (await response.json()) || {}
  } catch {}
}
export function profile(o) {
  const animated = !o.safe && !o.reduced && !matchMedia('(prefers-reduced-motion:reduce)').matches
  const path = (folder, id, size) =>
    prefix +
    folder +
    '/' +
    account +
    '/' +
    id +
    (animated && id.startsWith('a_') ? '.gif' : '.png') +
    '?size=' +
    size
  const avatar = valid(data.avatar) ? path('avatars', data.avatar, 256) : item('unnamed_pfp')
  const asset = data.avatar_decoration_data?.asset
  const deco =
    valid(asset) && animated
      ? prefix + 'avatar-decoration-presets/' + asset + '.png?size=256'
      : !valid(data.avatar)
        ? item('unnamed_pfp_deco_active')
        : null
  const color = Number.isInteger(data.accent_color)
    ? '#' + (data.accent_color & 0xffffff).toString(16).padStart(6, '0')
    : '#17142b'
  const image = valid(data.banner)
    ? 'background-image:url(' + path('banners', data.banner, 1024) + '),url(art/logo.webp)'
    : ''
  return (
    '<div class="banner" style="background-color:' +
    color +
    ';' +
    image +
    '"></div><div class="avatar"><img alt="" src="' +
    avatar +
    '">' +
    (deco ? '<img class="deco" alt="" src="' + deco + '">' : '') +
    '</div><h3>' +
    esc(data.global_name || 'The Unnamed') +
    '</h3><small>@' +
    esc(data.username || 'not.unnamed') +
    '</small>' +
    '<p>Creator of Unnamed’s RNG</p><div class="actions"><a class="btn" href="https://discord.gg/m6k7Jagm3v" target="_blank" rel="noopener">' +
    icon('comments') +
    ' Discord</a><a class="btn" href="https://github.com/NotTheUnnamed/Unnamed-RNG" target="_blank" rel="noopener">' +
    icon('code') +
    ' GitHub</a></div>'
  )
}
