const http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path')
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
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
    if (name === 'api/creator') {
      res.status = (status) => {
        res.statusCode = status
        return res
      }
      res.json = (body) => {
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(body))
      }
      return import('../api/creator.js')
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
