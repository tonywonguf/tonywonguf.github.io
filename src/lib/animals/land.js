// Small parts of the landscape that more than one scene uses.
import { at, cap, grid, outline, put, stamp, sprite, rng, T } from "./pixel.js";

const LEAF = [
  sprite(`
  ...55
  .5544
  55443
  4443.
  33...
  `),
  sprite(`
  .5...
  554..
  5544.
  .4443
  ..433
  `),
  sprite(`
  .55..
  5544.
  .4443
  ...3.
  `),
];

/** Bunches of leaves: [x, y, radius] each. Each bunch has its own small surface. */
export function leaves(g, bunches, seed) {
  const r = rng(seed);
  for (const [x, y, R] of bunches) {
    const W = Math.ceil(R * 1.5) + 6, H = Math.ceil(R * 0.7) + 6;
    const l = grid(W * 2, H * 2);
    for (let i = 0; i < Math.round(R * 3.2); i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R;
      stamp(l, LEAF[Math.floor(r() * 3)], W + Math.cos(a) * d * 1.5 - 2, H + Math.sin(a) * d * 0.7 - 2, { flip: r() > 0.5 });
    }
    // The lower side of a bunch is in shadow.
    for (let i = Math.round(H + R * 0.15) * l.w; i < l.a.length; i++) if (l.a[i]) l.a[i] = Math.max(T.g2, l.a[i] - 1);
    cap(l, 1, T.snow, H);
    for (let i = 0; i < R * 0.6; i++) {
      const X = Math.round(W + (r() - 0.5) * R * 2.2), Y = Math.round(H + (r() - 0.5) * R);
      if (at(l, X, Y) && at(l, X + 1, Y + 1)) { put(l, X, Y, T.bloom); put(l, X + 1, Y, T.bloom); put(l, X, Y + 1, T.bloom); }
    }
    outline(l);
    stamp(g, l, x - W, y - H);
  }
}

/** Short grooves in the wood. */
export function bark(g, seed) {
  const r = rng(seed);
  for (let i = 0; i < g.w * 2.4; i++) {
    const x = Math.floor(r() * g.w), y = Math.floor(r() * g.h);
    const n = 3 + Math.floor(r() * 6);
    const tall = at(g, x, y - 12) && at(g, x, y + 12);
    for (let k = 0; k < n; k++) {
      const X = tall ? x : x + k, Y = tall ? y + k : y;
      if (at(g, X, Y) && at(g, X, Y - 2) && at(g, X, Y + 2)) put(g, X, Y, k % 5 === 4 ? T.g4 : T.g1);
    }
  }
}

/** Blades of grass on a ground line. */
export function grass(g, ground, x0, x1, seed, t = T.g5) {
  const r = rng(seed);
  for (let x = x0; x < x1; x += 2 + Math.floor(r() * 5)) {
    const y = ground(x), n = 1 + Math.floor(r() * 3);
    for (let k = 0; k <= n; k++) put(g, x + (k > 1 ? (r() > 0.5 ? 1 : -1) : 0), y - k, t);
  }
}
