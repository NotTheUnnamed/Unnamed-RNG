import { accountInUse, discordEndpoint } from './discord.js'
import { decode } from './save.js'
import { importStock, exportStock } from './stock.js'

export class CloudSave {
  constructor(store, session, report) {
    this.store = store
    this.session = session
    this.report = report
    this.pending = new Map()
  }

  // A worker may be stopped before its pagehide message is processed. Prepare
  // a small compressed delta while the page is still active so the window can
  // send a keepalive request immediately on close.
  async prepareExit() {
    if (this.replace || this.conflict || this.sending || !this.dirty ||
        this.pending.size > 240 || typeof CompressionStream === 'undefined') return
    const { last: core, revision } = this.store
    const payload = JSON.stringify({
      core, pages: [...this.pending.values()], replace: false,
      base: this.version, version: crypto.randomUUID(), part: 0,
    })
    const stream = new Blob([payload]).stream().pipeThrough(new CompressionStream('gzip'))
    const buffer = await new Response(stream).arrayBuffer()
    if (revision === this.store.revision && this.dirty && buffer.byteLength <= 64000)
      postMessage({ exitSave: buffer, accountId: this.session.id }, [buffer])
  }

  async request(params, body) {
    const url = discordEndpoint()
    const { id, client, tab, token, proof } = this.session
    url.search = new URLSearchParams({ action: 'save', account: id, ...(client && { client }), ...(tab && { tab }), ...params })
    const headers = { Authorization: 'Bearer ' + token, 'X-Discord-Proof': proof }
    if (body) headers['Content-Type'] = 'application/json'
    const response = await fetch(url, {
      method: body ? 'POST' : 'GET', headers, cache: 'no-store', redirect: 'error',
      body: body && JSON.stringify(body), signal: AbortSignal.timeout(15000),
    })
    if (!response.ok)
      throw Object.assign(Error(response.status === 423 ? accountInUse : 'Cloud save unavailable'), { status: response.status })
    return response.json()
  }

  async open(local, now) {
    const store = this.store
    const meta = await store.get('cloud') || { version: null, revision: 0 }
    let head
    try {
      head = await this.request(this.session.tab ? { resume: '1' } : undefined)
    } catch (error) {
      if (error.status === 423) throw error
      if (!store.last || store.recovered) throw Error('Could not check this account’s save. Reconnect and retry, or play as a guest.')
      this.offline = true
      this.report('offline')
    }
    if (head && head.version !== null && (!head.version || !head.core)) throw Error('Invalid cloud save response.')
    if (head && !head.version && (meta.version || store.recovered)) throw Error('Account save unavailable. Local copy preserved. Retry later.')
    // A closed tab may have committed its upload without seeing the response.
    if (head?.version && head.version === meta.attempt) {
      meta.version = head.version
      meta.revision = meta.uploaded
    }
    if (head?.version && head.core === store.last && !store.recovered) {
      meta.version = head.version
      meta.revision = store.revision
      await store.saveSync(meta)
    }
    this.version = meta.version
    this.replace = !this.version || store.revision !== meta.revision || store.recovered
    if (head?.version && (this.version !== head.version || store.recovered || !store.last)) {
      const state = await decode(head.core, now)
      const pages = []
      let more = true
      while (more) {
        const result = await this.request({ version: head.version, offset: pages.length })
        pages.push(...result.pages)
        more = result.more
      }
      const changes = importStock(state, pages)
      // Keep divergent offline progress available via Restore backup.
      const conflict = Boolean(store.last && this.replace && !store.recovered)
      if (conflict) state.announcement = 'Another device saved progress. Its save is active. Your unsynced copy is in Restore backup on this device.'
      this.version = head.version
      await store.write(state, changes, {
        replace: 'empty', imported: conflict, cloud: { version: this.version, revision: store.revision + 1 },
      })
      this.replace = false
      local = state
    }
    store.onWrite = (changes, replace) => {
      if (replace) this.replace = true
      if (!this.replace) {
        for (const [key, , buffer] of changes)
          this.pending.set(JSON.stringify(key), buffer ? exportStock(key, buffer) : key)
      }
      if (!this.dirty && !this.conflict && !this.offline) this.report('pending')
      this.dirty = true
      this.schedule()
      this.prepareExit().catch(() => {})
    }
    if (this.session.client) this.heartbeat = setInterval(() => this.checkPresence(), 30000)
    return local
  }

  checkPresence() {
    if (this.checking || this.blocked || this.closing) return
    this.checking = this.request({ heartbeat: '1' }).catch((error) => {
      if (error.status === 423) this.disconnect()
    }).finally(() => { this.checking = null })
  }

  disconnect() {
    if (this.blocked) return
    this.blocked = true
    clearInterval(this.heartbeat)
    clearTimeout(this.timer)
    this.report('in-use')
  }

  async close() {
    this.closing = true
    clearInterval(this.heartbeat)
    await this.flush()
    await this.checking
    clearTimeout(this.timer)
    await this.request({ close: '1' }, {}).catch(() => {})
  }

  schedule(delay = 8000) {
    if (!this.timer && !this.conflict && !this.blocked && !this.closing)
      this.timer = setTimeout(() => this.flush(), delay)
  }

  async flush() {
    clearTimeout(this.timer)
    this.timer = null
    if (this.blocked) return
    if (this.sending) {
      await this.sending
      if (this.dirty && !this.failed) return this.flush()
      return
    }
    if (this.conflict) return this.report('conflict')
    if (!this.dirty || this.hold) return
    this.dirty = false
    this.failed = false
    this.sending = this.upload().then(() => {
      this.offline = false
      this.report(this.dirty ? 'pending' : 'saved')
    }).catch((error) => {
      this.offline = true
      this.dirty = this.failed = this.replace = true
      if (error.status === 423) return this.disconnect()
      this.conflict = error.status === 409
      this.report(this.conflict ? 'conflict' : 'offline')
      this.schedule(30000)
    })
    await this.sending
    this.sending = null
    this.prepareExit().catch(() => {})
  }

  async upload() {
    const { store, replace, version: base } = this
    const { revision, last: core } = store
    const version = crypto.randomUUID()
    // Capture changes before yielding. Later rolls belong to the next revision.
    const delta = [...this.pending.values()]
    this.pending.clear()
    this.replace = false
    const pages = replace ? JSON.parse(await (await store.export(revision)).text()).stock : delta
    await store.saveSync({ ...await store.get('cloud'), version: base, attempt: version, uploaded: revision })
    for (let i = 0; i <= pages.length; i += 240) {
      const part = i / 240
      const final = i + 240 >= pages.length
      const response = await this.request({}, {
        version, base, part, pages: pages.slice(i, i + 240),
        ...(final && { core, replace }),
      })
      if (final) {
        if (response.version !== version) throw Error('Missing save receipt')
        this.version = version
        await store.saveSync({ version, revision })
        break
      }
      if (response.staged !== part) throw Error('Missing inventory receipt')
    }
  }
}
