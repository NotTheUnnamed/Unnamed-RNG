import { groups, playable } from './catalog.js'

const words = new Uint32Array(4096)
let cursor = words.length
function word() {
  if (cursor === words.length) {
    crypto.getRandomValues(words)
    cursor = 0
  }
  return words[cursor++]
}
// Reject the incomplete interval at the top of the 32 or 53 bit range.
export function integer(n, next = word) {
  const size = n <= 4294967296 ? 4294967296 : 9007199254740992
  const limit = size - (size % n)
  let x
  do {
    x = size === 4294967296 ? next() : (next() >>> 11) * 4294967296 + next()
  } while (x >= limit)
  return x % n
}

// Independent successes with rarest-first arbitration. The probability of
// reaching item i is the product of all previous failure probabilities.
// Keep that product as a rational. Only ambiguous boundary words require
// an additional digit of randomness, even for 1 in 50 billion.
const normal = [...groups.values()].filter((r) => !r.gate).sort((a, b) => b.rank - a.rank)
const gated = [...groups.values()].filter((r) => r.gate).sort((a, b) => b.rank - a.rank)
export function chance(r, bonus) {
  const den = Math.round(r.odds * 100)
  if (!den || (r.id !== 'heartBgImg' && den < 100 + bonus)) return 0
  return r.bucket === 'under100' ? 100 : Math.min(den, 100 + bonus)
}
function below(first, cut, next, digits) {
  let i = 0
  let w = first,
    digit = cut.first,
    rem = cut.rem
  while (w === digit) {
    if (!rem) return false
    const x = rem << 32n
    digit = Number(x / cut.den)
    rem = x % cut.den
    w = digits[i] ?? (digits[i] = next())
    i++
  }
  return w < digit
}
export function compile(bonus = 0, eventKey = '') {
  const active = eventKey.split('|'),
    cuts = []
  // Fractional bonuses need the same integer scale on both sides of each
  // probability, including the separate gated draws.
  const scale = Number.isInteger(bonus) ? 1 : 10
  const hits = (r) => Math.round(chance(r, bonus) * scale)
  const outcomes = (r) => Math.round(r.odds * 100) * scale
  let num = 1n,
    den = 1n,
    fallback = null,
    rarest = null
  for (const r of normal) {
    if (!playable(r, active)) continue
    rarest ??= r
    const hit = hits(r)
    if (!hit) continue
    if (!fallback || r.rank < fallback.rank) fallback = r
    const base = BigInt(outcomes(r))
    num *= base - BigInt(hit)
    den *= base
    const scaled = (den - num) << 32n
    cuts.push({ r, first: Number(scaled / den), rem: scaled % den, den })
  }
  const specials = gated
    .map((r) => ({ r, hit: hits(r), base: outcomes(r) }))
    .filter((x) => x.hit)
  return { cuts, specials, fallback: fallback || rarest }
}
export function sample(table, number, descendent = false, next = word) {
  if (descendent) {
    const v = integer(1332, next)
    if (v < 7) return groups.get(v < 3 ? 'unknownBgImg' : 'destitBgImg').entries[0]
  }
  const { cuts, specials, fallback } = table
  const w = next()
  let a = 0,
    b = cuts.length,
    digits
  while (a < b) {
    const mid = (a + b) >>> 1
    if (w < cuts[mid].first || (w === cuts[mid].first && below(w, cuts[mid], next, (digits ??= []))))
      b = mid
    else a = mid + 1
  }
  let winner = cuts[a]?.r
  for (const { r, hit, base } of specials) {
    if (winner && winner.rank >= r.rank) break
    if (number % r.gate === 0 && integer(base, next) < hit) {
      winner = r
      break
    }
  }
  const entries = (winner || fallback).entries
  return entries[entries.length === 1 ? 0 : integer(entries.length, next)]
}
