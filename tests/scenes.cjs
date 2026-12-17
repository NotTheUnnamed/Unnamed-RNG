const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const fs = require('node:fs')
const server = require('../tools/serve.cjs')()
async function test() {
  const b = await chromium.launch()
  fs.mkdirSync('.audit', { recursive: true })
  try {
    const p = await b.newPage({ viewport: { width: 820, height: 460 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto('http://127.0.0.1:' + server.address().port + '/tools/preview.html')
    await p.waitForFunction(() => !!window.studio)
    const counts = await p.evaluate(async () => {
      const { sceneSpec } = await import('/game/cinema.js')
      const { beats } = await import('/game/music.js')
      const all = [...studio.titles.values()]
      const scenes = all.map((t) => sceneSpec(t))
      return {
        count: scenes.length,
        missing: scenes.filter((s) => !beats[s.music] || !beats[s.cue] || !(s.duration > 0)).length,
      }
    })
    assert.equal(counts.missing, 0)
    console.log(counts)
    const shots = [
      'common',
      'unstoppable',
      'shad',
      'orb',
      'unknown',
      'exp',
      'blind',
      'destit',
      'msfu',
      'shenvii',
      'veil',
      'iri',
      'abo',
      'craze',
      'glitched',
      'equinox',
      'polarr',
      'zeefir',
      'seasoned',
    ]
    for (const name of shots) {
      const duration = await p.evaluate(async (key) => {
        const { cinema, groups } = studio
        cinema.finish()
        const r = groups.get(key + 'BgImg') || groups.get(key)
        cinema.enqueue(r.entries[0])
        cancelAnimationFrame(cinema.animation)
        clearTimeout(cinema.timer)
        await Promise.all([cinema.poster.decode(), cinema.icon.decode()])
        cinema.frame(cinema.start + cinema.duration * cinema.spec.reveal * 0.82)
        cancelAnimationFrame(cinema.animation)
        return cinema.duration
      }, name)
      if (name === 'equinox') assert.equal(duration, 14000)
      await p.screenshot({ path: '.audit/scene-' + name + '.png', animations: 'disabled' })
      if (['orb', 'exp', 'equinox', 'polarr', 'seasoned'].includes(name)) {
        await p.evaluate(() => {
          const { cinema } = studio
          cinema.frame(cinema.start + cinema.duration * 0.79)
          cancelAnimationFrame(cinema.animation)
        })
        await p.screenshot({ path: '.audit/reveal-' + name + '.png', animations: 'disabled' })
      }
    }
    await p.evaluate(() => studio.cinema.finish())
    await p.locator('#play').click()
    await p.waitForFunction(
      () => !studio.audio.channels.scene.paused && studio.audio.channels.scene.currentTime > 0,
    )
    await p.keyboard.press('Escape')
    await p.waitForSelector('#movie', { state: 'hidden' })
    await p.evaluate(() => {
      const { cinema, groups, audio } = studio
      audio.equipped = 'exp'
      cinema.enqueue(groups.get('expBgImg').entries[0], true)
      cancelAnimationFrame(cinema.animation)
      cinema.frame(cinema.start + cinema.duration * 0.85)
      cancelAnimationFrame(cinema.animation)
    })
    const song = await p.waitForFunction(() => {
      const a = studio.audio.channels.reveal
      return a.dataset.name === 'exp' && !a.paused && a.currentTime > 0.3 && a
    })
    const position = await song.evaluate((a) => a.currentTime)
    await p.keyboard.press('Escape')
    await p.waitForSelector('#movie', { state: 'hidden' })
    assert.ok(
      await song.evaluate(
        (a, start) => a === studio.audio.channels.music && !a.paused && a.currentTime >= start,
        position,
      ),
    )
    await p.evaluate(() => {
      const { cinema, groups, audio } = studio
      cinema.enqueue(groups.get('commonBgImg').entries[0], true)
      audio.equipped = 'orb'
      cinema.finish()
    })
    await p.waitForFunction(() => {
      const a = studio.audio.channels.music
      return a.dataset.name === 'orb' && !a.paused && a.currentTime > 0.2
    })
    assert.deepEqual(errors, [])
    console.log('Scene checks passed')
  } finally {
    await b.close()
  }
}
server.listen(0, '127.0.0.1', () =>
  test()
    .catch((e) => {
      console.error(e)
      process.exitCode = 1
    })
    .finally(() => server.close()),
)
