// Only the verified session supplies the account key. Inventory pages are
// immutable during a read revision. A stale device cannot replace a newer save.
let pool
export async function saveRequest(req, res, account, query, login) {
  const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL
  if (!connectionString) return res.status(503).json({ error: 'Cloud saves are not configured.' })
  const clientId = query.get('client') || ''
  const tabId = query.get('tab') || ''
  if ((clientId && !uuid.test(clientId)) || (tabId && !uuid.test(tabId)) || (query.has('close') && req.method !== 'POST'))
    return res.status(invalid.status).json(invalid.body)
  try {
    const { Pool } = await import('pg')
    pool ??= new Pool({ connectionString, max: 3, idleTimeoutMillis: 10000, connectionTimeoutMillis: 5000 })
    const client = await pool.connect()
    try {
      let body = req.method === 'POST' ? req.body : undefined
      if (Buffer.isBuffer(body)) {
        const { gunzipSync } = await import('node:zlib')
        body = JSON.parse(gunzipSync(body, { maxOutputLength: 4_000_000 }).toString())
      }
      const result = await saveTransaction(client, account, query, body, { login, clientId, tabId })
      return res.status(result.status).json(result.body)
    } finally { client.release() }
  } catch {
    return res.status(503).json({ error: 'Cloud saves are temporarily unavailable.' })
  }
}

const invalid = { status: 400, body: { error: 'Invalid save request.' } }
const stale = { status: 409, body: { error: 'Another device updated this save.' } }
const inUse = { status: 423, body: { error: 'This Discord account is already playing on another client.' } }
const ok = (body) => ({ status: 200, body })
const uuid = /^[0-9a-f-]{36}$/
const batch = 240

export async function saveTransaction(db, account, query, body, active) {
  await db.query('BEGIN')
  try {
    const result = await accountSave(db, account, query, body, active)
    await db.query('COMMIT')
    return result
  } catch (error) {
    await db.query('ROLLBACK')
    throw error
  }
}

async function accountSave(db, account, query, body, active) {
  if (active) {
    const { login, clientId, tabId = '' } = active
    if (query.has('close')) {
      const released = await db.query('DELETE FROM rng_active_clients WHERE account=$1 AND login=$2 AND client=$3',
        [account, login, clientId])
      if (!released.rowCount || !body?.version) return ok({ closed: true })
    } else {
      // Lock this account through the save transaction. A denied join leaves the active client intact.
      const resume = Boolean(clientId && tabId && query.has('resume') && body === undefined && !query.has('offset'))
      const claimed = await db.query(`INSERT INTO rng_active_clients (account, login, client, tab, expires)
        VALUES ($1, $2, $3, $4, clock_timestamp() + interval '3 minutes')
        ON CONFLICT (account) DO UPDATE SET login=$2, client=$3, tab=$4, expires=clock_timestamp() + interval '3 minutes'
        WHERE rng_active_clients.expires <= clock_timestamp()
           OR (rng_active_clients.login=$2 AND (rng_active_clients.client=$3
                OR ($5 AND (rng_active_clients.tab=$4 OR rng_active_clients.client=''))))`,
        [account, login, clientId, tabId, resume])
      if (!claimed.rowCount) return inUse
      if (query.has('heartbeat')) return ok({ active: true })
    }
  }
  if (body === undefined) {
    if (!query.has('offset')) {
      const { rows } = await db.query('SELECT version, core FROM rng_saves WHERE account=$1', [account])
      return ok(rows[0] || { version: null })
    }
    const offset = Number(query.get('offset'))
    if (!Number.isSafeInteger(offset) || offset < 0 || !uuid.test(query.get('version'))) return invalid
    const { rows } = await db.query(`
      SELECT p.page FROM rng_saves s LEFT JOIN LATERAL (
        SELECT page FROM rng_pages WHERE account=s.account ORDER BY name, block LIMIT $3 OFFSET $4
      ) p ON true WHERE s.account=$1 AND s.version=$2`, [account, query.get('version'), batch, offset])
    if (!rows.length) return stale
    return ok({ pages: rows.map((r) => r.page).filter(Boolean), more: rows.length === batch })
  }
  const { version, base, pages, part, core, replace } = body || {}
  if (!uuid.test(version) || (base !== null && !uuid.test(base)) || base === version ||
      !Number.isInteger(part) || part < 0 || part > 4096 || !Array.isArray(pages) || pages.length > batch ||
      pages.some((p) => !Array.isArray(p) || typeof p[0] !== 'string' || p[0].length > 256 ||
        !Number.isSafeInteger(p[1]) || p[1] < 0 ||
        !(p.length === 2 || (p.length === 4 && typeof p[3] === 'string' && p[3].length === 8536)))) return invalid
  if (core === undefined) {
    // Large imports stage separate requests below the function body limit.
    await db.query(`INSERT INTO rng_uploads(account,version,part,pages) VALUES ($1,$2,$3,$4)
      ON CONFLICT (account,version,part) DO UPDATE SET pages=excluded.pages`,
      [account, version, part, JSON.stringify(pages)])
    return ok({ staged: part })
  }
  if (typeof core !== 'string' || !core.startsWith('{"format":"unnamed-rng/2",') ||
      typeof replace !== 'boolean' || (!base && !replace)) return invalid
  const change = base
    ? await db.query('UPDATE rng_saves SET version=$2, core=$3 WHERE account=$1 AND version=$4 RETURNING version',
      [account, version, core, base])
    : await db.query('INSERT INTO rng_saves(account,version,core) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING version',
      [account, version, core])
  if (!change.rows.length) {
    const result = await db.query('SELECT version FROM rng_saves WHERE account=$1', [account])
    return result.rows[0]?.version === version ? ok({ version }) : stale
  }
  if (replace) await db.query('DELETE FROM rng_pages WHERE account=$1', [account])
  if (part) {
    const result = await db.query('SELECT count(*) AS n FROM rng_uploads WHERE account=$1 AND version=$2 AND part<$3',
      [account, version, part])
    if (Number(result.rows[0].n) !== part) throw Error('Incomplete save')
  }
  await db.query(`
      WITH changes AS (
        SELECT page->>0 AS name, (page->>1)::bigint AS block, page FROM (
          SELECT jsonb_array_elements(pages) AS page FROM rng_uploads
            WHERE account=$1 AND version=$2 AND part<$3
          UNION ALL SELECT jsonb_array_elements($4::jsonb)
        ) items
      ), removed AS (
        DELETE FROM rng_pages p USING changes c WHERE p.account=$1 AND p.name=c.name
          AND p.block=c.block AND jsonb_array_length(c.page)=2
      )
      INSERT INTO rng_pages(account,name,block,page)
      SELECT $1,name,block,page FROM changes WHERE jsonb_array_length(page)=4
      ON CONFLICT (account,name,block) DO UPDATE SET page=excluded.page`,
      [account, version, part, JSON.stringify(pages)])
  await db.query(`DELETE FROM rng_uploads WHERE account=$1 AND (version=$2 OR created < now() - interval '1 day')`,
    [account, version])
  return ok({ version })
}
