import { entries, revision } from './game/asset-manifest.js'

const name = 'unnamed-rng-assets-' + revision
const base = self.registration.scope
const files = new Set(entries.map(([file]) => new URL(file, base).href))
self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()))
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await self.clients.claim()
      for (const key of await caches.keys())
        if (key.startsWith('unnamed-rng-assets-') && key !== name) await caches.delete(key)
    })(),
  )
})
async function range(response, text) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(text)
  if (!match || (!match[1] && !match[2])) return null
  const blob = await response.blob()
  const start = match[1] ? Number(match[1]) : Math.max(0, blob.size - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(blob.size - 1, Number(match[2])) : blob.size - 1
  if (start >= blob.size || end < start)
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + blob.size } })
  const body = blob.slice(start, end + 1)
  return new Response(body, {
    status: 206,
    headers: {
      'Content-Type': response.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Length': String(body.size),
      'Content-Range': 'bytes ' + start + '-' + end + '/' + blob.size,
      'Accept-Ranges': 'bytes',
    },
  })
}
self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = req.url === base ? new URL('index.html', base).href : req.url
  if (!files.has(url)) return
  event.respondWith(
    (async () => {
      let cached
      try {
        cached = await (await caches.open(name)).match(url)
      } catch {}
      // Check for an updated HTML document online. The cached copy can boot the
      // game when the site or network temporarily drops out.
      if (req.mode === 'navigate') {
        try {
          const network = await fetch(req)
          if (network.ok) return network
        } catch {}
      }
      if (!cached) return fetch(req)
      const header = req.headers.get('Range')
      return header ? (await range(cached, header)) || fetch(req) : cached
    })(),
  )
})
