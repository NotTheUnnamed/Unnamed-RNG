const { chromium, firefox, webkit } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const server = require('../tools/serve.cjs')()
let url
async function check(browserName, engine, full) {
  const browser = await engine.launch()
  const errors = []
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    await context.route('https://cdn.jsdelivr.net/**', (route) =>
      route.fulfill({ contentType: 'text/css', body: '' }),
    )
    const page = await context.newPage()
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) errors.push(m.text().slice(0, 200))
    })
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push([r.url(), r.status()])
    })
    page.on('requestfailed', (r) => {
      if (!r.url().endsWith('.mp3')) errors.push([r.url(), r.failure()])
    })
    page.setDefaultTimeout(8000)
    const click = (selector) =>
      page
        .locator(selector + ':visible')
        .first()
        .click()
    const action = (k, id) => click('[data-do="' + k + '"]' + (id ? '[data-id="' + id + '"]' : ''))
    const tab = (k) => click('#nav [data-id="' + k + '"]')
    const ready = () => page.waitForSelector('[data-do=play]:visible')
    const snapshot = () =>
      page.evaluate(async () => {
        const db = await new Promise((resolve) => {
          const req = indexedDB.open('unnamed-rng-v2')
          req.onsuccess = () => resolve(req.result)
        })
        const value = await new Promise((resolve) => {
          const req = db.transaction('saves').objectStore('saves').get('current')
          req.onsuccess = () => resolve(req.result)
        })
        db.close()
        return JSON.parse(JSON.parse(value).payload)
      })
    await page.addInitScript(() => {
      localStorage.setItem('rollCount', '1011')
      localStorage.setItem(
        'inventory',
        JSON.stringify([{ rarityClass: 'rareBgImg', title: 'Radiant', rolledAt: 7 }]),
      )
      localStorage.setItem('craftedPotions', JSON.stringify({ luckyPotion: 5, speedPotion: 5 }))
      localStorage.setItem('audioVolume', '0')
      localStorage.setItem('cutsceneSkipRarityThreshold', '50000000000')
    })
    await page.goto(url)
    await ready()
    await action('play')
    await click('#roll')
    await page.waitForFunction(() => document.querySelector('#hud b')?.textContent === '1,012')
    await tab('titles')
    await page.fill('#search', 'Radiant')
    await action('title', 'rareBgImg:Radiant')
    await action('favorite')
    await page.waitForSelector('.title-tile .fa-star')
    await action('title', 'rareBgImg:Radiant')
    await action('equip')
    await page.waitForSelector('.title-tile .fa-check')
    await tab('potions')
    await action('quick', 'luckyPotion')
    await page.waitForSelector('#activeBuffs button')
    await action('pause')
    await page.waitForSelector('text=Resume boosts')
    await action('pause')
    await action('potions', 'Legacy bundles')
    await action('pack', 'potionTransactionStarter')
    await action('bundle')
    await page.waitForSelector('.retired')
    assert.equal((await snapshot()).potions.luckyPotion, 1004)
    await tab('roll')
    await action('auto')
    await action('unlock')
    await page.waitForSelector('#auto .fa-toggle-off')
    await action('auto')
    await tab('stats')
    await page.waitForTimeout(1250)
    await tab('roll')
    await action('auto')
    await page.waitForSelector('#auto .fa-toggle-off')
    assert.ok((await snapshot()).rolls >= 1014)
    await tab('pass')
    await action('jump', '200')
    await action('preview', '200')
    assert.ok((await page.locator('#modal').innerText()).includes("Unnamed's Pass Exclusive"))
    await action('close')
    await tab('settings')
    await action('category', 'Accessibility')
    await click('[data-set=reduced]')
    await page.waitForSelector('body.reduced')
    await action('category', 'Data / Save')
    await action('backup')
    await page.waitForSelector('text=Backup saved on this device')
    await action('export')
    const before = await snapshot()
    if (full) {
      const another = await context.newPage()
      await another.goto(url)
      await another.waitForSelector('#retry:visible', { timeout: 8000 })
      assert.match(await another.locator('#status').innerText(), /another tab/)
      await another.close()
    }
    await page.reload()
    await ready()
    assert.deepEqual((await snapshot()).bundles, ['potionTransactionStarter'])
    assert.equal((await snapshot()).equipped, 'rareBgImg:Radiant')
    if (full) {
      await page.evaluate(async () => {
        const db = await new Promise((resolve) => {
          const req = indexedDB.open('unnamed-rng-v2')
          req.onsuccess = () => resolve(req.result)
        })
        const tx = db.transaction('saves', 'readwrite')
        tx.objectStore('saves').put('corrupted', 'current')
        await new Promise((resolve) => (tx.oncomplete = resolve))
        db.close()
      })
      await page.reload()
      await page.waitForSelector('#modal[open]')
      assert.match(await page.locator('#modal').innerText(), /recovered/)
      await action('close')
      assert.equal((await snapshot()).rolls, before.rolls)
      await action('tab', 'settings')
      await action('category', 'Data / Save')
      const { encode } = await import('../game/save.js')
      const { xpFor } = await import('../game/pass.js')
      const payload = await snapshot()
      payload.pass.xp = xpFor(201)
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), action('import')])
      await chooser.setFiles({
        name: 'save.json',
        mimeType: 'application/json',
        buffer: Buffer.from(await encode(payload)),
      })
      await click('#confirm')
      await page.waitForSelector('text=Save restored. Auto Roll is paused.')
      await tab('pass')
      await click('[data-do=claimAll]')
      await page.waitForSelector('#movie[open]')
      await click('#movie button')
      assert.equal((await snapshot()).owned['seasoned:Seasoned'], 1)
      await tab('pass')
      assert.ok(await page.isDisabled('[data-do=claimAll]'))
      await tab('settings')
      await action('category', 'Data / Save')
      await action('restore')
      await click('#confirm')
      await page.waitForTimeout(350)
      assert.equal((await snapshot()).owned['seasoned:Seasoned'], 1)
      assert.equal((await snapshot()).pass.claimed, 201)
      await action('category', 'General')
      await action('menu')
      await click('#by')
      await page.waitForSelector('.avatar')
      await action('close')
      await click('footer .version')
      assert.equal(await page.locator('#modal details').count(), 7)
      await action('close')
      await action('play')
      const widths = [
        [320, 568],
        [390, 844],
        [768, 1024],
        [1024, 768],
        [844, 390],
        [568, 320],
        [1366, 768],
      ]
      for (const [width, height] of widths) {
        await page.setViewportSize({ width, height })
        for (const k of ['roll', 'titles', 'potions', 'pass', 'stats', 'settings']) {
          await tab(k)
          const bad = await page.evaluate(() => {
            const items = [
              ...document.querySelectorAll(
                'header,footer,#nav,#page,.options,.filter,.controls,.heading,.passHero,.batch,.settings,.sub,.categories,.passHero+.actions',
              ),
            ]
            return items
              .filter(
                (x) =>
                  x.offsetWidth &&
                  (x.getBoundingClientRect().right > innerWidth + 2 ||
                    x.getBoundingClientRect().left < -2 ||
                    (!x.matches('.categories,.sub') && x.scrollWidth > x.clientWidth + 3)),
              )
              .map((x) => [x.id || x.className, x.scrollWidth, x.clientWidth])
          })
          if (bad.length) console.log('Overflow', width, k, bad)
          if ([390, 844].includes(width))
            await page.screenshot({ path: '.audit/' + width + '-' + k + '.png' })
        }
      }
    }
    console.log(browserName, 'completed', 'errors/warnings', errors.slice(0, 6))
    assert.equal(errors.length, 0)
  } finally {
    await browser.close()
  }
}
;(async () => {
  fs.mkdirSync('.audit', { recursive: true })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  url = 'http://127.0.0.1:' + server.address().port + '/Unnamed-RNG/'
  for (const [name, b] of Object.entries({ chromium, firefox, webkit })) {
    if (process.env.BROWSER_TEST && name !== process.env.BROWSER_TEST) continue
    try {
      await check(name, b, name === 'chromium')
    } catch (e) {
      console.error(name, e)
      process.exitCode = 1
    }
  }
})().finally(() => server.close())
