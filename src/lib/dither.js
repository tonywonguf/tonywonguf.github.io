// The 8x8 Bayer ordered-dither matrix. The field shader uses the same bit formula.
// Value = bit-reverse of the interleave of (x xor y) and y, in 0..63.
export function bayer8(x, y) {
  const a = (x ^ y) & 7;
  const b = y & 7;
  return ((a & 1) << 5) | ((b & 1) << 4) | ((a & 2) << 2) | ((b & 2) << 1) | ((a & 4) >> 1) | ((b & 4) >> 2);
}

/** Threshold in (0, 1) for a pixel: a pixel with intensity above it is on. */
export const threshold = (x, y) => (bayer8(x, y) + 0.5) / 64;
