import { entries, revision } from './asset-manifest.js'
export const cacheName = 'unnamed-rng-assets-' + revision

export async function preload(report, signal) {
  if (!('caches' in globalThis) || !navigator.serviceWorker)
    throw Error('Full preloading needs a secure browser with storage enabled.')
  const registration = await navigator.serviceWorker.register('sw.js?boot=11', {
    type: 'module',
    updateViaCache: 'none',
  })
  const ready = navigator.serviceWorker.ready
  const timeout = AbortSignal.timeout(10000)
  await Promise.race([
    ready,
    new Promise((_, reject) =>
      timeout.addEventListener('abort', () => reject(Error('The asset cache could not start.'))),
    ),
  ])
  if (!registration.active) throw Error('The asset cache is unavailable.')
  const cache = await caches.open(cacheName)
  const total = entries.reduce((n, [, size]) => n + size, 0)
  if (navigator.storage?.estimate) {
    const { quota, usage } = await navigator.storage.estimate().catch(() => ({}))
    // Stop early if this browser cannot hold even the largest asset.
    if (quota && quota - (usage || 0) < 5_000_000 && !(await cache.match('art/menu-nebula.webp')))
      throw Error('This browser does not have enough storage for the asset cache.')
  }
  let index = 0,
    complete = 0,
    bytes = 0,
    last = 0
  const groups = [
    ['game/', 'Starting game systems'],
    ['/cards/', 'Loading title artwork'],
    ['/items/', 'Loading effects and items'],
    ['/music/', 'Loading music and cues'],
  ]
  function update(file, force = false) {
    if (!force && performance.now() - last < 100) return
    last = performance.now()
    const group = groups.find(([prefix]) => file.includes(prefix))
    report({
      loaded: bytes,
      complete,
      total,
      count: entries.length,
      phase: group?.[1] || 'Loading interface',
    })
  }
  async function lane() {
    while (index < entries.length) {
      signal.throwIfAborted()
      const [file, size] = entries[index++]
      const url = new URL(file, document.baseURI)
      if (!(await cache.match(url.href))) {
        const res = await fetch(url.href, { cache: 'no-cache', signal })
        if (!res.ok)
          throw Error('Could not preload ' + file.split('/').at(-1) + ' (' + res.status + ').')
        await cache.put(url.href, res)
      }
      bytes += size
      complete++
      update(file)
    }
  }
  await Promise.all(Array.from({ length: 7 }, lane))
  update('', true)
}
