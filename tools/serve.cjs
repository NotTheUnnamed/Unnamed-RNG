const http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path')
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webm': 'video/webm',
}
function server() {
  return http.createServer((req, res) => {
    let requestPath
    try {
      requestPath = decodeURIComponent(req.url.split('?')[0])
    } catch {
      return res.writeHead(400).end()
    }
    const name = requestPath.replace(/^\/(Unnamed-RNG\/)?/, '') || 'index.html'
    if (name === 'api/creator' || name === 'api/discord') {
      res.status = (status) => {
        res.statusCode = status
        return res
      }
      res.json = (body) => {
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(body))
      }
      if (name === 'api/discord' && req.method === 'POST') {
        const chunks = []
        req.on('data', chunk => chunks.push(chunk))
        req.on('end', async () => {
          try {
            const body = Buffer.concat(chunks)
            req.body = req.headers['content-type'] === 'application/octet-stream' ? body : JSON.parse(body)
            const { default: handler } = await import('../backend/api/discord.js')
            await handler(req, res)
          } catch { res.status(400).end() }
        })
        return
      }
      return import(name === 'api/discord' ? '../backend/api/discord.js' : '../api/creator.js')
        .then(({ default: handler }) => handler(req, res))
        .catch(() => res.status(503).end())
    }
    const ext = path.extname(name)
    if (
      !types[ext] ||
      name.includes('..') ||
      name.startsWith('.') ||
      (!name.startsWith('art/') &&
        !name.startsWith('game/') &&
        name !== 'index.html' &&
        name !== 'sw.js') ||
      name.includes('\\') ||
      name.startsWith('/') ||
      name.includes(':')
    )
      return res.writeHead(404).end()
    try {
      const data = fs.readFileSync(name)
      // Match the service worker's seekable audio when testing without the cache.
      const range = ext === '.mp3' && /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '')
      if (range) {
        const start = Number(range[1])
        const end = range[2] ? Math.min(Number(range[2]), data.length - 1) : data.length - 1
        if (start > end)
          return res.writeHead(416, { 'Content-Range': 'bytes */' + data.length }).end()
        res.writeHead(206, {
          'Content-Type': types[ext],
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1,
          'Content-Range': 'bytes ' + start + '-' + end + '/' + data.length,
        })
        return res.end(data.subarray(start, end + 1))
      }
      res.writeHead(200, { 'Content-Type': types[ext], 'Content-Length': data.length })
      res.end(data)
    } catch {
      res.writeHead(404).end()
    }
  })
}
module.exports = server
if (require.main === module)
  server().listen(4173, '127.0.0.1', () => console.log('http://127.0.0.1:4173/'))
