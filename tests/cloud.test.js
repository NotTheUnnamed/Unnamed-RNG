import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CloudSave } from '../game/cloud.js'
import { blank, encode } from '../game/save.js'
import { Stock } from '../game/stock.js'

const now = Date.UTC(2026, 11, 17)
const disconnected = async () => { throw Error('offline') }

test('a failed initial fetch never seeds a blank account, but a verified local cache works offline', async () => {
  const local = blank(now)
  const store = { get: async () => ({ version: 'remote', revision: 1 }), revision: 1 }
  const status = []
  const cloud = new CloudSave(store, {}, (message) => status.push(message))
  cloud.request = disconnected
  await assert.rejects(cloud.open(local, now), /Reconnect/)
  assert.equal(store.onWrite, undefined)
  store.last = await encode(local)
  assert.equal(await cloud.open(local, now), local)
  assert.deepEqual(status, ['offline'])
})

test('a duplicate-client rejection cannot fall back to a cached account save', async () => {
  const local = blank(now)
  const store = { last: await encode(local), get: async () => ({ version: 'remote', revision: 1 }), revision: 1 }
  const cloud = new CloudSave(store, {}, () => assert.fail('No sync status should be posted.'))
  cloud.request = async () => { throw Object.assign(Error('Account already open'), { status: 423 }) }
  await assert.rejects(cloud.open(local, now), { status: 423 })
  assert.equal(store.onWrite, undefined)
})

test('a divergent device is backed up before replacement and incomplete inventory cannot replace it', async () => {
  const local = blank(now)
  local.rolls = 32000
  const remote = blank(now)
  new Stock(remote)
  remote.rolls = 32001
  const writes = []
  const store = {
    revision: 3, last: await encode(local), get: async () => ({ version: 'older', revision: 2 }),
    write: async (...args) => writes.push(args),
  }
  const cloud = new CloudSave(store, {}, () => {})
  let pages = [['bad']]
  cloud.request = async ({ offset } = {}) => offset === undefined
    ? { version: 'newer', core: await encode(remote) }
    : { pages, more: false }
  await assert.rejects(cloud.open(local, now), /inventory/)
  assert.equal(writes.length, 0)
  pages = []
  const next = await cloud.open(local, now)
  assert.equal(next.rolls, 32001)
  assert.equal(writes[0][2].imported, true)
  assert.deepEqual(writes[0][2].cloud, { version: 'newer', revision: 4 })
})
