// Vercel-compatible serverless endpoint. Only the fixed creator can be read.
const user = '611204110955446301'
let cache = null,
  next = 0,
  pending
async function refresh(token) {
  next = Date.now() + 60000
  const response = await fetch('https://discord.com/api/v10/users/' + user, {
    headers: { Authorization: 'Bot ' + token },
    signal: AbortSignal.timeout(4500),
  })
  if (response.status === 429) {
    const body = await response.json().catch(() => ({}))
    next =
      Date.now() +
      1000 * Math.max(60, Number(response.headers.get('Retry-After') || body.retry_after) || 0)
    return
  }
  if (!response.ok) {
    next = Date.now() + 3600000
    return
  }
  const { id, username, global_name, avatar, banner, avatar_decoration_data, accent_color } =
    await response.json()
  if (id !== user) return
  cache = {
    id,
    username,
    global_name,
    avatar,
    banner,
    accent_color,
    avatar_decoration_data: avatar_decoration_data ? { asset: avatar_decoration_data.asset } : null,
  }
  next = Date.now() + 900000
}
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end()
  if (process.env.DISCORD_BOT_TOKEN && Date.now() >= next && !pending)
    pending = refresh(process.env.DISCORD_BOT_TOKEN)
      .catch(() => {})
      .finally(() => {
        pending = null
      })
  await pending
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader(
    'Cache-Control',
    'public, max-age=300, s-maxage=' +
      Math.max(60, Math.ceil((next - Date.now()) / 1000)) +
      ', stale-while-revalidate=86400',
  )
  return res.status(200).json(cache || {})
}
