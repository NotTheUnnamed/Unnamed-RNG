const http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path')
const git = (filename) => {
  const archived = path.join('.audit', 'original', filename)
  return fs.existsSync(archived)
    ? fs.readFileSync(archived)
    : require('node:child_process').execFileSync('git', ['show', '0388a53:' + filename], {
        maxBuffer: 100000000,
      })
}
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
function server({ fixture = false } = {}) {
  return http.createServer((req, res) => {
    let requestPath
    try {
      requestPath = decodeURIComponent(req.url.split('?')[0])
    } catch {
      return res.writeHead(400).end()
    }
    let name = requestPath.replace(/^\/(Unnamed-RNG\/)?/, '') || 'index.html'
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
    const original = name.startsWith('baseline/')
    if (original) name = name.slice(9) || 'index.html'
    const ext = path.extname(name)
    if (
      !types[ext] ||
      name.includes('..') ||
      name.startsWith('.') ||
      (!name.startsWith('art/') &&
        !name.startsWith('game/') &&
        name !== 'index.html' &&
        name !== 'sw.js' &&
        name !== 'tools/preview.html' &&
        !(original && name.startsWith('files/'))) ||
      name.includes('\\') ||
      name.startsWith('/') ||
      name.includes(':')
    )
      return res.writeHead(404).end()
    try {
      if (fixture && !original && name === 'game/asset-manifest.js') {
        const files = [
          'index.html',
          'game/style.css',
          'game/boards.css',
          'game/boot.css',
          'art/logo.webp',
          'art/menu-nebula.webp',
          'art/star.svg',
          'art/emblem.webp',
          'art/music/mainEvent3.mp3',
        ]
        const entries = files.map((file) => [file, fs.statSync(file).size])
        const body = 'export const revision="test"; export const entries=' + JSON.stringify(entries)
        return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(body)
      }
      const data =
        original && (!name.startsWith('files/') || ['.js', '.css'].includes(ext) || !fs.existsSync(name))
          ? git(name)
          : fs.readFileSync(name)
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
