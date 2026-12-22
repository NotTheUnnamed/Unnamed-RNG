import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHash } from 'node:crypto'
import discord from '../backend/api/discord.js'
import { verifiedDiscord } from '../game/discord.js'
import { blank, decode, encode, validate } from '../game/save.js'
import { Engine, triggersScene } from '../game/engine.js'
import { calendar, nextLaunch, seasonAt } from '../game/calendar.js'
import { Stock } from '../game/stock.js'
import { acquisitionTime } from '../game/workspaces.js'
import { OperatorLab } from '../game/operator-lab.js'
import { activeJoinInReward, awardDiscordTitle, awardRoleRewards, claimMonthlyBundle, monthlyClaimed, parseJoinInRewards } from '../game/role-rewards.js'
import { art, creator, groups, playable, supporter, supporterId } from '../game/catalog.js'
import { song } from '../game/music.js'
import publishedGifts from '../game/supporter-gifts.json' with { type: 'json' }

const start = Date.UTC(2026, 11, 17, 12)
const giftTime = Date.parse('2026-12-22T06:21:24Z')
const thankYou = { time: giftTime, rewards: parseJoinInRewards(publishedGifts) }
test('the launch countdown selects upcoming starts during active events and season boundaries', () => {
  const christmas = Date.UTC(2026, 11, 20, 17)
  const seasonTwo = Date.UTC(2027, 1, 16, 17)
  const aprilFools = Date.UTC(2027, 3, 1, 17)
  assert.deepEqual(nextLaunch(christmas - 24 * 60000), { at: christmas, title: 'Christmas starts in' })
  assert.notEqual(nextLaunch(christmas).at, christmas)
  assert.deepEqual(nextLaunch(seasonTwo - 24000), { at: seasonTwo, title: 'Season II starts in' })
  assert.deepEqual(nextLaunch(aprilFools - 24000), { at: aprilFools, title: 'April Fools starts in' })
})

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

test('Auto Roll can be toggled in the menu and during a reveal', () => {
  const s = blank(start)
  s.unlocked = true
  s.settings.cinema = false
  const game = new Engine(s)
  game.action({ type: 'auto' })
  assert.equal(s.auto, true)
  assert.equal(game.running, false)
  game.action({ type: 'play' })
  game.action({ type: 'scene', value: true })
  game.action({ type: 'auto' })
  assert.equal(s.auto, false)
  game.action({ type: 'auto' })
  game.advance(start + 2000)
  assert.equal(s.auto, true)
  assert.equal(s.rolls, 0)
  game.action({ type: 'scene', value: false })
  game.advance(start + 2000)
  assert.equal(s.rolls, 1)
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

test('existing Supporters receive the one-time batch even after claiming their old gift', async () => {
  const s = blank(giftTime)
  const makeGame = (save) => {
    const stock = new Stock(save, {})
    return new Engine(save, (id, copy) => stock.add(id, copy))
  }
  const game = makeGame(s)
  game.setSupporterUntil(giftTime + 10000)
  s.crates = 3
  awardDiscordTitle(game, supporter)
  const account = { id: '611204110955446301', supporter: true, owner: true }
  assert.equal(awardRoleRewards(game, { id: account.id, admin: true }).awarded, false)
  assert.equal(s.crates, 3)
  s.roleRewards = { accountId: account.id, receipts: { 'supporter:crates-1': null } }
  assert.deepEqual(awardRoleRewards(game, account, thankYou), { newTitles: [creator.entries[0]], awarded: true })
  assert.equal(s.crates, 53)
  assert.equal(s.halloweenCrates, 20)
  assert.deepEqual(s.potions, { descendentPotion: 10, luckyPotion: 100_000, speedPotion: 100_000 })
  const giftId = 'supporter:roster-thank-you-1'
  assert.deepEqual(s.roleRewards.receipts, {
    'supporter:crates-1': null,
    'supporter:title': null,
    [giftId]: {
      role: 'Supporter',
      items: [
        [20, 'Halloween Crate'], [50, 'Potion Crate'], [10, 'Descendent Potion'],
        [100_000, 'Lucky Potion'], [100_000, 'Speed Potion'],
      ],
    },
    'owner:title': { role: 'Creator', items: [[1, 'Creator title']] },
  })
  assert.deepEqual(awardRoleRewards(game, account, thankYou), { newTitles: [], awarded: false })
  s.roleRewards.receipts[giftId] = null // The player has seen the rewards popup.
  const loaded = await decode(await encode(s), giftTime)
  assert.deepEqual(awardRoleRewards(makeGame(loaded), account, thankYou), { newTitles: [], awarded: false })
  assert.equal(loaded.crates, 53)
  assert.equal(loaded.halloweenCrates, 20)
  assert.deepEqual(loaded.potions, s.potions)
})

test('an existing Supporter can receive the batch on their first game login', () => {
  const s = blank(giftTime)
  const stock = new Stock(s, {})
  const game = new Engine(s, (id, copy) => stock.add(id, copy))
  const account = { id: '1069010374206169088', supporter: true }
  assert.equal(awardRoleRewards(game, account, thankYou).awarded, true)
  assert.equal(s.crates, 50)
  assert.equal(s.halloweenCrates, 20)
  assert.equal(s.owned[supporterId], 1)
})

test('future Supporters receive 30 Potion Crates and their title once, even during Halloween', () => {
  const time = Date.UTC(2027, 9, 31)
  const s = blank(time)
  const stock = new Stock(s, {})
  const game = new Engine(s, (id, copy) => stock.add(id, copy))
  const account = { id: '123456789012345678', supporter: true }
  assert.deepEqual(awardRoleRewards(game, account), { newTitles: [supporter.entries[0]], awarded: true })
  assert.equal(s.owned[supporterId], 1)
  assert.equal(s.crates, 30)
  assert.equal(s.halloweenCrates, 0)
  assert.deepEqual(s.potions, {})
  assert.deepEqual(s.roleRewards.receipts['supporter:potion-1'], {
    role: 'Supporter', items: [[30, 'Potion Crate']],
  })
  assert.deepEqual(awardRoleRewards(game, account), { newTitles: [], awarded: false })
  assert.equal(s.crates, 30)
  validate(s)
})

test('Supporter multiplies base and stacked luck last, without changing speed or potion tracking', () => {
  const s = blank(start)
  const game = new Engine(s)
  assert.equal(game.m.multiplier, 1)
  game.setSupporterUntil(start + 10000)
  assert.equal(game.m.multiplier, 1.3)
  game.unlock('Achievement God')
  game.adminLuck = 5
  s.potions.fortuneSpoid2 = 1
  game.action({ type: 'use', id: 'fortuneSpoid2', value: 1 })
  assert.equal(game.m.multiplier, 2.769) // (1 + 0.33 + 0.05 + 0.75) × 1.3
  assert.equal(game.m.potionLuck, 75)
  assert.equal(game.m.speed, 15)
  game.action({ type: 'pause' })
  assert.equal(game.m.multiplier, 1)
  game.action({ type: 'pause' })
  assert.equal(game.m.multiplier, 2.769)
  game.setSupporterUntil(0)
  assert.equal(game.m.multiplier, 2.13)
  assert.equal(game.m.speed, 15)
})

test('fractional Supporter luck is exact in normal and gated odds and recorded per roll', () => {
  const s = blank(start)
  const copies = []
  const game = new Engine(s, (_, copy) => copies.push(copy))
  game.unlock('Achievement God')
  game.setSupporterUntil(start + 10000)
  const first = game.table.cuts[0]
  const scaled = BigInt(first.first) * first.den + first.rem
  assert.equal(scaled * BigInt(first.r.odds * 1000), (1729n * first.den) << 32n)
  assert.ok(game.table.specials.length)
  for (const gate of game.table.specials) {
    assert.equal(gate.hit, 1729)
    assert.equal(gate.base, gate.r.odds * 1000)
  }
  game.roll(start, false)
  assert.equal(copies[0].luck, 1.729)
  assert.equal(s.history[0].luck, 1.729)
  assert.equal(s.discoveries[s.history[0].id].luck, 1.729)
  assert.equal(new Engine(s).m.multiplier, 1.33)
})

test('Supporter expires on the correct background roll and leaves paused potions intact', () => {
  const s = blank(start)
  s.auto = s.unlocked = true
  const luck = []
  const game = new Engine(s, (_, copy) => luck.push(copy.luck))
  game.setSupporterUntil(start + 1010)
  game.action({ type: 'play' })
  game.action({ type: 'visibility', value: true })
  game.advance(start + 1600)
  assert.deepEqual(luck, [1.3, 1.3, 1, 1])
  assert.equal(game.m.supporter, false)

  game.action({ type: 'menu' })
  s.effects.luckyPotion = { end: s.clock + 250, uses: 0 }
  game.setSupporterUntil(s.clock + 500)
  game.action({ type: 'pause' })
  game.advance(s.clock + 1000)
  assert.equal(game.m.supporter, false)
  game.action({ type: 'pause' })
  assert.equal(game.m.multiplier, 1.5)
  assert.equal(s.effects.luckyPotion.end, s.clock + 250)
})

test('the status endpoint uses verified Discord IDs independently of display names and admin access', async (t) => {
  const env = process.env
  process.env = {
    ...env, DISCORD_CLIENT_SECRET: 'test-only', GAME_URL: 'https://game.example/',
    DISCORD_REDIRECT_URI: 'https://auth.example/api/discord', DISCORD_ADMINS: 'qbear:222222222222222222',
  }
  t.after(() => { process.env = env })
  const ids = ['848614538873405480', '1001560164635258900', '855777460163444817',
    '1248988886605103222', '478866862537441291', '1069010374206169088', '1208538859403485254']
  const owner = '611204110955446301'
  const startTime = Date.now()
  const clock = t.mock.method(Date, 'now', () => startTime)
  const proof = 'x'.repeat(43)
  const challenge = createHash('sha256').update(proof).digest('base64url')
  let id
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url instanceof URL && url.searchParams.get('action') === 'status') {
      const res = await request('action=status', {
        authorization: options.headers.Authorization, 'x-discord-proof': options.headers['X-Discord-Proof'],
      })
      return Response.json(res.body, { status: res.code })
    }
    return Response.json(url.endsWith('/token') ? { access_token: 'test-only' } : { id, username: 'qbear' })
  })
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
  for (id of [...ids, owner, '111111111111111111', '222222222222222222']) {
    const login = await request('action=start&challenge=' + challenge)
    const state = new URL(login.headers.Location).searchParams.get('state')
    const result = await request('code=test&state=' + state, { cookie: login.headers['Set-Cookie'].split(';')[0] })
    const token = new URLSearchParams(new URL(result.headers.Location).hash.slice(1)).get('discord_session')
    const account = await verifiedDiscord({ token, proof })
    if (id === owner) {
      clock.mock.mockImplementation(() => startTime + 16 * 86400000)
      const extended = await verifiedDiscord({ token, proof })
      assert.ok(extended.renewed)
      clock.mock.mockImplementation(() => startTime + 31 * 86400000)
      await assert.rejects(verifiedDiscord({ token, proof }), /Discord session unavailable/)
      assert.equal((await verifiedDiscord({ token: extended.renewed, proof })).id, owner)
      clock.mock.mockImplementation(() => startTime)
    }
    assert.equal(account.id, id)
    assert.ok(account.expiresIn > 29 * 86400000)
    const denied = await request('action=save&account=000000000000000000', {
      authorization: 'Bearer ' + token, 'x-discord-proof': proof,
    })
    assert.equal(denied.code, 401)
    assert.equal(account.owner, id === owner)
    assert.equal(account.supporter, ids.includes(id) || id === owner)
    assert.equal(account.admin, id === owner || id === '222222222222222222')
    await assert.rejects(verifiedDiscord({ token, proof: 'y'.repeat(43) }), /Discord session unavailable/)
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

test('cutscene tiers use compact, standard, escalating and title-specific reveals by effective odds', async () => {
  globalThis.matchMedia = () => ({ matches: false })
  const { sceneSpec, sceneDuration } = await import('../game/cinema.js')
  const { defaults } = await import('../game/preferences.js')
  const cases = [
    [99, 'classic'], [100, 'tiny'], [999, 'tiny'],
    [1000, 'classic'], [9999, 'classic'], [10000, 'classic'], [99999, 'classic'],
    [100000, 'advanced'], [999999, 'advanced'], [1000000, 'extreme'], [9999999, 'extreme'],
    [10000000, 'title'], [99999999, 'title'], [100000000, 'title-full'], [999999999, 'title-full'],
    [1000000000, 'classic'], [50000000000, 'classic'],
  ]
  for (const [rank, expected] of cases) {
    const spec = sceneSpec({ r: { rank, id: 'sample' } })
    assert.equal(spec.mode, expected)
    if (expected === 'classic') assert.equal(spec.duration, sceneDuration(rank))
    if (expected === 'tiny') assert.ok(spec.duration < 1000)
    assert.ok(spec.reveal > 0 && spec.reveal < 1)
  }
  assert.equal(triggersScene({ rank: 100 }, true, defaults), true)
  assert.equal(triggersScene({ rank: 100 }, true, { ...defaults, threshold: 1000 }), false)
  for (const id of ['equinoxBgImg', 'aboBgImg', 'blindBgImg', 'glitchedBgImg', 'mintllieBgImg', 'worldendBgImg', 'zeefirBgImg', 'gregBgImg']) {
    const group = groups.get(id)
    const specs = group.entries.map((entry) => sceneSpec(entry))
    assert.ok(specs.every((spec) => spec.titleScene && spec.cue === spec.music))
    assert.equal(new Set(specs.map((spec) => spec.titleScene.variant)).size, group.entries.length)
  }
  assert.equal(sceneSpec(groups.get('glitchedBgImg').entries[0]).mode, 'title-full')
  assert.equal(sceneSpec(groups.get('aboBgImg').entries[0]).mode, 'title')
  for (const id of ['seasoned', 'creator', 'supporter', 'destitBgImg', 'unknownBgImg', 'geezerBgGif', 'polarrBgImg'])
    assert.equal(sceneSpec(groups.get(id).entries[0]).mode, 'classic')
})

test('monthly claims use 17:00 UTC on the first and persist across reload', async () => {
  const reset = Date.UTC(2027, 0, 1, 17)
  const s = blank(reset - 1)
  const game = new Engine(s)
  const account = { id: '1069010374206169088', supporter: true }
  assert.equal(claimMonthlyBundle(game, { ...account, supporter: false }, reset - 1), false)
  assert.equal(claimMonthlyBundle(game, account), false)
  assert.equal(claimMonthlyBundle(game, account, reset - 1), true)
  assert.deepEqual(s.potions, { luckyPotion: 1000, basicPotion: 500, decentPotion: 300 })
  assert.equal(monthlyClaimed(s, reset - 1), true)
  assert.equal(monthlyClaimed(s, reset), false)
  const loaded = await decode(await encode(s), reset)
  const reloaded = new Engine(loaded)
  assert.equal(claimMonthlyBundle(reloaded, account, reset - 1), false)
  assert.equal(claimMonthlyBundle(reloaded, account, reset), true)
  assert.equal(claimMonthlyBundle(reloaded, account, reset), false)
  assert.equal(loaded.potions.luckyPotion, 2000)
  validate(loaded)
})

test('join-in gifts expire after exactly 24 hours and overlapping gifts use the latest publication', () => {
  const accountId = '1069010374206169088'
  const duration = 24 * 60 * 60 * 1000
  const { rewards } = thankYou
  assert.equal(activeJoinInReward(giftTime - 1, accountId, rewards), undefined)
  assert.equal(activeJoinInReward(giftTime + duration - 1, accountId, rewards).id, 'roster-thank-you-1')
  assert.equal(activeJoinInReward(giftTime + duration, accountId, rewards), undefined)
  assert.equal(activeJoinInReward(giftTime, '123456789012345678', rewards), undefined)
  const newer = { id: 'new-gift', publishedAt: giftTime + duration / 2 }
  assert.equal(activeJoinInReward(newer.publishedAt, accountId, [newer, ...rewards]), newer)
  assert.equal(activeJoinInReward(giftTime, accountId, [newer, ...rewards]).id, 'roster-thank-you-1')
})

test('events and seasons change at 17:00 UTC while quests reset at midnight', () => {
  const start = Date.UTC(2027, 9, 20, 17)
  const end = Date.UTC(2027, 10, 6, 17)
  assert.equal(calendar(start - 1).halloween, false)
  assert.equal(calendar(start).halloween, true)
  assert.equal(calendar(end - 1).halloween, true)
  assert.equal(calendar(end).halloween, false)
  const season = Date.UTC(2027, 1, 16, 17)
  assert.equal(seasonAt(season - 1).number, 1)
  assert.equal(seasonAt(season).number, 2)
  const save = blank(start - 1)
  const game = new Engine(save)
  const day = save.daily.day
  game.advance(start)
  assert.equal(save.daily.day, day)
  const midnight = Date.UTC(2027, 9, 21)
  game.advance(midnight)
  assert.equal(save.daily.day, day + 1)
})
