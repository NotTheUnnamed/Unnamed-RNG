// Compatibility verifier for the two-step v1 prompt. Its only privilege is
// access to a separate in-memory simulation. These hashes are public in v1.
const hashes = {
  code: new Uint8Array([
    139, 162, 24, 82, 93, 41, 228, 251, 10, 236, 122, 182, 206, 9, 216, 84, 201, 163, 175, 42, 70, 72,
    225, 238, 175, 32, 142, 152, 17, 142, 117, 74,
  ]),
  password: new Uint8Array([
    207, 201, 240, 27, 109, 169, 248, 187, 143, 207, 230, 226, 132, 22, 238, 94, 179, 163, 117, 13, 74,
    178, 147, 78, 34, 19, 176, 133, 64, 140, 118, 52,
  ]),
}
const encoder = new TextEncoder()
export async function verifySecret(step, value) {
  const expected = hashes[step]
  if (!expected) return false
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)))
  let delta = 0
  for (let i = 0; i < expected.length; i++) delta |= expected[i] ^ digest[i]
  return delta === 0
}
