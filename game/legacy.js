// Compatibility only. CryptoJS 4.1 used OpenSSL's salted EVP_BytesToKey
// with MD5 for the old downloadable saves. New files use SHA-256.
function md5(bytes) {
  const buf = new Uint8Array((bytes.length + 72) & ~63)
  buf.set(bytes)
  buf[bytes.length] = 128
  const view = new DataView(buf.buffer)
  view.setUint32(buf.length - 8, bytes.length * 8, true)
  let state = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476]
  const shift = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21]
  for (let j = 0; j < buf.length; j += 64) {
    let [a, b, c, d] = state
    for (let i = 0; i < 64; i++) {
      const f =
        i < 16 ? (b & c) | (~b & d) : i < 32 ? (d & b) | (~d & c) : i < 48 ? b ^ c ^ d : c ^ (b | ~d)
      const k = (i < 16 ? i : i < 32 ? 5 * i + 1 : i < 48 ? 3 * i + 5 : 7 * i) % 16
      const n = shift[(i >> 4) * 4 + (i % 4)]
      const x =
        (a + f + view.getUint32(j + 4 * k, true) + Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296)) |
        0
      const v = b + ((x << n) | (x >>> (32 - n)))
      a = d
      d = c
      c = b
      b = v | 0
    }
    state = [a, b, c, d].map((v, i) => (state[i] + v) | 0)
  }
  state.forEach((v, i) => view.setInt32(i * 4, v, true))
  return buf.slice(0, 16)
}
export async function decrypt(text) {
  const raw = Uint8Array.from(atob(text.trim()), (x) => x.charCodeAt(0))
  const salt = raw.slice(8, 16),
    phrase = new TextEncoder().encode('ImpeachedGlazer')
  let block = [],
    key = []
  for (let i = 0; i < 3; i++) {
    block = md5(new Uint8Array([...block, ...phrase, ...salt]))
    key.push(...block)
  }
  const aes = await crypto.subtle.importKey('raw', new Uint8Array(key.slice(0, 32)), 'AES-CBC', false, [
    'decrypt',
  ])
  return new TextDecoder().decode(
    await crypto.subtle.decrypt(
      { name: 'AES-CBC', iv: new Uint8Array(key.slice(32)) },
      aes,
      raw.slice(16),
    ),
  )
}
