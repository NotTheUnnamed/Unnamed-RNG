import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { runInNewContext } from 'node:vm'
import { createHash, createCipheriv } from 'node:crypto'
import { existsSync } from 'node:fs'
import { groups, titles, art, item, track, brews, packs } from '../game/catalog.js'
import { Engine, ingredients } from '../game/engine.js'
import { blank, migrate, encode, decode, validate } from '../game/save.js'
import {
  EPOCH,
  addMonths,
  calendar,
  events,
  roman,
  seasonAt,
  season,
  remaining,
} from '../game/calendar.js'
import { sample, compile, integer, chance } from '../game/rng.js'
import { levelOf, xpFor, reward, claim, transition, passId } from '../game/pass.js'
import handler from '../api/creator.js'

const src = (rev) =>
  execFileSync('git', ['show', rev + ':files/script.js'], { encoding: 'utf8', maxBuffer: 5000000 })
const original = src('0388a53').split('\n')
const block = (a, b) => original.slice(a - 1, b).join('\n')
test('shipped base, gates, potion draws, every title and mapping', () => {
  const list = runInNewContext(
    block(24550, 25612) +
      block(25652, 25735) +
      ';[...rarities,...specials.map(s=>({...s.data,gate:s.gate}))]',
  )
  const extra = runInNewContext(block(171, 186) + ';DESCENDED_TITLE_DEFINITIONS')
  assert.equal(list.length, 187)
  for (const row of [...list, ...extra]) {
    const r = groups.get(row.class)
    assert.equal(r.type, row.type)
    assert.equal(r.gate, row.gate)
    assert.deepEqual(r.titles, Array.from(row.titles || [row.type]))
    if (!r.descended) {
      const text = row.type
        .split('[1 in ')[1]
        .split('/')[0]
        .replace(/[^0-9.]/g, '')
      assert.equal(r.odds, Number(text) || { rngmasterBgImg: 334448, sovBgImg: 111111 }[r.id])
    }
  }
  assert.equal(groups.size, 220)
  assert.equal(titles.size, 779)
  for (const r of groups.values()) {
    assert.ok(existsSync(art(r)), art(r))
    if (r.music) assert.ok(existsSync(track(r.music)), r.music)
  }
  for (const p of [...brews.values(), ...packs.values()]) assert.ok(existsSync(item(p.image)))
})
test('removed tables match pre-removal records and archived artwork', () => {
  for (const [rev, ids] of [
    ['1703568^', 'heart'],
    ['2e255c7^', 'estegg estbun'],
    ['7899970^', 'wave scorching beach tidalwave'],
    [
      '0834957^',
      'pumpkinhollow thescarecrowssigil hollowhillmanor thephantommoon thevoidsveil wailingshade',
    ],
    ['b33133d', 'fircra'],
    ['c9fcab5^', 'gri fright rad'],
    ['312d22e^', 'astbla astred'],
  ]) {
    const code = src(rev)
    for (const id of ids.split(' ')) {
      const r = groups.get(id + 'BgImg')
      const start = code.indexOf('type: "' + r.type + '"')
      assert.ok(start >= 0, r.type)
      const old = runInNewContext('({' + code.slice(start, code.indexOf('}', start) + 1) + ')')
      assert.equal(old.class, r.id)
      assert.deepEqual([...old.titles], r.titles)
      assert.equal(r.odds, Number(r.label.slice(5).replaceAll(',', '')) || 100 / old.chance)
    }
  }
  const images = {
    pumpkin: 999,
    cristo: 777,
    holche: 950,
    reidas: 5555,
    ginhar: 8888,
    silnig: 9999,
    frogar: 101000,
    cancansym: 120000,
    sancla: 125000,
    jolbel: 150000,
    norsta: 200000,
  }
  for (const [id, n] of Object.entries(images)) assert.equal(groups.get(id + 'BgImg').odds, n)
})
test('calendar boundaries across leap years, overlaps and 1000 seasons', () => {
  for (let y = 2026; y <= 2130; y++) {
    for (const e of events) {
      const a = Date.UTC(y, e.m - 1, e.d),
        b = Date.UTC(y, e.lastM - 1, e.lastD + 1)
      for (const t of [a - 1, a, b - 1, b])
        assert.equal(
          calendar(t).active.some((x) => x.id === e.id),
          t >= a && t < b,
        )
    }
    const fool = calendar(Date.UTC(y, 3, 1))
    assert.equal(fool.key, 'fools|easter')
    assert.equal(fool.focus.id, 'fools')
    assert.equal(calendar(fool.next).key, 'easter')
  }
  for (let n = 1; n <= 1000; n++) {
    const p = season(n)
    assert.deepEqual(seasonAt(p.start), p)
    assert.deepEqual(seasonAt(p.end - 1), p)
    assert.equal(seasonAt(p.end).number, n + 1)
  }
  assert.equal(addMonths(Date.UTC(2028, 0, 31), 1), Date.UTC(2028, 1, 29))
  assert.equal(roman(1994), 'MCMXCIV')
  assert.equal(roman(4001), '(IV)I')
  for (const [delta, text] of [
    [0, '0 seconds'],
    [-1, '0 seconds'],
    [76000, '1 minute, 16 seconds'],
    [3601000, '1 hour, 1 second'],
    [86401000, '1 day, 1 second'],
    [15 * 86400000, '2 weeks, 1 day'],
  ])
    assert.equal(remaining(EPOCH, EPOCH + delta), text)
  assert.equal(remaining(EPOCH, addMonths(EPOCH, 14)), '1 year, 2 months')
  assert.equal(remaining(EPOCH, addMonths(EPOCH, 1) + 12 * 86400000), '1 month, 12 days')
})
test('exact survival-product cutoffs at every modifier and pool', () => {
  for (const key of ['', ...events.map((e) => e.id), 'fools|easter']) {
    for (const bonus of [0, 50, 100, 32000, 500000, 1000000]) {
      const { cuts } = compile(bonus, key)
      let n = 1n,
        d = 1n,
        last = Infinity
      for (const cut of cuts) {
        const r = cut.r
        assert.ok(r.rank <= last && !r.gate && !r.legacy && !r.pass && !r.descended)
        last = r.rank
        const base = BigInt(r.odds * 100)
        const hit = BigInt(r.bucket === 'under100' ? 100 : Math.min(100 + bonus, r.odds * 100))
        n *= base - hit
        d *= base
        assert.equal(BigInt(cut.first) * cut.den + cut.rem, (d - n) << 32n)
        assert.equal(cut.den, d)
      }
      if (!bonus)
        for (const r of groups.values())
          if (r.event)
            assert.equal(
              cuts.some((c) => c.r === r),
              key.includes(r.event),
            )
    }
  }
  assert.equal(chance(groups.get('commonBgImg'), 50), 100)
  assert.equal(chance(groups.get('commonBgImg'), 151), 0)
})
test('forced sub-word boundaries, rejection, gated and Descendent paths', () => {
  const table = compile()
  const seq =
    (...words) =>
    () =>
      words.shift() ?? 0
  assert.equal(sample(table, 1, false, seq(0, 0)).r.id, 'polarrBgImg')
  const first = table.cuts[0]
  const boundary = Number((first.rem << 32n) / first.den)
  assert.equal(sample(table, 1, false, seq(0, boundary + 1)).r.id, 'geezerBgGif')
  assert.equal(integer(10, seq(4294967295, 15)), 5)
  for (const v of [0, 1, 2, 3, 4, 5, 6, 7])
    assert.equal(
      sample(table, 1, true, seq(v)).r.id,
      v < 3 ? 'unknownBgImg' : v < 7 ? 'destitBgImg' : 'polarrBgImg',
    )
  for (const { r } of table.specials) {
    const alone = { ...table, specials: table.specials.filter((x) => x.r === r) }
    assert.equal(sample(alone, r.gate, false, seq(0xffffffff)).r, r)
    assert.notEqual(sample(alone, r.gate - 1, false, seq(0xffffffff)).r, r)
  }
})
test('3 million trials against individually derived winning masses', () => {
  const table = compile(),
    n = 3000000
  const counts = new Map()
  for (let i = 0; i < n; i++) {
    const { r } = sample(table, 1)
    counts.set(r, (counts.get(r) || 0) + 1)
  }
  let left = 1
  for (const { r } of table.cuts) {
    const p = left / r.odds
    left -= p
    if (r === table.fallback) continue
    assert.ok(Math.abs((counts.get(r) || 0) - p * n) < 7 * Math.sqrt(p * n * (1 - p)) + 6, r.type)
  }
})
test('pass levels, billion-level bounded overflow, idempotence, subsequent seasons', () => {
  const s = blank(EPOCH)
  for (let i = 1; i <= 1000; i++) {
    assert.equal(levelOf(xpFor(i)), i)
    assert.equal(levelOf(xpFor(i) - 1), i - 1)
    const a = reward(1, i)
    assert.deepEqual(a, reward(1, i))
    assert.equal(!!a.pack, i % 50 === 0)
    assert.equal(a.exclusive, i === 200)
    assert.equal(a.milestone, i % 25 === 0)
    if (a.pack) assert.equal(/Descended|WinterFest/.test(a.pack.id), i % 100 === 0)
    for (const [id, n] of Object.entries(a.items)) assert.ok(brews.has(id) && n > 0)
    s.pass.xp = xpFor(i)
    assert.equal(claim(s), 1)
    assert.equal(claim(s), 0)
    assert.equal(!!s.owned[passId], i >= 200)
  }
  const batched = blank(EPOCH)
  batched.pass.xp = s.pass.xp
  claim(batched)
  assert.deepEqual(s.potions, batched.potions)
  s.pass.xp = xpFor(1000000000)
  assert.equal(claim(s), 1000000000 - 1000)
  transition(s, season(95).start)
  s.pass.xp = xpFor(300)
  transition(s, season(147).start)
  transition(s, EPOCH)
  assert.equal(s.completions, 2)
  assert.equal(s.owned[passId], 1)
  assert.equal(s.archive[0].auto, 300)
  assert.equal(s.pass.number, 147)
  assert.equal(s.pass.xp, 0)
})
test('craft, stack, pause, consume and expire every potion, final bundles', () => {
  for (const p of brews.values()) {
    const s = blank(EPOCH),
      e = new Engine(s)
    if (p.craftCost) {
      for (const c of ingredients(s, p)) {
        if (c.id) s.potions[c.id] = c.n
        else s.owned[c.usable[0].id] = c.n
      }
      e.action({ type: 'craft', id: p.id })
      assert.equal(s.potions[p.id], 1)
    }
    s.potions[p.id] = 2
    e.action({ type: 'use', id: p.id, value: 2 })
    assert.equal(e.m[p.type], p.effectPercent)
    assert.equal(s.potions[p.id], 0)
    e.action({ type: 'pause' })
    e.advance(EPOCH + 100000)
    assert.equal(e.m[p.type], 0)
    e.action({ type: 'pause' })
    if (p.consumeOnRoll) {
      for (let k = 0; k < 2 * (p.consumeUses || 1); k++) e.roll(s.clock, false)
    } else e.advance(s.clock + 2000 * p.durationSeconds)
    assert.equal(s.effects[p.id], undefined)
  }
  const s = blank(EPOCH),
    e = new Engine(s)
  for (const p of packs.values()) {
    e.action({ type: 'bundle', id: p.id })
    const copy = { ...s.potions }
    e.advance(s.clock + 200 * 86400000)
    e.action({ type: 'bundle', id: p.id })
    assert.deepEqual(s.potions, copy)
  }
  assert.equal(s.bundles.length, 5)
})
test('encrypted v1 snapshot, migration, v2 checksum and malformed data', async () => {
  const raw = {
    rollCount: '101',
    rollCount1: '111',
    playTime: '53',
    craftedPotions: '{"luckyPotion":9}',
    equippedItem: '{"title":"Good","rarityClass":"commonBgImg"}',
    lockedItems: '{"idx-0":true}',
    inventory: JSON.stringify([
      'Good',
      { title: 'Good', rarityClass: 'commonBgImg', rolledAt: 7 },
      'unknown old record',
    ]),
  }
  const s = migrate(raw, EPOCH)
  assert.equal(s.rolls, 111)
  assert.equal(s.playMs, 53000)
  assert.equal(s.owned[s.equipped], 2)
  assert.equal(s.favorites[0], s.equipped)
  assert.equal(s.potions.luckyPotion, 9)
  assert.equal(s.legacy.length, 1)
  const salt = Buffer.from('12345678')
  let block = Buffer.alloc(0),
    key = block
  for (let i = 0; i < 3; i++) {
    block = createHash('md5').update(block).update('ImpeachedGlazer').update(salt).digest()
    key = Buffer.concat([key, block])
  }
  const cipher = createCipheriv('aes-256-cbc', key.subarray(0, 32), key.subarray(32))
  const old = Buffer.concat([
    Buffer.from('Salted__'),
    salt,
    cipher.update(JSON.stringify(raw)),
    cipher.final(),
  ]).toString('base64')
  assert.deepEqual(await decode(old, EPOCH, true), s)
  const text = await encode(s)
  assert.deepEqual(await decode(text, EPOCH), s)
  await assert.rejects(decode(text.replace('111', '112'), EPOCH))
  await assert.rejects(decode('{}', EPOCH, true))
  assert.throws(() => validate({ ...s, rolls: -1 }))
})
test('automatic rolling through suspension, calendar changes and 30 days AFK', () => {
  const s = blank(Date.UTC(2028, 2, 24, 23, 59, 59)),
    e = new Engine(s)
  s.auto = s.unlocked = true
  e.action({ type: 'play' })
  const end = s.clock + 30 * 86400000
  let prev = 0
  while (!e.advance(end)) {
    assert.equal(s.rolls - prev, 25000)
    prev = s.rolls
    e.results = []
    e.notes = []
  }
  assert.ok(s.rolls > 5e6)
  assert.equal(s.history.length, 80)
  assert.equal(s.archive.length, 1)
  assert.equal(s.completions, 1)
  assert.equal(e.key, '')
  assert.ok(JSON.stringify(validate(s)).length < 120000)
  console.log('AFK', s.rolls, 'rolls,', JSON.stringify(s).length, 'JSON characters')
  const rolls = s.rolls
  e.action({ type: 'setting', id: 'background', value: false })
  e.action({ type: 'visibility', value: true })
  e.advance(end + 86400000)
  assert.equal(s.rolls, rolls)
  e.action({ type: 'visibility', value: false })
  e.advance(end + 86400001)
  assert.equal(s.rolls, rolls + 1)
})
test('Discord proxy fallback, fixed endpoint, field filtering and cache', async () => {
  const saved = globalThis.fetch,
    token = process.env.DISCORD_BOT_TOKEN
  const res = {
    status() {
      return this
    },
    setHeader() {},
    json(obj) {
      return obj
    },
  }
  delete process.env.DISCORD_BOT_TOKEN
  try {
    assert.deepEqual(await handler({ method: 'GET' }, res), {})
    process.env.DISCORD_BOT_TOKEN = 'test-only'
    let n = 0
    globalThis.fetch = async (url, cfg) => {
      assert.equal(url, 'https://discord.com/api/v10/users/611204110955446301')
      assert.equal(cfg.headers.Authorization, 'Bot test-only')
      n++
      return Response.json({
        username: 'sample',
        email: 'private',
        avatar_decoration_data: { asset: 'abc', sku_id: '123' },
      })
    }
    for (let i = 0; i < 3; i++) {
      const result = await handler({ method: 'GET' }, res)
      assert.equal(result.username, 'sample')
      assert.equal(result.email, undefined)
      assert.deepEqual(result.avatar_decoration_data, { asset: 'abc' })
    }
    assert.equal(n, 1)
  } finally {
    globalThis.fetch = saved
    if (token) process.env.DISCORD_BOT_TOKEN = token
    else delete process.env.DISCORD_BOT_TOKEN
  }
})
test('live transitions update pools exactly once and do not restart the pass', () => {
  for (const ev of events) {
    const start = Date.UTC(2032, ev.m - 1, ev.d),
      end = Date.UTC(2032, ev.lastM - 1, ev.lastD + 1)
    const s = blank(start - 1),
      e = new Engine(s)
    e.action({ type: 'play' })
    const number = s.pass.number
    const available = () => e.table.cuts.map((c) => c.r.event).filter(Boolean)
    const count = [...groups.values()].filter((r) => r.event === ev.id).length
    assert.ok(!available().includes(ev.id))
    e.advance(start)
    assert.equal(available().filter((k) => k === ev.id).length, count)
    assert.equal(s.pass.number, number)
    const table = e.table
    e.advance(start + 1000)
    assert.equal(e.table, table)
    e.action({ type: 'roll' })
    const previous = s.history[0].id
    e.advance(end)
    assert.ok(!available().includes(ev.id))
    if (ev.id === 'fools') assert.equal(available().length, 2)
    assert.ok(s.owned[previous])
  }
  const date = Date.UTC(2033, 1, 14),
    s = blank(date)
  s.pass.xp = xpFor(200)
  const e = new Engine(s)
  e.advance(Date.UTC(2033, 1, 16))
  assert.equal(e.key, '')
  assert.equal(s.owned[passId], 1)
  assert.equal(s.pass.xp, 0)
  assert.equal(s.archive.length, 1)
})
test('stale claim, repeated clicks and refreshed saves cannot grant twice', async () => {
  const s = blank(EPOCH)
  s.pass.xp = xpFor(250)
  const e = new Engine(s)
  e.action({ type: 'claim', id: 1 })
  const counts = { ...s.potions }
  e.action({ type: 'claim', id: 1 })
  assert.deepEqual(counts, s.potions)
  const reloaded = new Engine(await decode(await encode(s), EPOCH))
  reloaded.action({ type: 'claim', id: 1 })
  assert.deepEqual(counts, reloaded.s.potions)
  reloaded.advance(season(2).start)
  reloaded.s.pass.xp = xpFor(100)
  reloaded.action({ type: 'claim', id: 1 })
  assert.deepEqual(counts, reloaded.s.potions)
})
test('rate limit and parallel profile requests', async () => {
  const saved = globalThis.fetch,
    token = process.env.DISCORD_BOT_TOKEN
  const res = {
    status() {
      return this
    },
    setHeader() {},
    json(obj) {
      return obj
    },
  }
  try {
    const endpoint = (await import('../api/creator.js?ratelimit')).default
    process.env.DISCORD_BOT_TOKEN = 'unit-test'
    let requests = 0
    globalThis.fetch = async () => {
      requests++
      return Response.json({ retry_after: 100 }, { status: 429 })
    }
    await Promise.all(Array.from({ length: 8 }, () => endpoint({ method: 'GET' }, res)))
    await endpoint({ method: 'GET' }, res)
    assert.equal(requests, 1)
  } finally {
    globalThis.fetch = saved
    if (token) process.env.DISCORD_BOT_TOKEN = token
    else delete process.env.DISCORD_BOT_TOKEN
  }
})
