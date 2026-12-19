import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

const ownerId = '611204110955446301'
const supporterIds = new Set([
  '848614538873405480', // qbear
  '1001560164635258900', // Zeefir
  '855777460163444817', // Light
  '1248988886605103222', // Mythic
  '478866862537441291', // Blodhest
  '1069010374206169088',
  '1208538859403485254',
])
const sessionLifetime = 30 * 86_400_000
const csrfCookie = '__Host-rng-discord'
const credential = /^[A-Za-z0-9_-]{43}$/
const sessionId = /^[0-9]{17,20}$/
const keyFrom = (secret) => createHmac('sha256', secret).update('Unnamed RNG Discord sessions v1').digest()
const proofOf = (value) => createHash('sha256').update(value).digest('base64url')
const equal = (a, b) => typeof a === 'string' && typeof b === 'string' &&
  Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b))

function seal(key, type, value) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(type))
  const body = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url')
}

function unseal(key, type, token) {
  if (!token || token.length > 2048) return
  try {
    const data = Buffer.from(token, 'base64url')
    const cipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12))
    cipher.setAAD(Buffer.from(type))
    cipher.setAuthTag(data.subarray(12, 28))
    const value = JSON.parse(Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]))
    if (value.expires > Date.now()) return value
  } catch {}
}

function configuration() {
  const { DISCORD_CLIENT_SECRET, DISCORD_REDIRECT_URI, DISCORD_SESSION_SECRET, GAME_URL } = process.env
  if (!DISCORD_REDIRECT_URI || !GAME_URL) return
  const game = new URL(GAME_URL)
  const redirect = new URL(DISCORD_REDIRECT_URI)
  if (game.protocol !== 'https:' || redirect.protocol !== 'https:' || game.hash || game.search) return
  return {
    client: process.env.DISCORD_CLIENT_ID || '1406921951196221520',
    secret: DISCORD_CLIENT_SECRET,
    redirect,
    game,
    key: DISCORD_CLIENT_SECRET && keyFrom(DISCORD_SESSION_SECRET || DISCORD_CLIENT_SECRET),
    admins: new Set((process.env.DISCORD_ADMINS || '').toLowerCase().split(',').map((x) => x.trim())),
  }
}

function avatarUrl({ id, avatar, discriminator }) {
  if (typeof avatar === 'string' && /^(a_)?[a-f0-9]{32}$/i.test(avatar))
    return 'https://cdn.discordapp.com/avatars/' + id + '/' + avatar + '.png?size=64'
  const legacy = Number(discriminator)
  const index = legacy > 0 ? legacy % 5 : Number((BigInt(id) >> 22n) % 6n)
  return 'https://cdn.discordapp.com/embed/avatars/' + index + '.png'
}

const cookie = (value, age) => csrfCookie + '=' + value + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + age
const authFailed = (res) => res.status(401).json({ error: 'Sign in with Discord again.' })
const go = (res, url) => {
  res.setHeader('Location', url.href)
  return res.status(302).end()
}
const replyToGame = (res, cfg, name, value) => {
  const url = new URL(cfg.game)
  url.hash = new URLSearchParams({ [name]: value }).toString()
  return go(res, url)
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  let cfg
  try { cfg = configuration() } catch {}
  if (!cfg) return res.status(503).json({ error: 'The Discord service still needs to be configured.' })
  const url = new URL(req.url, cfg.redirect)
  const query = url.searchParams
  const action = query.get('action')
  const origin = req.headers.origin
  if (origin === cfg.game.origin || origin === cfg.redirect.origin) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, X-Discord-Proof, Content-Type')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  }
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'GET' && !(action === 'save' && req.method === 'POST')) return res.status(405).end()
  if (!cfg.key) return res.status(503).json({ error: 'The Discord service still needs to be configured.' })
  if (action === 'status' || action === 'save') {
    res.setHeader('X-RNG-Auth-Version', '4')
    const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1]
    const proof = req.headers['x-discord-proof']
    const session = unseal(cfg.key, 'session', token)
    if (!session || !credential.test(proof || '') || !equal(session.challenge, proofOf(proof))) return authFailed(res)
    if (action === 'save') {
      if (query.get('account') !== session.id) return authFailed(res)
      if (req.method === 'POST' && !req.body) return res.status(400).end()
      const { saveRequest } = await import('../saves.js')
      return saveRequest(req, res, session.id, query, session.challenge)
    }
    let renewed
    if (session.expires - Date.now() < sessionLifetime / 2) {
      session.expires = Date.now() + sessionLifetime
      renewed = seal(cfg.key, 'session', session)
    }
    const owner = session.id === ownerId
    const admin = owner || cfg.admins.has(session.username + ':' + session.id)

    return res.status(200).json({
      id: session.id,
      renewed,
      username: session.username,
      displayName: session.displayName,
      avatarUrl: session.avatarUrl,
      expiresIn: Math.max(0, session.expires - Date.now()),
      admin,
      owner,
      supporter: supporterIds.has(session.id),
    })
  }
  if (action === 'start') {
    const challenge = query.get('challenge')
    if (!credential.test(challenge || '')) return res.status(400).json({ error: 'Invalid sign-in request.' })
    const state = randomBytes(32).toString('base64url')
    const pending = seal(cfg.key, 'oauth', { state, challenge, expires: Date.now() + 600_000 })
    res.setHeader('Set-Cookie', cookie(pending, 600))
    const discord = new URL('https://discord.com/oauth2/authorize')
    discord.search = new URLSearchParams({
      client_id: cfg.client,
      redirect_uri: cfg.redirect.href,
      response_type: 'code',
      scope: 'identify',
      state,
    }).toString()
    return go(res, discord)
  }
  // Callback arrives from Discord at the registered URL.
  const pending = unseal(cfg.key, 'oauth', req.headers.cookie?.split(/;\s*/).find((c) => c.startsWith(csrfCookie + '='))?.slice(csrfCookie.length + 1))
  res.setHeader('Set-Cookie', cookie('', 0))
  const code = query.get('code')
  if (!pending || !equal(pending.state, query.get('state')) || !code)
    return replyToGame(res, cfg, 'discord_error', 'Discord sign-in was canceled or expired.')
  try {
    const exchange = await fetch('https://discord.com/api/v10/oauth2/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: cfg.client, client_secret: cfg.secret, grant_type: 'authorization_code',
        redirect_uri: cfg.redirect.href, code,
      }),
      signal: AbortSignal.timeout(5500),
    })
    if (!exchange.ok) throw Error('OAuth exchange failed')
    const { access_token } = await exchange.json()
    if (typeof access_token !== 'string') throw Error('Missing OAuth token')
    const profile = await fetch('https://discord.com/api/v10/users/@me', {
      headers: { Authorization: 'Bearer ' + access_token },
      signal: AbortSignal.timeout(5500),
    })
    if (!profile.ok) throw Error('Discord identity failed')
    const { id, username, global_name, avatar, discriminator } = await profile.json()
    if (!sessionId.test(id) || typeof username !== 'string' || !username || username.length > 32)
      throw Error('Invalid Discord identity')
    const token = seal(cfg.key, 'session', {
      id,
      username: username.toLowerCase(),
      displayName: (typeof global_name === 'string' && global_name.trim().slice(0, 32)) || username,
      avatarUrl: avatarUrl({ id, avatar, discriminator }),
      challenge: pending.challenge,
      expires: Date.now() + sessionLifetime,
    })
    return replyToGame(res, cfg, 'discord_session', token)
  } catch {
    return replyToGame(res, cfg, 'discord_error', 'Discord sign-in failed. Try again.')
  }
}
