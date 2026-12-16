const { chromium } = require('playwright')
const server = require('../tools/serve.cjs')()
const fs = require('node:fs')
async function run(original) {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const dev = await page.context().newCDPSession(page)
    const root = await browser.newBrowserCDPSession()
    await dev.send('Performance.enable')
    await page.route('https://**', (r) => r.fulfill({ body: '', status: 200 }))
    await page.addInitScript(() => {
      for (const [k, v] of Object.entries({
        rollCount: 1000,
        autoRollPermanentUnlocked: true,
        cutsceneSkipRarityThreshold: 50000000000,
        audioVolume: 0,
      }))
        localStorage.setItem(k, JSON.stringify(v))
    })
    const start = Date.now()
    await page.goto('http://127.0.0.1:' + server.address().port + (original ? '/baseline/' : '/'), {
      waitUntil: 'domcontentloaded',
    })
    const startButton = page.locator(original ? '#startButton' : '[data-do=play]')
    await startButton.waitFor({ state: 'visible' })
    await startButton.evaluate((el) => el.click())
    await page.waitForFunction(
      (old) => {
        const el = document.querySelector(old ? '#rollButton' : '#roll')
        return el && el.offsetWidth > 0 && !el.disabled
      },
      original,
      { timeout: 90000 },
    )
    const ready = Date.now() - start
    const math = await page.evaluate(async (old) => {
      const rng = old ? null : await import('./game/rng.js')
      const table = rng?.compile(0)
      const draw = old ? () => selectTitle(rollRarity()) : () => rng.sample(table, 1000)
      let n = 0
      for (let i = 0; i < 200; i++) draw()
      const start = performance.now()
      do {
        for (let i = 0; i < 100; i++) draw()
        n += 100
      } while (performance.now() - start < 3000)
      return Math.round((1000 * n) / (performance.now() - start))
    }, original)
    async function snap() {
      await dev.send('HeapProfiler.collectGarbage')
      const proc = (await root.send('SystemInfo.getProcessInfo')).processInfo
      const metrics = Object.fromEntries(
        (await dev.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]),
      )
      return {
        cpu: proc.reduce((n, x) => n + x.cpuTime, 0),
        heap: metrics.JSHeapUsedSize,
        dom: metrics.Nodes,
      }
    }
    await page.evaluate((old) => {
      let prev
      window.framesMs = []
      function frame(t) {
        if (prev) window.framesMs.push(t - prev)
        prev = t
        requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
      document.querySelector(old ? '#autoRollButton' : '#auto').click()
    }, original)
    const a = await snap(),
      t = Date.now()
    await page.waitForTimeout(Number(process.env.SECONDS_BENCH || 60) * 1000)
    const b = await snap(),
      ms = Date.now() - t
    const perf = await page.evaluate((old) => {
      const arr = window.framesMs.sort((a, b) => a - b)
      const value = (p) => +arr[Math.floor(p * arr.length)].toFixed(2)
      const rolls = old
        ? Number(localStorage.getItem('rollCount'))
        : Number(document.querySelector('#hud b').textContent.replaceAll(',', ''))
      return {
        rolls: rolls - 1000,
        frames: arr.length,
        p50: value(0.5),
        p95: value(0.95),
        p99: value(0.99),
        resources: performance.getEntriesByType('resource').length,
      }
    }, original)
    return {
      build: original ? '1.5' : '2.0',
      browser: browser.version(),
      ready,
      math,
      ms,
      a,
      b,
      cpuCorePercent: +(((b.cpu - a.cpu) * 100000) / ms).toFixed(2),
      ...perf,
      errors: [...new Set(errors)].slice(0, 6),
    }
  } finally {
    await browser.close()
  }
}
;(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  for (const original of process.env.NEW_ONLY ? [false] : [true, false]) {
    const result = await run(original)
    console.log(result)
    fs.mkdirSync('.audit', { recursive: true })
    fs.writeFileSync('.audit/bench-' + result.build + '.json', JSON.stringify(result, null, 2))
  }
})()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => server.close())
