import { defaults, validSetting, presets } from './preferences.js'
import { aliases } from './content.js'
import { groups, titles, collection, brews, packs } from './catalog.js'
import { seasonAt } from './calendar.js'
import { prizes } from './rewards.js'
import { passId, levelOf, legacyLevel, upgradePass, newPass } from './pass.js'
import { startDay, utcDay, validDaily } from './quests.js'
import { validateStockMeta } from './stock.js'

export const legacyKeys = [
  'inventory',
  'equippedItem',
  'lockedItems',
  'craftedPotions',
  'activePotionBuffs',
  'buffsDisabled',
  'buffsPausedAt',
  'unlockedAchievements',
  'rolledRarityBuckets',
  'rollCount',
  'rollCount1',
  'playTime',
  'autoRollEnabled',
  'autoRollPermanentUnlocked',
  'goodbyeSpoidStashClaimed',
  'cutsceneSkipRarityThreshold',
  'titleSkipRarityThreshold',
  'graphicsPreset',
  'reducedAnimationsEnabled',
  'audioVolume',
  'menuAudioVolume',
  'rollAudioVolume',
  'cutsceneAudioVolume',
  'titleAudioVolume',
  'toggledRarities',
]
export function blank(now) {
  return {
    version: 2,
    clock: now,
    rolls: 0,
    playMs: 0,
    next: 0,
    owned: {},
    discoveries: {},
    favorites: [],
    equipped: null,
    potions: {},
    effects: {},
    paused: 0,
    bundles: [],
    auto: false,
    unlocked: false,
    goodbye: false,
    achievements: [],
    claimedBadges: [],
    crates: 0,
    buckets: [],
    discard: [],
    history: [],
    daily: startDay(utcDay(now)),
    best: null,
    completions: 0,
    pass: newPass(seasonAt(now).number),
    archive: [],
    announcement: '',
    settings: { ...defaults },
    legacy: [],
  }
}
const nat = (n) => Number.isSafeInteger(n) && n >= 0
const count = (n) => (nat(Number(n)) ? Number(n) : 0)
const array = (x) => (Array.isArray(x) ? x : [])
const strings = (x) => array(x).filter((v) => typeof v === 'string')
const record = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)
const parsed = (x) => {
  try {
    return JSON.parse(x)
  } catch {
    return x
  }
}
const names = new Map()
for (const t of collection) if (!t.r.pass && !names.has(t.name)) names.set(t.name, t)

function lookup(row) {
  const title = String(row?.title ?? row ?? '').trim()
  const raw = row?.rarityClass
  const r = groups.get(Object.hasOwn(aliases, raw) ? aliases[raw] : raw)
  if (r?.pass) return
  return r
    ? r.entries.find((t) => t.name === title) ||
        (r.type === title || r.entries.length === 1 ? r.entries[0] : undefined)
    : names.get(title) || collection.find((t) => !t.r.pass && t.r.type === title)
}
export function migrate(data, now) {
  if (!record(data)) throw Error('Invalid save file')
  const d = Object.fromEntries(
    legacyKeys.filter((k) => Object.hasOwn(data, k)).map((k) => [k, parsed(data[k])]),
  )
  const s = blank(now)
  s.rolls = Math.max(count(d.rollCount), count(d.rollCount1))
  s.playMs = count(d.playTime) * 1000
  if (Object.keys(d).length) s.daily = startDay(utcDay(now), (s.rolls ^ s.playMs) >>> 0)
  s.achievements = [...new Set(strings(d.unlockedAchievements))]
  s.buckets = [...new Set(strings(d.rolledRarityBuckets))]
  s.discard = strings(d.toggledRarities)
  s.goodbye = d.goodbyeSpoidStashClaimed === true
  s.unlocked = d.autoRollPermanentUnlocked === true || d.autoRollEnabled === true
  s.auto = d.autoRollEnabled === true
  s.paused = d.buffsDisabled ? Math.min(count(d.buffsPausedAt), now) || now : 0
  for (const [id, n] of Object.entries(d.craftedPotions || {}))
    if (brews.has(id)) s.potions[id] = count(n)
  for (const b of array(d.activePotionBuffs)) {
    const p = brews.get(b?.potionId)
    if (p && count(b.expiresAt) > (s.paused || now))
      s.effects[p.id] = {
        end: count(b.expiresAt),
        uses: p.consumeOnRoll ? count(b.usesRemaining) || p.consumeUses || 1 : 0,
      }
  }
  const locks = d.lockedItems || {}
  const favorite = new Set()
  const copies = []
  const equipped = lookup(d.equippedItem)
  const equippedRoll = d.equippedItem?.rolledAt
  for (const [index, row] of array(d.inventory).entries()) {
    if (!row) continue
    const t = lookup(row)
    if (!t) {
      s.legacy.push({
        name: String(row.title ?? row),
        rarity: String(row.rarityClass || ''),
        roll: count(row.rolledAt),
      })
      continue
    }
    const id = t.id
    const locked = !!(
      locks[row.inventoryId] ||
      locks[index] ||
      locks['idx-' + index] ||
      locks[row.title + '::' + row.rolledAt] ||
      row.locked
    )
    if (locked) favorite.add(id)
    copies.push({
      id,
      locked,
      roll: nat(row.rolledAt) ? row.rolledAt : null,
      luck: Number.isFinite(row.luckValue) ? Math.max(0, row.luckValue) : null,
      time: null,
      equipped: equipped?.id === id && nat(equippedRoll) && equippedRoll === row.rolledAt,
    })
    s.owned[id] = (s.owned[id] || 0) + 1
    s.discoveries[id] ??= {
      roll: count(row.rolledAt),
      luck: Number.isFinite(row.luckValue) ? row.luckValue : 1,
    }
    if (!s.best || t.r.rank > titles.get(s.best).r.rank) s.best = id
    if (!s.buckets.includes(t.r.bucket)) s.buckets.push(t.r.bucket)
  }
  s.favorites = [...favorite]
  if (equipped && s.owned[equipped.id]) s.equipped = equipped.id
  Object.defineProperty(s, 'originalCopies', { value: copies })
  if (d.graphicsPreset === 'potato') Object.assign(s.settings, presets['Maximum Performance'])
  s.settings.reduced = !!d.reducedAnimationsEnabled || d.graphicsPreset === 'reduced'
  for (const [to, from] of Object.entries({
    volume: 'audioVolume',
    menu: 'menuAudioVolume',
    roll: 'rollAudioVolume',
    scene: 'cutsceneAudioVolume',
    music: 'titleAudioVolume',
  })) {
    if (Number.isFinite(d[from])) s.settings[to] = Math.max(0, Math.min(100, Math.round(100 * d[from])))
  }
  if (d.cutsceneSkipRarityThreshold != null)
    s.settings.threshold = Math.min(5e10, count(d.cutsceneSkipRarityThreshold))
  s.settings.skip = Math.min(5e10, count(d.titleSkipRarityThreshold))
  if (
    (d.inventory != null && !Array.isArray(d.inventory)) ||
    (d.craftedPotions != null && !record(d.craftedPotions)) ||
    s.legacy.length
  )
    s.announcement =
      'Some original data needs review. The old save has been left intact. See Data / Save.'
  return s
}
function requireValid(ok) {
  if (!ok) throw Error('Save validation failed. Your current progress is unchanged.')
}
export function validate(s) {
  requireValid(record(s) && s.version === 2 && record(s.pass) && record(s.settings))
  for (const key of ['clock', 'rolls', 'playMs', 'next', 'paused', 'completions'])
    requireValid(nat(s[key]))
  requireValid(s.clock < 8e15 && s.paused <= s.clock && s.next <= s.clock + 505)
  for (const k of ['auto', 'unlocked', 'goodbye']) requireValid(typeof s[k] === 'boolean')
  for (const k of ['favorites', 'achievements', 'buckets', 'bundles', 'discard'])
    requireValid(
      Array.isArray(s[k]) && strings(s[k]).length === s[k].length && new Set(s[k]).size === s[k].length,
    )
  for (const k of ['owned', 'discoveries', 'potions', 'effects']) requireValid(record(s[k]))
  for (const [id, n] of Object.entries(s.owned))
    requireValid(titles.has(id) && nat(n) && s.discoveries[id])
  for (const [id, v] of Object.entries(s.discoveries))
    requireValid(titles.has(id) && nat(v?.roll) && Number.isFinite(v.luck))
  requireValid(
    s.favorites.every((id) => titles.has(id)) &&
      (!s.equipped || (s.owned[s.equipped] && titles.has(s.equipped))) &&
      (!s.best || titles.has(s.best)),
  )
  for (const [id, n] of Object.entries(s.potions)) requireValid(brews.has(id) && nat(n))
  for (const [id, b] of Object.entries(s.effects))
    requireValid(
      brews.has(id) && nat(b?.end) && nat(b.uses) && !!b.uses === !!brews.get(id).consumeOnRoll,
    )
  s.daily ??= startDay(utcDay(s.clock))
  requireValid(validDaily(s.daily, s.clock))
  s.crates ??= Number(s.daily.complete)
  s.claimedBadges ??= []
  requireValid(
    nat(s.crates) &&
      Array.isArray(s.claimedBadges) &&
      new Set(s.claimedBadges).size === s.claimedBadges.length &&
      s.claimedBadges.every((name) => prizes.has(name)),
  )
  const p = s.pass
  requireValid(nat(p.xp))
  upgradePass(p)
  requireValid(p.curve === 2)
  requireValid(
    nat(p.number) &&
      p.number === seasonAt(s.clock).number &&
      nat(p.xp) &&
      nat(p.claimed) &&
      p.claimed <= levelOf(p.xp),
  )
  requireValid(
    s.bundles.every((k) => packs.has(k)) && s.completions <= p.number && (!s.auto || s.unlocked),
  )
  requireValid(
    (s.owned[passId] || 0) === (s.completions ? 1 : 0) &&
      !s.discoveries[passId] === !s.completions &&
      (p.claimed < 200 || s.completions),
  )
  requireValid(
    Array.isArray(s.archive) &&
      s.archive.length <= 60 &&
      s.archive.every(
        (a) =>
          nat(a?.number) &&
          a.number < p.number &&
          nat(a.xp) &&
          (a.curve === 2 ? levelOf(a.xp) : legacyLevel(a.xp)) === a.level &&
          nat(a.auto),
      ),
  )
  requireValid(
    Array.isArray(s.history) &&
      s.history.length <= 80 &&
      s.history.every((h) => titles.has(h?.id) && nat(h.roll) && Number.isFinite(h.luck)),
  )
  requireValid(
    Array.isArray(s.legacy) &&
      s.legacy.every(
        (l) => typeof l?.name === 'string' && typeof l.rarity === 'string' && nat(l.roll),
      ) &&
      typeof s.announcement === 'string',
  )
  s.settings = { ...defaults, ...s.settings }
  for (const k of Object.keys(defaults)) requireValid(validSetting(k, s.settings[k]))
  requireValid(validateStockMeta(s))
  return s
}
const utf8 = new TextEncoder()
async function digest(payload) {
  const bytes = await crypto.subtle.digest('SHA-256', utf8.encode(payload))
  return Array.from(new Uint8Array(bytes), (v) => v.toString(16).padStart(2, '0')).join('')
}
export async function encode(s) {
  const payload = JSON.stringify(s)
  return JSON.stringify({ format: 'unnamed-rng/2', sha256: await digest(payload), payload })
}
export async function decode(text, now, legacy = false) {
  if (legacy && text.trim().startsWith('U2FsdGVkX1'))
    text = await (await import('./legacy.js')).decrypt(text)
  const obj = JSON.parse(text)
  if (
    legacy &&
    !obj.format &&
    !obj.version &&
    (Array.isArray(parsed(obj.inventory)) ||
      nat(Number(obj.rollCount)) ||
      record(parsed(obj.craftedPotions)))
  )
    return validate(migrate(obj, now))
  requireValid(obj.format === 'unnamed-rng/2' && obj.sha256 === (await digest(obj.payload)))
  return validate(JSON.parse(obj.payload))
}
