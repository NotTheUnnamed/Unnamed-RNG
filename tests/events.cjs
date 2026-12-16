const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const fs = require('node:fs')
const server = require('../tools/serve.cjs')()
;(async () => {
  const { calendar, events, roman, seasonAt } = await import('../game/calendar.js')
  const browser = await chromium.launch()
  try {
    await new Promise((r) => server.listen(0, '127.0.0.1', r))
    fs.mkdirSync('.audit', { recursive: true })
    const origin = 'http://127.0.0.1:' + server.address().port
    const errors = []
    for (const e of events) {
      const time = Date.UTC(2032, e.m - 1, e.d, 12)
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
      page.setDefaultTimeout(6000)
      page.on('pageerror', (x) => errors.push(x.message))
      page.on('response', (r) => {
        if (r.status() >= 400) errors.push([r.url(), r.status()])
      })
      await page.route('https://cdn.jsdelivr.net/**', (r) =>
        r.fulfill({ contentType: 'text/css', body: '' }),
      )
      await page.route('**/art/star.svg?time', (r) =>
        r.fulfill({ headers: { Date: new Date(time).toUTCString() }, body: 'test' }),
      )
      await page.goto(origin)
      await page.waitForSelector('[data-do=play]:visible')
      await page.waitForFunction(
        (name) => document.querySelector('#active').textContent.includes(name),
        e.name,
      )
      assert.equal(await page.locator('#active span').count(), calendar(time).active.length)
      await page.waitForFunction(
        (season) => document.querySelector('#seasonLabel').textContent === season,
        'Season ' + roman(seasonAt(time).number),
      )
      const dialog = page.locator('#modal[open]')
      if (await dialog.count()) await page.click('[data-do=close]')
      await page.click('footer .version')
      assert.equal(await page.locator('details').count(), 7)
      await page.click('[data-do=close]')
      await page.click('[data-do=play]')
      await page.click('#roll')
      await page.waitForFunction(() => document.querySelector('#hud b')?.textContent === '1')
      assert.ok(
        (await page.locator('footer').innerText()).includes(calendar(time).focus.name + ' ends in'),
      )
      for (const width of [320, 390, 768, 1110, 1280, 1440]) {
        await page.setViewportSize({ width, height: 820 })
        const layout = await page.evaluate(() => {
          const items = ['#brand', '#nav', '.tools', '#active'].map((key) =>
            document.querySelector(key).getBoundingClientRect(),
          )
          const [brand, nav, tools, active] = items
          return (
            active.height > 0 &&
            brand.right <= tools.left &&
            tools.right <= innerWidth + 1 &&
            (nav.top >= tools.bottom || nav.right <= tools.left + 1)
          )
        })
        assert.ok(layout, e.name + ' header ' + width)
      }
      await page.click('#nav [data-id=settings]')
      await page.click('[data-id=Events]')
      await page.click('[data-set=decorations]')
      await page.waitForFunction(() => document.body.style.getPropertyValue('--accent') === '#c5b4ff')
      assert.equal(await page.locator('#active span').count(), calendar(time).active.length)
      await page.close()
      console.log(e.name, 'calendar, gameplay, theme and header passed')
    }
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => server.close())
