const key = 'rng-discord-proof'
const sessionKey = 'rng-discord-session'
const attemptKey = 'rng-discord-endpoint'
const alphabet = (bytes) => Array.from(bytes, (n) => String.fromCharCode(n)).join('')
const base64url = (bytes) => btoa(alphabet(bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
const credential = /^[A-Za-z0-9_-]{43}$/
const base = new URL('../', import.meta.url)
// Configure this public HTTPS endpoint when Pages uses a separate backend.
export const authEndpoint = 'https://unnamed-rng-auth.vercel.app/api/discord'

export function discordEndpoint() {
  const local = ['localhost', '127.0.0.1'].includes(base.hostname)
  const url = new URL(local ? 'api/discord' : authEndpoint, base)
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) throw Error('Discord sign-in needs HTTPS.')
  url.hash = ''
  url.search = ''
  return url
}

export function discordSession() {
  const proof = sessionStorage.getItem(key)
  const token = sessionStorage.getItem(sessionKey)
  if (credential.test(proof || '') && token) return { proof, token }
}

export function acceptDiscordReturn() {
  const fragment = new URLSearchParams(location.hash.slice(1))
  const token = fragment.get('discord_session')
  const error = fragment.get('discord_error')
  if (!token && !error) return
  history.replaceState(null, '', location.pathname + location.search)
  if (token && sessionStorage.getItem(attemptKey) && credential.test(sessionStorage.getItem(key) || ''))
    sessionStorage.setItem(sessionKey, token)
  return error
}

export async function discordLogin() {
  const check = discordEndpoint()
  check.searchParams.set('action', 'status')
  const status = await fetch(check, { cache: 'no-store', signal: AbortSignal.timeout(5000) }).catch(() => null)
  if (!status) throw Error('Couldn’t reach Discord sign-in. Try again in a moment.')
  if (status.status !== 401) throw Error('The game’s Discord sign-in still needs to be activated.')
  const proof = base64url(crypto.getRandomValues(new Uint8Array(32)))
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(proof))
  const url = discordEndpoint()
  sessionStorage.setItem(key, proof)
  sessionStorage.setItem(attemptKey, url.href)
  sessionStorage.removeItem(sessionKey)
  url.searchParams.set('action', 'start')
  url.searchParams.set('challenge', base64url(new Uint8Array(bytes)))
  location.assign(url)
}

export function discordLogout() {
  for (const name of [key, sessionKey, attemptKey]) sessionStorage.removeItem(name)
}

export async function verifiedDiscord(session) {
  if (!session?.token || !credential.test(session.proof)) throw Error('Sign in with Discord.')
  const url = discordEndpoint()
  url.searchParams.set('action', 'status')
  const request = await fetch(url, {
    headers: { Authorization: 'Bearer ' + session.token, 'X-Discord-Proof': session.proof },
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  })
  if (!request.ok) throw Error('Discord session unavailable. Sign in again.')
  const account = await request.json()
  // The verified Creator gets both titles and the Supporter buff. Admin access alone grants neither.
  account.supporter = account.supporter === true || account.owner === true
  return account
}
