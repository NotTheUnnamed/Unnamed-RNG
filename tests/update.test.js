import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHash } from 'node:crypto'
import discord from '../backend/api/discord.js'
import { blank, validate } from '../game/save.js'
import { Engine } from '../game/engine.js'
import { Stock } from '../game/stock.js'
import { acquisitionTime } from '../game/workspaces.js'
import { awardDiscordTitle, OperatorLab } from '../game/operator-lab.js'
import { art, creator, playable, supporter, supporterId } from '../game/catalog.js'
import { song } from '../game/music.js'

const start = Date.UTC(2026, 11, 17, 12)
test('acquisition dates use the device timezone and the offset at acquisition', () => {
  const zone = process.env.TZ
  try {
    process.env.TZ = 'Europe/Oslo'
    assert.match(acquisitionTime(start), /13:00:00 CET$/)
    assert.match(acquisitionTime(Date.UTC(2026, 6, 1, 12)), /14:00:00 CEST$/)
    assert.match(acquisitionTime(Date.UTC(2026, 9, 25, 0, 30)), /02:30:00 CEST$/)
    assert.match(acquisitionTime(Date.UTC(2026, 9, 25, 1, 30)), /02:30:00 CET$/)
    process.env.TZ = 'Asia/Kolkata'
    assert.match(acquisitionTime(start), /17:30:00/)
    assert.equal(acquisitionTime(null), 'Date unavailable')
  } finally {
    if (zone === undefined) delete process.env.TZ
    else process.env.TZ = zone
  }
})

test('old saves keep their preferences and default to live updates and warnings', () => {
  const s = blank(start)
  delete s.settings.alwaysLoaded
  delete s.settings.warnings
  s.settings.background = false
  validate(s)
  assert.equal(s.settings.alwaysLoaded, true)
  assert.equal(s.settings.warnings, true)
  assert.equal(s.settings.background, false)
})

test('hidden Auto Roll resumes across an in-flight reveal and records each due instant', () => {
  for (const alwaysLoaded of [true, false]) {
    const s = blank(start), copies = []
    s.settings.alwaysLoaded = alwaysLoaded
    s.settings.threshold = 0
    s.auto = s.unlocked = true
    const game = new Engine(s, (_, copy) => copies.push(copy.time))
    game.action({ type: 'play' })
    game.advance(start)
    assert.ok(game.sceneLocked)
    game.action({ type: 'visibility', value: true })
    game.advance(start + 1600)
    assert.deepEqual(copies, [start, start + 505, start + 1010, start + 1515])
    game.action({ type: 'setting', id: 'background', value: false })
    game.advance(start + 12000)
    assert.equal(copies.length, 4)
    game.action({ type: 'visibility', value: false })
    game.advance(start + 12000)
    assert.equal(copies.length, 5)
    assert.equal(copies.at(-1), start + 12000)
  }
})

test('Discord rewards are unique and protected from rolls, commands and discard', async () => {
  const s = blank(start)
  const stock = new Stock(s, {})
  const game = new Engine(s, (id, copy) => stock.add(id, copy))
  const lab = new OperatorLab(game, true)
  for (const group of [creator, supporter]) {
    assert.equal(playable(group, []), false)
    assert.throws(() => lab.put(group.entries[0], 1), /Discord/)
    assert.throws(() => lab.run('forcerolltitle', [group.type]), /rolling pool/)
    assert.equal(awardDiscordTitle(game, group), group.entries[0])
    assert.equal(awardDiscordTitle(game, group), undefined)
    assert.equal(s.stock.heads[group.entries[0].id], 1)
  }
  stock.equip(null, null, false)
  await stock.flush()
  assert.equal(await stock.discard(supporterId, 0), false)
  assert.equal(s.owned[supporterId], 1)
  assert.equal(s.rolls, 0)
  assert.equal(art(supporter), 'art/cards/supporter.png')
  assert.equal(song(supporter), 'Petrichor')
  validate(s)
})

test('the status endpoint uses verified Discord IDs independently of display names and admin access', async (t) => {
  const env = process.env
  process.env = {
    ...env, DISCORD_CLIENT_SECRET: 'test-only', GAME_URL: 'https://game.example/',
    DISCORD_REDIRECT_URI: 'https://auth.example/api/discord', DISCORD_ADMINS: '',
  }
  t.after(() => { process.env = env })
  const ids = ['848614538873405480', '1001560164635258900', '855777460163444817',
    '1248988886605103222', '478866862537441291']
  const owner = '611204110955446301'
  const proof = 'x'.repeat(43)
  const challenge = createHash('sha256').update(proof).digest('base64url')
  let id
  t.mock.method(globalThis, 'fetch', async (url) => Response.json(
    url.endsWith('/token') ? { access_token: 'test-only' } : { id, username: 'qbear' },
  ))
  async function request(query, headers = {}) {
    const response = {
      headers: {},
      setHeader(k, v) { this.headers[k] = v },
      status(code) { this.code = code; return this },
      end() {},
      json(value) { this.body = value },
    }
    await discord({ url: '/api/discord?' + query, method: 'GET', headers }, response)
    return response
  }
  for (id of [...ids, owner, '111111111111111111']) {
    const login = await request('action=start&challenge=' + challenge)
    const state = new URL(login.headers.Location).searchParams.get('state')
    const result = await request('code=test&state=' + state, { cookie: login.headers['Set-Cookie'].split(';')[0] })
    const token = new URLSearchParams(new URL(result.headers.Location).hash.slice(1)).get('discord_session')
    const headers = { authorization: 'Bearer ' + token, 'x-discord-proof': proof }
    const status = await request('action=status', headers)
    assert.equal(status.code, 200)
    assert.equal(status.body.supporter, ids.includes(id))
    assert.equal(status.body.admin, id === owner)
    assert.equal((await request('action=status', { ...headers, 'x-discord-proof': 'y'.repeat(43) })).code, 401)
  }
})

test('cutscene symbols change at the odds boundaries, including gated titles', async () => {
  globalThis.matchMedia = () => ({ matches: false })
  const { sceneSpec } = await import('../game/cinema.js')
  for (const [rank, symbol] of [
    [100, 'cutscene_star_small'], [1000, 'cutscene_star_small'], [9999, 'cutscene_star_small'],
    [10000, 'cutscene_star'], [99999, 'cutscene_star'], [100000, 'cutscene_star_big'],
    [999999, 'cutscene_star_big'], [1000000, null], [5e10, null],
  ]) assert.equal(sceneSpec({ r: { rank, id: 'sample' } }).symbol, symbol)
  for (const group of [creator, supporter]) {
    const scene = sceneSpec(group.entries[0], true)
    assert.equal(scene.symbol, null)
    assert.equal(scene.cue, group.music)
    assert.ok(scene.entry > 0)
  }
})
