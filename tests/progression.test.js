import assert from 'node:assert/strict'
import { test } from 'node:test'
import { blank, validate } from '../game/save.js'
import { Engine } from '../game/engine.js'
import { Stock } from '../game/stock.js'
import { groups } from '../game/catalog.js'
import { reward, xpFor, claim } from '../game/pass.js'
import { boardXP, DAY, quests, reconcileDay } from '../game/quests.js'
import { rollXP, prizes, earned, amount } from '../game/rewards.js'

const start = Date.UTC(2026, 11, 17, 12)

test('rarity XP, first discovery and thousandth roll bonuses stack once', () => {
  assert.deepEqual([2.5, 99, 100, 999, 1000, 10000, 100000, 1e6, 1e7].map(rollXP),
    [1, 1, 2, 2, 5, 15, 45, 135, 405])
  const s = blank(start)
  s.rolls = 999
  const e = new Engine(s)
  const t = groups.get('shadBgImg').entries[0]
  e.roll(start, false, t)
  assert.equal(s.history[0].xp, 115)
  assert.equal(s.discoveries[t.id].unseen, true)
  e.action({ type: 'seen', id: t.id })
  e.roll(start, false, t)
  assert.equal(s.pass.xp, 120)
  assert.equal(s.discoveries[t.id].unseen, undefined)
  validate(s)
})

test('pass varies within a decade, has triple milestones and pays the preview on bulk claims', () => {
  assert.equal(reward(1, 49).items.luckyPotion, 100)
  assert.equal(reward(1, 49, true).items.luckyPotion, 130)
  assert.equal(reward(1, 50).items.masteryElixir, 1)
  assert.equal(reward(1, 51).items.fortunePotion2, 12)
  const s = blank(start)
  const expected = {}
  for (let i = 1; i <= 511; i++) {
    const r = reward(s.pass.number, i)
    assert.equal(r.milestone, i % 10 === 0)
    if (r.milestone) assert.equal(Object.values(r.items)[1] % 3, 0)
    for (const [id, n] of Object.entries(r.items))
      expected[id] = (expected[id] || 0) + n
  }
  s.pass.xp = xpFor(511)
  assert.equal(claim(s), 511)
  assert.equal(claim(s), 0)
  assert.deepEqual(s.potions, expected)
  validate(s)
})

test('supporter stacks, single rewards, board bonus, quest claims and auto-claims pay once', () => {
  const s = blank(start)
  const e = new Engine(s)
  assert.equal(amount(10, true), 13)
  assert.equal(earned(s, 'crates', 1, true, 10), 13)
  e.setSupporterUntil(start + DAY)
  const q = s.daily
  for (const slot of q.slots) e.quest(quests.get(slot.id).metric, quests.get(slot.id).goal)
  assert.equal(q.complete, true)
  assert.equal(s.pass.xp, boardXP * 1.3)
  assert.equal(s.crates, 1)
  const xp = q.slots.reduce((sum, slot) => sum + amount(quests.get(slot.id).xp, true), s.pass.xp)
  for (let i = 0; i < 2; i++) e.action({ type: 'questClaim', id: 0, value: q.day })
  assert.equal(reconcileDay(s, q.day + 1, true), 3)
  assert.equal(s.pass.xp, xp)
  assert.equal(s.crates, 1)
})

test('achievement and pass claims use supporter rewards, with no duplicate XP', () => {
  const s = blank(start)
  s.rolls = 100
  const e = new Engine(s)
  e.setSupporterUntil(start + DAY)
  const id = s.achievements.find((name) => prizes.has(name))
  const prize = prizes.get(id)
  const [item, n] = Object.entries(prize.items)[0]
  for (let i = 0; i < 2; i++) e.action({ type: 'badgeClaim', id })
  assert.equal(s.pass.xp, amount(prize.xp, true))
  assert.equal(s.potions[item], amount(n, true))
  s.pass.xp = xpFor(49)
  s.pass.claimed = 48
  const before = s.potions.luckyPotion || 0
  e.action({ type: 'claim', id: s.pass.number })
  assert.equal(s.potions.luckyPotion, before + 130)
  validate(s)
})

test('crate batches reject invalid counts, enforce season locks and deposit every drop once', () => {
  const s = blank(start)
  const e = new Engine(s)
  s.crates = s.halloweenCrates = 5
  for (const value of [0, -1, 1.2, 6, '5']) assert.equal(e.action({ type: 'openCrate', value }), undefined)
  assert.equal(e.action({ type: 'openCrate', id: 'Halloween', value: 5 }), undefined)
  assert.equal(s.crates, 5)
  e.setSupporterUntil(start + DAY)
  const drops = e.action({ type: 'openCrate', value: 5 })
  assert.equal(drops.length, 5)
  assert.equal(s.crates, 0)
  assert.equal(s.halloweenCrates, 5)
  const expected = {}
  for (const { id, quantity } of drops) expected[id] = (expected[id] || 0) + quantity
  assert.deepEqual(s.potions, expected)
  assert.equal(e.action({ type: 'openCrate' }), undefined)
  validate(s)
})

test('rarity pages sort copies by acquisition across names and legacy serial order', async () => {
  const s = blank(start)
  const stock = new Stock(s)
  const entries = groups.get('commonBgImg').entries
  for (let i = 1; i <= 100; i++) {
    const id = entries[i % 2].id
    stock.add(id, { roll: 101 - i, time: null })
    s.owned[id] = (s.owned[id] || 0) + 1
  }
  await stock.flush()
  const pages = stock.updates()
  stock.store = { async *scanStock(id) {
    for (const [[name, block], , data] of pages) if (name === id) yield [block, data]
  } }
  const { rows } = await stock.query({ sort: 'Rarity' })
  assert.deepEqual(rows.map((r) => r.roll), Array.from({ length: 72 }, (_, i) => 100 - i))
  const next = await stock.query({ sort: 'Rarity', anchor: rows.at(-1) })
  assert.equal(next.rows[0].roll, 28)
  const prev = await stock.query({ sort: 'Rarity', anchor: next.rows[0], back: true })
  assert.deepEqual(prev.rows, rows)
})

test('inventory rarity puts Discord titles and gates ahead of ungated titles', async () => {
  const s = blank(start)
  const stock = new Stock(s)
  const ids = ['creator', 'supporter', 'glitchedBgImg', 'msfuBgImg', 'seasoned', 'polarrBgImg']
    .map((id) => groups.get(id).entries[0].id)
  for (const id of [...ids].reverse()) {
    stock.add(id, { time: start })
    s.owned[id] = 1
  }
  await stock.flush()
  const pages = stock.updates()
  stock.store = { async *scanStock(id) {
    for (const [[name, block], , data] of pages) if (name === id) yield [block, data]
  } }
  const { rows } = await stock.query({ sort: 'Rarity' }, true)
  assert.deepEqual(rows.map((row) => row.id), ids)
})
