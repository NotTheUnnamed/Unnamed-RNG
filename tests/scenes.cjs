const { chromium } = require('playwright')
const server = require('../tools/serve.cjs')()
const fs = require('node:fs')
;(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    page.on('pageerror', (e) => console.error(e.message))
    await page.goto('http://127.0.0.1:' + server.address().port + '/tools/preview.html')
    await page.waitForFunction(() => window.studio)
    await page.evaluate(() => document.fonts.ready)
    const records = []
    for (const [width, height, calm] of [
      [1280, 720, false],
      [390, 844, false],
      [844, 390, true],
    ]) {
      await page.setViewportSize({ width, height })
      const result = await page.evaluate(async (calm) => {
        const { cinema: c, audio, titles, o } = studio,
          failures = [],
          sounds = new Set()
        let count = 0
        const calls = []
        audio.play = (ch, key) => {
          if (key) {
            calls.push(ch + '/' + key)
            sounds.add(key)
          }
        }
        o.reduced = calm
        for (const t of titles.values()) {
          calls.length = 0
          c.enqueue(t)
          const step = (p) => {
            cancelAnimationFrame(c.animation)
            c.frame(c.start + p * c.duration)
          }
          try {
            await Promise.all([c.poster.decode(), c.icon.decode()])
            if (!c.el.open || !calls.includes('scene/' + c.spec.cue)) throw Error('start')
            if (c.duration !== (calm ? 1650 : c.spec.duration)) throw Error('duration')
            for (const p of [0.1, 0.29, c.spec.reveal - 0.025]) step(p)
            if (!calm && +c.text.style.opacity) throw Error('early reveal')
            for (const p of [c.spec.reveal + 0.025, 0.7, 0.8]) step(p)
            const txt = c.text.textContent
            if (
              !t.r.pass &&
              (!txt.includes(t.name === t.r.type ? t.r.name : t.name) || !txt.includes(t.r.label))
            )
              throw Error('text')
            if (t.r.pass && !c.text.querySelector('img[alt*=Seasoned]')) throw Error('exclusive')
            if (
              (!calls.includes('reveal/' + (t.r.music || 'mainEvent2')) && c.spec.cue !== t.r.music) ||
              Number(c.text.style.opacity) < 0.8
            )
              throw Error('reveal')
            const box = c.text.getBoundingClientRect()
            if (box.height > innerHeight || box.width > innerWidth || c.text.scrollWidth > innerWidth)
              throw Error('overflow')
            step(0.97)
            if (!calm && Number(c.text.style.opacity) > 0.5) throw Error('fade')
            if (calm && Number(c.text.style.opacity) !== 1) throw Error('calm motion')
            step(1)
            if (c.el.open || c.current || c.queue.size || c.poster || c.canvas.width !== 1 || audio.busy)
              throw Error('cleanup')
            count++
          } catch (e) {
            failures.push([t.id, e.message])
            c.clear()
          }
        }
        const [a, b, d] = [...titles.values()]
        c.enqueue(a)
        c.enqueue(b)
        c.enqueue(d)
        c.enqueue(d)
        if (c.queue.size !== 2) failures.push('dedup')
        c.finish()
        if (c.current !== b) failures.push('order')
        c.clear()
        return { count, failures, sounds: [...sounds] }
      }, calm)
      console.log({
        width,
        calm,
        count: result.count,
        failures: result.failures.slice(0, 6),
        sounds: result.sounds.length,
      })
      records.push({ width, height, calm, ...result })
    }
    const broken = await page.evaluate(
      async (keys) => {
        const bad = []
        const source = [...new Set(keys)]
        async function check() {
          const player = new Audio()
          player.preload = 'auto'
          player.muted = true
          while (source.length) {
            const name = source.pop()
            const ok = await new Promise((resolve) => {
              player.onloadedmetadata = () =>
                player.play().then(
                  () => resolve(Number.isFinite(player.duration) && player.duration > 0),
                  () => resolve(false),
                )
              player.onerror = () => resolve(false)
              player.src = 'art/music/' + name + '.mp3'
            })
            player.pause()
            if (!ok) bad.push(name)
          }
          player.removeAttribute('src')
          player.load()
        }
        await Promise.all([check(), check(), check()])
        return bad
      },
      fs.readdirSync('art/music').map((x) => x.slice(0, -4)),
    )
    console.log('Audio playback failures:', broken)
    if (broken.length || records.some((r) => r.failures.length)) process.exitCode = 1
  } finally {
    await browser.close()
  }
})()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => server.close())
