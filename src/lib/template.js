// The Spectre tile as triangles for the GPU. Each edge gets the same point-symmetric curve,
// so neighbouring tiles still fit, and the tiling is strictly chiral (a true Spectre).
import { SPECTRE } from "./spectre.js";

export const CURVE = 0.05; // small: the 14 edges stay crisp at 3 px per dither pixel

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

/** Triangles of the curved Spectre tile. */
export const template = (c = CURVE) => earClip(outline(c));

/** Ear clipping of a simple polygon. Returns a flat Float32Array of triangle corners. */
export function earClip(P) {
  const area = P.reduce((s, p, i) => {
    const q = P[(i + 1) % P.length];
    return s + p[0] * q[1] - q[0] * p[1];
  }, 0);
  const idx = P.map((_, i) => i);
  if (area < 0) idx.reverse();
  const cross = (o, a, b) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const inTri = (p, a, b, c) =>
    cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  const out = [];
  let guard = 0;
  while (idx.length > 3 && guard++ < 10000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i + idx.length - 1) % idx.length];
      const ib = idx[i];
      const ic = idx[(i + 1) % idx.length];
      const [a, b, c] = [P[ia], P[ib], P[ic]];
      if (cross(a, b, c) <= 1e-12) continue;
      let ok = true;
      for (const j of idx) {
        if (j === ia || j === ib || j === ic) continue;
        if (inTri(P[j], a, b, c)) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      out.push(a, b, c);
      idx.splice(i, 1);
      cut = true;
      break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push(P[idx[0]], P[idx[1]], P[idx[2]]);
  return new Float32Array(out.flat());
}

