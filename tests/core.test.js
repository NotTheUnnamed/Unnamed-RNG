import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { blank, validate, encode, decode } from '../game/save.js'
import { Engine, modifiers } from '../game/engine.js'
import { Stock } from '../game/stock.js'
import { groups, collection, byClass, brews, track } from '../game/catalog.js'
import { xpFor, levelOf, reward, claim, transition } from '../game/pass.js'
import { badges, prizes, cratePool, drawCrate, gradeOf } from '../game/rewards.js'
import { quests, DAY } from '../game/quests.js'
import { OperatorLab, OperatorSession } from '../game/operator-lab.js'
import { beats, song } from '../game/music.js'
import { collectors } from '../game/content.js'
import { season } from '../game/calendar.js'
const start = Date.UTC(2026, 11, 17, 12)
const total = (s) => Object.values(s.potions).reduce((a, b) => a + b, 0)

test('pass thresholds, overflow and 400 ms pacing', () => {
  for (let level = 1; level < 1000; level++) {
    const xp = xpFor(level)
    assert.equal(levelOf(xp - 1), level - 1)
    assert.equal(levelOf(xp), level)
    if (level <= 200) assert.equal(xp - xpFor(level - 1), 300 + 290 * (level - 1))
  }
  assert.equal(xpFor(200), 5831000)
  const days = ((xpFor(200) / 1.1) * 400) / DAY
  assert.ok(days > 24 && days < 25)
  const s = blank(start)
  const e = new Engine(s)
  for (let i = 0; i < 1000; i++) e.roll(start, false, groups.get('mysBgImg').entries[0])
  assert.equal(s.pass.xp, 1110)
})
test('legacy pass and archive migration preserves progress and claims', async () => {
  for (const level of [0, 10, 199, 200, 600]) {
    const n = Math.min(200, level)
    const old = 20 * n + 2 * n * (n - 1) + (level - n) * 820
    const s = blank(season(3).start)
    s.archive.push({ number: 1, xp: old, level, auto: 0 })
    s.pass = { number: 3, xp: old + (20 + 4 * n) / 2, claimed: Math.min(level, 199) }
    const t = await decode(await encode(s), s.clock)
    assert.equal(t.pass.xp, (xpFor(level) + xpFor(level + 1)) / 2)
    assert.equal(t.pass.claimed, s.pass.claimed)
    validate(t)
    assert.equal(levelOf(t.pass.xp), level)
  }
})
test('reward schedule is shared and claims are exact through rollover', () => {
  for (let level = 1; level <= 300; level++) {
    const drop = reward(1, level)
    assert.deepEqual(drop, reward(1, level))
    const grade = gradeOf[Object.keys(drop.items)[0]]
    const expected =
      level % 100 === 0
        ? ['Mythic']
        : level % 25 === 0
          ? ['Legendary']
          : level % 5 === 0
            ? ['Rare']
            : ['Common', 'Uncommon']
    assert.ok(expected.includes(grade))
  }
  const s = blank(start)
  s.pass.xp = xpFor(230)
  assert.equal(claim(s, 200), 200)
  assert.equal(claim(s, 200), 0)
  assert.equal(s.completions, 1)
  const time = season(2).start
  transition(s, time)
  assert.equal(s.archive[0].auto, 30)
  assert.equal(s.pass.curve, 2)
  assert.equal(s.pass.xp, 0)
})
test('each of 10,000 crate tickets belongs to exactly the displayed drop', () => {
  const frequencies = {}
  for (let i = 0; i < 10000; i++) {
    const d = drawCrate(i)
    frequencies[d.id] = (frequencies[d.id] || 0) + 1
  }
  for (const d of cratePool) {
    assert.ok(brews.has(d.id))
    assert.equal(frequencies[d.id], d.weight)
  }
  assert.equal(gradeOf.fortunePotion3, 'Rare')
  assert.equal(gradeOf.descendentPotion, 'Mythic')
})
test('daily completion awards exactly one crate via a roll or other objective', async () => {
  for (const last of ['rolls-25', 'online-4']) {
    const s = blank(start),
      e = new Engine(s)
    s.daily.used = ['manual-12', 'mixed-1', 'boosted-20', last]
    s.daily.slots = s.daily.used.map((id) => ({ id, claimed: false, progress: 0 }))
    for (const id of s.daily.used.slice(0, 3)) e.quest(quests.get(id).metric, 1000)
    assert.equal(s.crates, 0)
    if (last === 'rolls-25') {
      e.quest('rolls', 24)
      e.roll(start, true, collection[0])
    } else e.quest('online', 240000)
    e.quest('online', 240000)
    assert.equal(s.crates, 1)
    assert.equal(s.daily.streak, 1)
    e.action({ type: 'questAll', value: s.daily.day })
    e.advance(start + DAY)
    const restored = await decode(await encode(s), start + DAY)
    assert.equal(restored.crates, 1)
    const resumed = new Engine(restored)
    const before = total(restored)
    const prize = resumed.action({ type: 'openCrate' })
    assert.equal(total(restored) - before, prize.quantity)
    assert.equal(resumed.action({ type: 'openCrate' }), undefined)
    assert.equal(restored.crates, 0)
    validate(restored)
  }
})
test('achievement claims are locked until earned and survive save reload', async () => {
  const s = blank(start),
    e = new Engine(s),
    command = { type: 'badgeClaim', id: badges[0].name }
  e.action(command)
  assert.equal(total(s), 0)
  s.rolls = 100
  e.badges()
  e.action(command)
  assert.ok(total(s) > 0)
  const t = await decode(await encode(s), start)
  new Engine(t).action(command)
  assert.deepEqual(t.potions, s.potions)
  assert.equal(prizes.size, badges.length)
  for (const a of collectors) e.unlock(a.name)
  assert.equal(modifiers(s).luck, 100)
  assert.equal(modifiers(s).speed, 30)
})
test('live moderation changes stock and next roll, isolated simulation cannot write back', async () => {
  const s = blank(start),
    stock = new Stock(s, {}),
    game = new Engine(s, (id, record) => stock.add(id, record))
  const guest = new OperatorSession()
  await guest.handle(game, { command: 'setrolls', args: ['80'] })
  assert.equal(s.rolls, 0)
  const admin = new OperatorLab(game)
  admin.run('givetitle', ['Common', 'Natural', '3'])
  admin.run('givepotion', ['Fortune Potion I', '2'])
  admin.run('givebuff', ['Lucky Potion', '5s'])
  admin.run('setluck', ['50'])
  assert.equal(game.m.luck, 100)
  assert.equal(s.potions.fortunePotion1, 2)
  const id = groups.get('commonBgImg').entries[1].id
  assert.equal(s.stock.heads[id], 3)
  admin.run('forcerolltitle', ['Equinox'])
  game.roll(start, false)
  assert.equal(s.history[0].id, groups.get('equinoxBgImg').entries[0].id)
  assert.equal(s.history[0].luck, 2)
  admin.run('simulate', ['2030-02-01'])
  admin.run('setrolls', ['99'])
  assert.equal(s.rolls, 1)
  admin.run('reset', [])
  game.advance(start + 5000)
  assert.equal(game.m.luck, modifiers(s).luck)
  assert.deepEqual(s.effects, {})
  validate(s)
})
test('each unskipped roll equips its exact copy and skip rules protect the current one', async () => {
  const s = blank(start)
  s.settings.autoEquip = false // An existing save using the old discovery-only option.
  const stock = new Stock(s, {})
  const game = new Engine(s, (id, record) => stock.add(id, record))
  const common = groups.get('commonBgImg').entries[0]
  const rare = groups.get('equinoxBgImg').entries[0]
  game.roll(start, false, rare)
  game.roll(start, true, common)
  assert.equal(s.equipped, common.id)
  assert.equal(s.stock.equipped, 0)
  await stock.flush()
  await stock.lock(common.id, 0)
  s.discard.push(rare.r.bucket)
  game.results = []
  game.roll(start, true, rare)
  assert.equal(s.equipped, common.id)
  assert.equal(s.stock.equippedLocked, true)
  assert.equal(s.owned[rare.id], 1)
  s.discard = []
  s.settings.skip = 100
  const other = groups.get('epicBgImg').entries[0]
  game.roll(start, false, other)
  s.favorites.push(other.id)
  game.roll(start, true, other)
  assert.equal(s.owned[other.id], 2)
  assert.equal(s.equipped, common.id)
  assert.equal(s.stock.equipped, 0)
  assert.deepEqual(game.results, [])
  s.settings.skip = 0
  game.roll(start, false, common)
  assert.equal(s.stock.equipped, 1)
  assert.equal(s.stock.equippedLocked, false)
  assert.equal(s.stock.locks[common.id], 1)
  const restored = await decode(await encode(s), start)
  assert.equal(restored.equipped, common.id)
  assert.equal(restored.stock.equipped, 1)
})
test('class sorting includes every title and keeps Good Old Days in table order', () => {
  assert.deepEqual(new Set(byClass), new Set(collection))
  const filtered = byClass.filter((t) => t.r.bucket === 'goodOldDays')
  const index = byClass.indexOf(filtered[0])
  assert.deepEqual(
    byClass.slice(index, index + filtered.length),
    collection.filter((t) => t.r.bucket === 'goodOldDays'),
  )
})
test('every song and cue exists, rarity durations grow and all special classes get a distinct scene', async () => {
  globalThis.matchMedia = () => ({ matches: false })
  const { sceneSpec } = await import('../game/cinema.js')
  const unique = new Set()
  let prior = 0
  for (const r of [...groups.values()].sort((a, b) => a.rank - b.rank)) {
    const scene = sceneSpec(r.entries[0])
    assert.ok(song(r) && beats[song(r)] && existsSync(track(song(r))))
    assert.ok(beats[scene.cue] && existsSync(track(scene.cue)))
    assert.ok(scene.handoff > 0 && scene.handoff <= scene.reveal)
    if (r.gate || r.descended) {
      assert.ok(scene.special && !unique.has(scene.special))
      unique.add(scene.special)
    }
    if (r.odds) {
      assert.ok(scene.duration >= prior)
      prior = scene.duration
      if (r.odds === 25000000) assert.equal(scene.duration, 14000)
    }
  }
})
