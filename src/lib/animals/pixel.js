// A small pixel surface: one byte for each cell, the value is a tone. No DOM, so the build
// draws the still pictures with the same code that draws the moving ones in the browser.
import { threshold } from "../dither.js";

// The tones, in the order of the palette of a still picture; tones.js gives the colors. 0 is clear.
export const TONES = ["ink", "deep", "shade", "body", "light", "mark", "g1", "g2", "g3", "g4", "g5", "paper", "snow", "bloom", "hole", "ring", "silk", "ray"];
export const T = Object.fromEntries(TONES.map((n, i) => [n, i + 1]));
const CHAR = { k: T.ink, d: T.deep, s: T.shade, b: T.body, l: T.light, m: T.mark, 1: T.g1, 2: T.g2, 3: T.g3, 4: T.g4, 5: T.g5, p: T.paper };

export const grid = (w, h) => ({ w, h, a: new Uint8Array(w * h) });

export function put(g, x, y, t) {
  x = Math.round(x);
  y = Math.round(y);
  if (x >= 0 && y >= 0 && x < g.w && y < g.h) g.a[y * g.w + x] = t;
}
export const at = (g, x, y) => (x >= 0 && y >= 0 && x < g.w && y < g.h ? g.a[y * g.w + x] : 0);

export function rect(g, x, y, w, h, t) {
  for (let j = Math.max(0, Math.round(y)); j < Math.min(g.h, Math.round(y) + h); j++)
    for (let i = Math.max(0, Math.round(x)); i < Math.min(g.w, Math.round(x) + w); i++) g.a[j * g.w + i] = t;
}

/** A 1 px line; every: draw one cell of n (a dotted thread). */
export function line(g, x0, y0, x1, y1, t, every = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  for (let e = dx + dy, n = 0; ; n++) {
    if (n % every === 0) put(g, x0, y0, t);
    if (x0 === x1 && y0 === y1) return;
    const e2 = 2 * e;
    if (e2 >= dy) { e += dy; x0 += sx; }
    if (e2 <= dx) { e += dx; y0 += sy; }
  }
}

/** A curve through a control point, as short lines. */
export function curve(g, x0, y0, cx, cy, x1, y1, t, every = 1, n = 6) {
  let px = x0, py = y0;
  for (let i = 1; i <= n; i++) {
    const u = i / n, v = 1 - u;
    const x = v * v * x0 + 2 * v * u * cx + u * u * x1;
    const y = v * v * y0 + 2 * v * u * cy + u * u * y1;
    line(g, px, py, x, y, t, every);
    px = x; py = y;
  }
}

/**
 * A round limb from one point to the next with a radius at each end. The light comes from the
 * upper left: ramp goes from the dark side to the lit side, with a dither between two tones.
 */
export function limb(g, x0, y0, r0, x1, y1, r1, ramp, soft = 0.5) {
  const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy || 1e-6;
  const R = Math.max(r0, r1) + 1;
  for (let y = Math.floor(Math.min(y0, y1) - R); y <= Math.max(y0, y1) + R; y++)
    for (let x = Math.floor(Math.min(x0, x1) - R); x <= Math.max(x0, x1) + R; x++) {
      const u = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / L));
      const ex = x - x0 - u * dx, ey = y - y0 - u * dy, r = r0 + (r1 - r0) * u;
      const d2 = ex * ex + ey * ey;
      if (d2 > r * r) continue;
      const lit = 0.5 - (ex * 0.45 + ey * 0.8) / (2 * r + 0.01);
      const f = lit * ramp.length - 0.5 + (threshold(x, y) - 0.5) * soft;
      put(g, x, y, ramp[Math.max(0, Math.min(ramp.length - 1, Math.round(f)))]);
    }
}

/** Rows of characters to a sprite. mirror: the rows are the left half with the middle column. */
export function sprite(text, { mirror = false } = {}) {
  let rows = text.split("\n").filter((r) => r.trim());
  const w0 = Math.max(...rows.map((r) => r.trim().length));
  rows = rows.map((r) => r.trim().padEnd(w0, "."));
  if (mirror) rows = rows.map((r) => r + [...r].slice(0, -1).reverse().join(""));
  const s = grid(rows[0].length, rows.length);
  rows.forEach((r, y) => [...r].forEach((c, x) => (s.a[y * s.w + x] = CHAR[c] ?? 0)));
  return s;
}

/** Copy a sprite. flip: left to right. clipY: rows at or below this y stay hidden. */
export function stamp(g, s, x, y, { flip = false, clipY = Infinity, clipTop = -Infinity } = {}) {
  x = Math.round(x);
  y = Math.round(y);
  for (let j = 0; j < s.h; j++) {
    const Y = y + j;
    if (Y < 0 || Y >= g.h || Y >= clipY || Y < clipTop) continue;
    for (let i = 0; i < s.w; i++) {
      const t = s.a[j * s.w + (flip ? s.w - 1 - i : i)];
      const X = x + i;
      if (t && X >= 0 && X < g.w) g.a[Y * g.w + X] = t;
    }
  }
}

// How much of the light a cell has, by its steps to the lower right edge: the edge is solid.
const FADE = [0, 1, 0.55, 0.32, 0.14];
/**
 * The low light of the season on a thing, before its outline: a rim on the lower right, and a
 * dither that ends after some cells. side = -1: for a sprite that is drawn from right to left.
 * deep: the steps that it goes in (1 = only the rim, for a flat thing like a sign).
 * air: the tone that counts as empty, for the wall of a hole that is painted in the ground.
 * A thin part (a leg, a wire) has no room for it. Eyes and white marks stay as they are.
 */
export function shine(g, side = 1, deep = FADE.length - 1, air = 0) {
  const { w, h, a } = g;
  const full = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? a[y * w + x] : 0) !== air;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const t = a[y * w + x];
      if (!t || t === T.ink || t === T.light || t === air) continue;
      let d = 1;
      while (d <= deep && full(x + side * d, y + d)) d++;
      if (d > deep || FADE[d] <= threshold(x, y)) continue;
      if (full(x - side, y - 1) && full(x - 2 * side, y - 2) && full(x - 3 * side, y - 3)) a[y * w + x] = T.ray;
    }
  return g;
}

const PAST = 8; // one size of the Bayer square, so the dither stays at its place
/** shine() for a trunk, a branch or the ground: a thing that goes on past the edge of the picture. */
export function shineOn(g) {
  const near = (v, n) => Math.max(0, Math.min(n - 1, v - PAST));
  const big = grid(g.w + 2 * PAST, g.h + 2 * PAST);
  for (let y = 0; y < big.h; y++) {
    const row = near(y, g.h) * g.w, to = y * big.w;
    big.a.set(g.a.subarray(row, row + g.w), to + PAST);
    big.a.fill(g.a[row], to, to + PAST);
    big.a.fill(g.a[row + g.w - 1], to + PAST + g.w, to + big.w);
  }
  shine(big);
  for (let y = 0; y < g.h; y++) g.a.set(big.a.subarray((y + PAST) * big.w + PAST, (y + PAST) * big.w + PAST + g.w), y * g.w);
  return g;
}

/** A 1 px outline around all that is drawn on the surface. */
export function outline(g, t = T.ink) {
  const src = g.a.slice();
  const { w, h } = g;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (src[i]) continue;
      if ((x && src[i - 1]) || (x < w - 1 && src[i + 1]) || (y && src[i - w]) || (y < h - 1 && src[i + w])) g.a[i] = t;
    }
  return g;
}

/** The upper edge of a shape, n cells deep: snow in winter, a lit edge in the other seasons. */
export function cap(g, n, t = T.snow, below = Infinity) {
  for (let x = 0; x < g.w; x++)
    for (let y = 0; y < Math.min(g.h, below); y++) {
      if (!g.a[y * g.w + x] || (y && g.a[(y - 1) * g.w + x])) continue;
      const deep = n - (threshold(x, y) > 0.62 ? 1 : 0);
      for (let k = 0; k < deep && y + k < g.h && g.a[(y + k) * g.w + x]; k++) g.a[(y + k) * g.w + x] = t;
      y += deep;
    }
}

/** Fill an area by a density function: density 0 to 1 becomes a Bayer dither. */
export function dither(g, x0, y0, w, h, t, density) {
  for (let y = Math.max(0, y0); y < Math.min(g.h, y0 + h); y++)
    for (let x = Math.max(0, x0); x < Math.min(g.w, x0 + w); x++) if (density(x, y) > threshold(x, y)) g.a[y * g.w + x] = t;
}

/** A small fixed random source, so each build gives the same picture. */
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
