import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { saveTransaction } from './saves.js'

test('account saves are isolated, paged, atomic, retryable and revision checked', async (t) => {
  const { PGlite } = await import('@electric-sql/pglite').catch(() => ({}))
  if (!PGlite) return t.skip('Install backend dev dependencies to run PostgreSQL tests.')
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec(await readFile(new URL('schema.sql', import.meta.url), 'utf8'))
  const request = (account, body, params) => saveTransaction(db, account, new URLSearchParams(params), body)
  const page = (i) => ['title', i, 'checksum', 'A'.repeat(8536)]
  const version = crypto.randomUUID()
  const core = '{"format":"unnamed-rng/2","rolls":32000}'
  const first = { version, base: null, part: 0, pages: Array.from({ length: 240 }, (_, i) => page(i)) }
  assert.equal((await request('a', first)).status, 200)
  assert.equal((await request('a')).body.version, null)
  const commit = { ...first, part: 1, pages: [page(240)], core, replace: true }
  assert.equal((await request('a', commit)).body.version, version)
  assert.equal((await request('a', commit)).status, 200)
  assert.equal((await request('b')).body.version, null)
  assert.equal((await request('b', undefined, { version, offset: 0 })).status, 409)
  assert.equal((await request('a', undefined, { version, offset: 0 })).body.pages.length, 240)
  assert.deepEqual((await request('a', undefined, { version, offset: 240 })).body.pages, [page(240)])
  const update = { ...commit, base: version, version: crypto.randomUUID(), replace: false, pages: [['title', 0]] }
  await assert.rejects(request('a', update), /Incomplete save/)
  assert.deepEqual((await request('a')).body, { version, core })
  update.part = 0
  assert.equal((await request('a', update)).status, 200)
  assert.equal((await request('a', { ...update, version: crypto.randomUUID() })).status, 409)
  assert.equal((await request('a', undefined, { version, offset: 0 })).status, 409)
  const remaining = await request('a', undefined, { version: update.version, offset: 0 })
  assert.equal(remaining.body.pages.length, 240)
  assert.deepEqual(remaining.body.pages[0], page(1))
})
