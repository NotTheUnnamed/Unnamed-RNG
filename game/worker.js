import { Engine } from './engine.js'
import { Store } from './storage.js'
import { decode, validate } from './save.js'
import { passId } from './pass.js'

const store = new Store()
let game,
  timer,
  lastEvent,
  offset = 0,
  chain = Promise.resolve(),
  stopped = false
// Wall time includes sleep. A monotonic lower bound prevents a backward
// clock adjustment from freezing the cooldown or reopening a season.
let reference = 0,
  mark = performance.now()
function clock() {
  const tick = performance.now()
  const time = Math.max(Date.now() + offset, reference + Math.floor(tick - mark))
  mark = tick
  reference = time
  return time
}
const yieldTask = () => new Promise((resolve) => setTimeout(resolve, 0))
function stop(error) {
  stopped = true
  clearTimeout(timer)
  postMessage({ error: error.message || 'Unable to save progress. Check available browser storage.' })
}
function enqueue(msg) {
  clearTimeout(timer)
  chain = chain
    .then(() => {
      if (!stopped) return step(msg)
    })
    .catch(stop)
}
self.onmessage = ({ data }) => enqueue(data)
function schedule() {
  clearTimeout(timer)
  const s = game.s
  const delay = game.running ? (game.hidden ? 10000 : Math.max(5, s.next - clock())) : 15000
  const until = Math.min(
    game.calendar.next,
    game.end,
    game.expiry,
    ...game.drops.map((x) => x.until || x.at),
  )
  timer = setTimeout(() => enqueue({ type: 'tick' }), Math.max(5, Math.min(delay, until - clock())))
}

async function step(msg) {
  const { type } = msg
  if (type === 'init') {
    if (game) return
    offset = msg.offset || 0
    const s = await store.open(msg.legacy, clock())
    reference = Math.max(reference, s.clock)
    game = new Engine(s)
    game.hidden = msg.hidden
  }
  if (type === 'time') offset = msg.offset
  const now = Math.max(game.s.clock, clock())
  const previous = game.s.rolls,
    completed = game.s.completions
  while (!game.advance(now)) await yieldTask()
  if (type === 'import' || type === 'restore') {
    try {
      const raw = type === 'restore' ? await store.get('backup') : msg.value
      const restored = await decode(raw, now, true)
      if (restored.clock > now + 300000) throw Error('Save is ahead of the clock. Check device time.')
      // Restores replace progress, but a final claim can never be re-opened.
      restored.bundles = [...new Set([...restored.bundles, ...game.s.bundles])]
      restored.goodbye ||= game.s.goodbye
      restored.auto = false
      const next = new Engine(restored)
      next.advance(now)
      const current = game.s
      if (current.pass.number === restored.pass.number && current.pass.claimed > restored.pass.claimed) {
        restored.pass.claimed = current.pass.claimed
        restored.pass.xp = Math.max(restored.pass.xp, current.pass.xp)
      }
      if (current.completions) {
        restored.completions = Math.max(restored.completions, current.completions)
        restored.owned[passId] = 1
        restored.discoveries[passId] ??= current.discoveries[passId]
      }
      next.playing = game.playing
      next.hidden = game.hidden
      next.note('Save restored. Auto Roll is paused.')
      validate(next.s)
      game = next
    } catch (e) {
      game.note('Import failed · ' + e.message)
      msg.type = 'invalid'
    }
  } else game.action(msg)
  const s = game.s
  const changed = previous !== s.rolls
  const important =
    type !== 'tick' || changed || game.notes.length || s.announcement || game.key !== lastEvent
  lastEvent = game.key
  if (important || game.playing || !store.last) {
    await store.write(
      s,
      type === 'backup' ? true : ['import', 'restore'].includes(msg.type) ? 'before' : false,
    )
  }
  if (type === 'backup') game.note('Backup saved on this device')
  if (type === 'export') postMessage({ file: store.last })
  if (s.completions > completed && type !== 'import' && type !== 'restore')
    game.results.push({ id: passId, first: true, roll: s.rolls })
  if (important || game.playing) {
    postMessage({
      state: s,
      kind: msg.type,
      offset,
      drops: game.drops,
      notes: game.notes,
      results: game.results,
      changed,
    })
  }
  game.notes = []
  game.results = []
  schedule()
}
