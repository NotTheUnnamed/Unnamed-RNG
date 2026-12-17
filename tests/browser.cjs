const assert = require('node:assert/strict')
const fs = require('node:fs')
const http = require('node:http')
const { chromium } = require('playwright')
const full = !!process.env.FULL_ASSETS
const fixture = require('../tools/serve.cjs')({ fixture: !full })
const server = http.createServer((req, res) => {
  if (req.url.endsWith('/operator-auth.js') && !full) {
    res.writeHead(200, { 'Content-Type': 'text/javascript' })
    return res.end("export const verifySecret=(step,value)=>value==='test-'+step")
  }
  if (req.url === '/api/creator') {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    return res.end(
      JSON.stringify({
        id: '611204110955446301',
        username: 'not.unnamed',
        avatar: 'a_' + '1'.repeat(32),
        banner: 'a_' + '2'.repeat(32),
        avatar_decoration_data: { asset: 'a_' + '3'.repeat(32) },
      }),
    )
  }
  fixture.emit('request', req, res)
})
async function test() {
  fs.mkdirSync('.audit', { recursive: true })
  const b = await chromium.launch(),
    p = await b.newPage({ viewport: { width: 1280, height: 800 } })
  const url = 'http://127.0.0.1:' + server.address().port + '/',
    errors = []
  const click = (sel) => p.locator(sel).first().click()
  const tab = (id) => click('#nav [data-id="' + id + '"]')
  const shot = async (name) => {
    await p.waitForTimeout(330)
    await p.screenshot({ path: '.audit/' + name + '.png' })
    const bad = await p.evaluate(() =>
      [
        ...document.querySelectorAll(
          '#page,footer,.brew,.questBoard,.seasonBoard,.rail-button,.options,.badgeBoard,#modal',
        ),
      ]
        .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2)
        .map((e) => e.id || e.className),
    )
    if (bad.length) console.log('overflow', name, bad)
  }
  p.setDefaultTimeout(6500)
  p.on('pageerror', (e) => {
    console.log(e)
    errors.push(e.message)
  })
  p.on('console', (m) => {
    if (m.type() === 'warning') console.log(m.text())
  })
  try {
    await p.route('https://cdn.jsdelivr.net/**', (r) => r.abort())
    await p.route('https://cdn.discordapp.com/**', (r) =>
      r.fulfill({ path: 'art/emblem.webp', contentType: 'image/webp' }),
    )
    await p.addInitScript(() => {
      window.sounds = []
      window.Audio = class extends Audio {
        constructor() {
          super()
          window.sounds.push(this)
        }
      }
    })
    await p.goto(url + 'art/star.svg')
    await p.evaluate(async () => {
      const { Store } = await import('/game/storage.js')
      const store = new Store(),
        state = await store.open({}, Date.now())
      state.rolls = 1020
      state.crates = 2
      state.potions = { luckyPotion: 1010, speedPotion: 15 }
      state.pass.xp = 60000
      for (const id of [
        'luckyPotion',
        'fortunePotion2',
        'speedPotion',
        'fortuneSpoid2',
        'hastePotion1',
        'hastePotion2',
        'fortunePotion1',
      ])
        state.effects[id] = { end: state.clock + 3600000, uses: 0 }
      const { groups } = await import('/game/catalog.js')
      const t = groups.get('orbBgImg').entries[0]
      state.owned[t.id] = 1
      state.discoveries[t.id] = { roll: 1000, time: state.clock, luck: 1 }
      await store.write(state, [], { fresh: true })
      store.db.close()
    })
    await p.goto(url)
    assert.equal(await p.locator('#warning button').count(), 1)
    await click('#loadStart')
    await p.waitForSelector('[data-do=play]', { timeout: 60000 })
    await click('[data-do=play]')
    await p.locator('.buffIcon').first().hover()
    await shot('dock')
    assert.equal(await p.locator('.buffIcon').count(), 5)
    assert.match(await p.locator('#buffTip').textContent(), /Luck/)
    await click('.moreBuffs')
    assert.equal(await p.locator('.buffIcon').count(), 7)
    await click('.moreBuffs')
    await tab('titles')
    await click('[data-do=copyEquip]')
    await p.waitForFunction(() =>
      sounds.some((a) => a.dataset.name === 'orb' && !a.paused && a.currentTime > 0.1),
    )
    await click('.storageTools [role=combobox]')
    await click('[role=option]:text-is("Class")')
    assert.equal(await p.locator('#stockSort').inputValue(), 'Class')
    await shot('storage')
    await tab('pass')
    const rail = p.locator('.rail-scroll')
    await rail.hover()
    const x = await rail.evaluate((e) => e.scrollLeft)
    await p.mouse.wheel(0, 350)
    await shot('pass')
    assert.ok((await rail.evaluate((e) => e.scrollLeft)) > x)
    await tab('settings')
    await click('[data-id=Audio]')
    await p.locator('[data-set=music]').fill('0')
    await p.waitForFunction(() => sounds.find((a) => a.dataset.name === 'orb').paused)
    await p.locator('[data-set=music]').fill('68')
    await p.waitForFunction(() => !sounds.find((a) => a.dataset.name === 'orb').paused)
    await shot('audio')
    await click('[data-id=Graphics]')
    await click('.options [role=combobox]')
    await shot('graphics')
    await p.keyboard.press('End')
    await p.keyboard.press('Enter')
    assert.equal(await p.locator('[data-set=quality]').inputValue(), '3')
    await tab('stats')
    await click('[data-id=Achievements]')
    await shot('badges')
    await click('[data-do=badgeClaim]')
    await p.waitForSelector('[data-do=badgeClaim]:disabled')
    await p.fill('#badgeSearch', 'vault')
    await click('.badgeRow')
    assert.match(await p.locator('#badgeDetail').innerText(), /Vault/i)
    await p.fill('#badgeSearch', '')
    await tab('quests')
    await shot('quests')
    await click('.questBonus button')
    await shot('odds')
    await click('[data-do=openCrate]')
    await p.waitForSelector('.winner')
    await shot('win')
    assert.ok(
      await p.evaluate(() => {
        const mid = (sel) => {
          const r = document.querySelector(sel).getBoundingClientRect()
          return r.x + r.width / 2
        }
        return Math.abs(mid('.reel') - mid('.winner')) < 2
      }),
    )
    await click('[data-do=close]')
    await tab('potions')
    await shot('potions')
    await click('[data-do=potion][data-id=luckyPotion]')
    await shot('potion')
    await click('[data-do=close]')
    await click('#by')
    await shot('creator')
    await p.waitForSelector('canvas.deco')
    await click('[data-do=close]')
    await tab('roll')
    if (!full) {
      await click('#consoleButton')
      async function command(text, match) {
        await p.fill('#terminalInput', text)
        await p.press('#terminalInput', 'Enter')
        await p.waitForFunction(
          (m) => document.querySelector('.terminal-feedback').textContent.includes(m),
          match,
        )
      }
      await command('admin', 'legacy code')
      await command('test-code', 'Code accepted')
      await command('test-password', 'Live admin ready')
      await command('setRolls 4096', '4,096')
      assert.match(await p.locator('#hud').textContent(), /4,096/)
      await command('givePotion "Lucky Potion" 20', '×20')
      await command('giveTitle "Common" "Natural" 2', 'Natural ×2')
      await command('removeBuff luckyPotion forever', 'effect updated')
      await p.waitForSelector('.buffIcon[data-id=luckyPotion]', { state: 'detached' })
      await command('forceRollTitle "Common" "Good"', 'Next roll')
      await p.keyboard.press('Escape')
      await click('#roll')
      await p.waitForSelector('#stage h2 strong:text-is("Good")')
      await p.waitForFunction(() =>
        sounds.some((a) => a.dataset.name === 'legacy-common' && a.loop && !a.paused),
      )

      await tab('settings')
      await click('[data-id=Cutscenes]')
      await p.locator('[data-set=threshold]').fill('0')
      await tab('roll')
      const forceRoll = async (id) => {
        await click('#consoleButton')
        await command('forceRollTitle ' + id, 'Next roll')
        await p.keyboard.press('Escape')
        await click('#roll')
      }
      await forceRoll('commonBgImg')
      await p.waitForSelector('#movie')
      const playing = await p.waitForFunction(() =>
        sounds.find(
          (a) => a.dataset.name === 'legacy-common' && !a.paused && !a.seeking && a.currentTime > 0,
        ),
      )
      const position = await playing.evaluate((a) => a.currentTime)
      await p.waitForSelector('#movie', { state: 'hidden' })
      assert.ok(
        await playing.evaluate((a, start) => a.loop && !a.paused && a.currentTime > start, position),
      )

      await forceRoll('expBgImg')
      await p.waitForSelector('#movie')
      assert.equal(await p.evaluate(() => sounds.some((a) => a.dataset.name === 'exp')), false)
      await click('#movie button')
      await p.waitForFunction(() =>
        sounds.some((a) => a.dataset.name === 'exp' && a.loop && !a.paused && a.currentTime > 0.2),
      )

      await tab('settings')
      await click('[data-id=Gameplay]')
      await p.locator('[data-set=skip]').fill('1000')
      await tab('roll')
      await forceRoll('epicBgImg')
      await p.waitForSelector('#stage h2 strong:text-is("Mythic")')
      assert.equal(await p.locator('#movie').isVisible(), false)
      assert.ok(
        await p.evaluate(() => sounds.some((a) => a.dataset.name === 'exp' && !a.paused)),
      )
      await tab('titles')
      await p.waitForSelector('.copyTile:has-text("Equipped"):has-text("1106")')
      await tab('settings')
      await click('[data-id=Cutscenes]')
      await p.locator('[data-set=cinema]').uncheck()
      await tab('roll')
      await forceRoll('griBgImg')
      await p.waitForFunction(() =>
        sounds.some((a) => a.dataset.name === 'gri' && a.loop && !a.paused && a.currentTime > 0.2),
      )
      assert.equal(await p.locator('#movie').isVisible(), false)

      await click('#consoleButton')
      await command('logout', 'Logged out')
      await p.keyboard.press('Escape')
      await tab('titles')
      await p.waitForSelector('.copyTile:nth-child(3)')
      await tab('roll')
    }
    await p.setViewportSize({ width: 390, height: 844 })
    await shot('mobileRoll')
    for (const name of ['pass', 'quests', 'stats', 'settings', 'potions', 'titles']) {
      await tab(name)
      if (name === 'settings') await click('[data-id=Audio]')
      await shot('mobile' + name)
    }
    await click('[data-id=Collection]')
    await click('.filter [role=combobox]')
    await shot('mobileCollection')
    await p.keyboard.press('Escape')
    await p.setViewportSize({ width: 844, height: 390 })
    await tab('settings')
    await tab('stats')
    await p.setViewportSize({ width: 390, height: 844 })
    if (full) {
      await p.context().setOffline(true)
      const range = await p.evaluate(async () => {
        const r = await fetch('art/music/orb.mp3', { headers: { Range: 'bytes=120-139' } })
        return [r.status, (await r.arrayBuffer()).byteLength]
      })
      assert.deepEqual(range, [206, 20])
    }
    await p.reload()
    if (!full) {
      await p.evaluate(() => {
        navigator.serviceWorker.register = () => new Promise(() => {})
      })
    }
    await click('#loadStart')
    if (!full) {
      await p.getByRole('button', {
        name: "Press this to skip loading assets if the loading breaks or you're inpatient.",
        exact: true,
      }).click()
    }
    await p.waitForSelector('[data-do=play]')
    await p.waitForFunction(
      (name) => sounds.some((a) => a.dataset.name === name && !a.paused && a.currentTime > 0.2),
      full ? 'orb' : 'gri',
    )
    await click('[data-do=play]')
    await tab('potions')
    assert.match(await p.locator('#crateCount').textContent(), /1/)
    await tab('stats')
    await click('[data-id=Achievements]')
    await p.waitForSelector('.badgeRow.taken')
    if (full) {
      await p.waitForFunction(() =>
        sounds.some((a) => a.dataset.name === 'orb' && !a.paused && a.currentTime > 0.2),
      )
      console.log('Full cache, offline range, reload and offline audio passed')
    }
    assert.deepEqual(errors, [])
    console.log('Browser checks passed')
  } catch (e) {
    console.log((await p.locator('body').innerText()).slice(0, 600))
    await shot('failure')
    throw e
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
