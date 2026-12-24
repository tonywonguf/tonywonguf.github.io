// The outline of the Spectre tile. Each edge gets the same point-symmetric curve,
// so neighbouring tiles still fit, and the tiling is strictly chiral (a true Spectre).
import { SPECTRE } from "./spectre.js";

export const CURVE = 0.05; // small: the 14 edges stay crisp in large pixels

/** Outline points of one tile: 14 edges, S samples per edge, curve height c. */
export function outline(c = CURVE, S = 6) {
  const pts = [];
  for (let i = 0; i < 14; i++) {
    const a = SPECTRE[i];
    const b = SPECTRE[(i + 1) % 14];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    for (let j = 0; j < S; j++) {
      const t = j / S;
      const f = c * Math.sin(2 * Math.PI * t);
      pts.push([a[0] + dx * t - dy * f, a[1] + dy * t + dx * f]);
    }
  }
  return pts;
}
