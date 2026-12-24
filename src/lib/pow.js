// Proof of work for the guest book. The page solves it and the store checks it with this file.
// It is synchronous because crypto.subtle needs a promise for each hash, and that is slower
// than the hash itself.

const K = new Uint32Array(64);
const START = new Uint32Array(8);
// The constants of SHA-256: the first 32 bits of the fractions of the cube roots (K) and the
// square roots (START) of the first primes.
for (let n = 2, i = 0; i < 64; n++) {
  let prime = true;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) prime = false;
  if (!prime) continue;
  if (i < 8) START[i] = (Math.sqrt(n) % 1) * 2 ** 32;
  K[i++] = (Math.cbrt(n) % 1) * 2 ** 32;
}

const W = new Uint32Array(64);
const utf8 = new TextEncoder();
const turn = (x, n) => (x >>> n) | (x << (32 - n));

/** SHA-256 of a text (UTF-8) or of bytes. Gives 32 bytes. */
export function sha256(input) {
  const bytes = typeof input === "string" ? utf8.encode(input) : input;
  const size = Math.ceil((bytes.length + 9) / 64) * 64;
  const block = new Uint8Array(size);
  block.set(bytes);
  block[bytes.length] = 0x80;
  const view = new DataView(block.buffer);
  view.setUint32(size - 4, bytes.length * 8);
  const h = START.slice();
  for (let at = 0; at < size; at += 64) {
    for (let i = 0; i < 16; i++) W[i] = view.getUint32(at + i * 4);
    for (let i = 16; i < 64; i++) {
      const x = W[i - 15];
      const y = W[i - 2];
      W[i] = W[i - 16] + (turn(x, 7) ^ turn(x, 18) ^ (x >>> 3)) + W[i - 7] + (turn(y, 17) ^ turn(y, 19) ^ (y >>> 10));
    }
    let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], k = h[7];
    for (let i = 0; i < 64; i++) {
      const one = (k + (turn(e, 6) ^ turn(e, 11) ^ turn(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
      const two = ((turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      k = g;
      g = f;
      f = e;
      e = (d + one) | 0;
      d = c;
      c = b;
      b = a;
      a = (one + two) | 0;
    }
    h[0] += a;
    h[1] += b;
    h[2] += c;
    h[3] += d;
    h[4] += e;
    h[5] += f;
    h[6] += g;
    h[7] += k;
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) out[i] = h[i >> 2] >>> (24 - (i % 4) * 8);
  return out;
}

/** The first `bytes` bytes of the hash as hex, for the lists and keys of the store. */
export const shortHash = (text, bytes = 6) =>
  [...sha256(text).subarray(0, bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** True when SHA-256 of `ticket:nonce` starts with `bits` zero bits. */
export function isSolved(ticket, nonce, bits) {
  const hash = sha256(`${ticket}:${nonce}`);
  let zeros = 0;
  for (const byte of hash) {
    zeros += byte ? Math.clz32(byte) - 24 : 8;
    if (byte) break;
  }
  return zeros >= bits;
}

/**
 * Tries `tries` numbers from `from`. Gives the nonce, or -1 when none of them is correct.
 * The page calls it again with `from + tries` in a new task, so no call blocks the page.
 */
export function solve(ticket, bits, from = 0, tries = 500) {
  for (let nonce = from; nonce < from + tries; nonce++) if (isSolved(ticket, nonce, bits)) return nonce;
  return -1;
}
