// Runs in the backend's production environment. Keep connection details out of logs.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import pg from 'pg'
import { saveTransaction } from './saves.js'

const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL
if (!connectionString) throw Error('No PostgreSQL connection configured.')
const pool = new pg.Pool({ connectionString, max: 2, connectionTimeoutMillis: 15000 })
const probe = 'deploy-check-' + randomUUID()
const version = randomUUID()
const page = ['test', 0, 'test', 'A'.repeat(8536)]
const core = JSON.stringify({ format: 'unnamed-rng/2', rolls: 32000 })
const query = new URLSearchParams()
const client = { login: 'deploy-check', clientId: randomUUID() }
let installed = false
try {
  const writer = await pool.connect()
  try {
    await writer.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'))
    installed = true
    const input = { version, base: null, replace: true, part: 0, pages: [page], core }
    assert.equal((await saveTransaction(writer, probe, query, input, client)).status, 200)
    const reader = await pool.connect()
    try {
      assert.deepEqual((await saveTransaction(reader, probe, query)).body, { version, core })
      const params = new URLSearchParams({ offset: 0, version })
      assert.deepEqual((await saveTransaction(reader, probe, params)).body.pages, [page])
      const stale = { ...input, version: randomUUID() }
      assert.equal((await saveTransaction(reader, probe, query, stale)).status, 409)
      const otherClient = { login: 'deploy-check-other', clientId: randomUUID() }
      assert.equal((await saveTransaction(reader, probe, query, undefined, otherClient)).status, 423)
      assert.equal((await saveTransaction(writer, probe, query, undefined, client)).body.version, version)
      assert.equal((await saveTransaction(reader, probe, query)).body.version, version)
    } finally { reader.release() }
  } finally { writer.release() }
  console.log('Cloud schema ready. Save, load, stale-write and active-client tests passed.')
} catch (error) {
  console.error('Cloud database check failed.', error.code || error.name)
  process.exitCode = 1
} finally {
  if (installed) {
    try {
      await pool.query('DELETE FROM rng_active_clients WHERE account=$1', [probe])
      const result = await pool.query('DELETE FROM rng_saves WHERE account=$1 AND version=$2', [probe, version])
      assert.equal(result.rowCount, 1)
      console.log('Removed the temporary test save.')
    } catch {
      console.error('Could not clean up the temporary test save.')
      process.exitCode = 1
    }
  }
  await pool.end()
}
