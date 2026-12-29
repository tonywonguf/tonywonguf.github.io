// The picture of the river: a cut through the water and the ground, one byte for each cell.
import { at, cap, dither, grid, limb, line, outline, shine, shineOn, put, rect, rng, stamp, T } from "../animals/pixel.js";
import { bark, grass, leaves } from "../animals/land.js";
import { threshold } from "../dither.js";
import { BEAVER, KINGFISHER } from "./sprites.js";
import { RIVER, STICKS, bedAt, poolFloor } from "./layout.js";
import { calls, createPool, drift, perched, plain, point, waved } from "./pool.js";
import { createDam, levelUp } from "./dam.js";

/** All that never moves: ground, stones, reeds, the branch and the rack of sticks. */
export function ground(L) {
  const g = grid(L.w, L.h);
  const r = rng(23);
  const [l0, l1] = L.lip, wide = L.dir > 0;
  const bed = (x) => bedAt(L, x);
  // The top of the ground in each column, and the place where it goes out in a dither.
  const { pool: { top, floor }, river: [, r1], down, last, fall: [f0, f1] } = L;
  const split = floor + 60; // on a phone: the pool is above this row, the dam below it
  const solid = wide
    ? (x, y) => (x < l0 ? y >= poolFloor(L, x) : x < l1 ? y >= top + 2 : x < r1 + 1 && (y >= bed(x) || (x > r1 - 9 && y >= down + 5)))
    : (x, y) => (x >= f1 ? y >= top - 6 + Math.sin(x) * 0.7
      : y < split ? x < f0 && y >= (x < l0 ? poolFloor(L, x) : top + 2)
      : x >= last[1] - 1 ? y >= bed(x) || (x < last[1] + 8 && y >= down + 5) : x < last[0] && y >= down - 6 + Math.sin(x / 3));
  const gone = wide ? (x, y) => (y - L.bed - 6) / 18 : (x, y) => (x < f0 && y < split ? (y - floor - 7) / 15 : (y - L.bed - 14) / 24);
  // How far each cell of the ground is from the air: the edge is lit, the inside is dark.
  const D = new Uint8Array(L.w * L.h);
  const far = (x, y) => (x < 0 || y < 0 || x >= L.w || y >= L.h ? 90 : D[y * L.w + x]);
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (solid(x, y)) D[y * L.w + x] = Math.min(90, far(x - 1, y) + 1, far(x, y - 1) + 1);
  for (let y = L.h - 1; y >= 0; y--) for (let x = L.w - 1; x >= 0; x--) if (D[y * L.w + x]) D[y * L.w + x] = Math.min(far(x, y), far(x + 1, y) + 1, far(x, y + 1) + 1);
  // The low light of the season on the rock beside a fall. It is found on the full rock, because
  // the dither below and the edge of the picture are no edge of the rock.
  const rock = grid(L.w, L.h);
  D.forEach((d, i) => { if (d) rock.a[i] = T.g3; });
  shineOn(rock);
  for (let y = 0; y < L.h; y++)
    for (let x = 0; x < L.w; x++) {
      const d = far(x, y), th = threshold(x, y);
      if (d && gone(x, y) <= th) put(g, x, y, at(rock, x, y) === T.ray ? T.ray : d < 2 ? T.g5 : d < 4 ? T.g4 : 1 - d / 22 > th ? T.g3 : 1.4 - d / 36 > th ? T.g2 : T.g1);
    }
  for (let i = 0; i < (wide ? 60 : 46); i++) {
    const x = Math.round(r() * L.w), y = Math.round(top + 22 + r() * (L.h - top - 32)), w = 2 + r() * 4;
    if (far(x, y) < 7 || far(x, y) > 40 || gone(x, y) > 0.1 || far(x + 9, y) < 7) continue;
    const s = grid(16, 10);
    limb(s, 5, 5, 1.4 + r(), 5 + w, 5, 1.4 + r(), [T.g2, T.g3, T.g4]);
    stamp(g, outline(s, T.g1), x - 4, y - 5);
  }
  const s = (x, y, t) => { if (!at(g, x, y)) put(g, x, y, t); };
  // Weeds on the floor of the pool and in the lower river.
  const weed = (x, y0, n) => { for (let k = 0; k < n; k++) { const X = x + Math.sin(k / 3 + x) * 1.6; s(X, y0 - k, T.g4); if (k % 3 === 1) s(X + (k % 2 ? 1 : -1), y0 - k, T.g4); } };
  for (let x = 6; x < l0 - 14; x += 9 + r() * 24) weed(Math.round(x), poolFloor(L, x) - 1, 6 + r() * 12);
  for (let x = L.river[0] + 22; x < L.river[1] - 24; x += 12 + r() * 26) if (Math.abs(x - L.dam) > 28) weed(Math.round(x), bedAt(L, x) - 1, 4 + r() * 7);
  // The branch of the bird comes in from the right.
  const b = grid(L.w, 110);
  const [px, py] = L.perch, end = L.branch;
  const ramp = [T.g2, T.g3, T.g4];
  limb(b, end + 6, py + 1, 4.4, px + 26, py + 14, 3, ramp);
  limb(b, px + 26, py + 14, 3, px - 6, py + 12, 1.5, ramp);
  limb(b, px + 20, py + 13, 1.6, px + 36, py + 25, 0.8, ramp);
  bark(b, 4);
  cap(b, 2);
  outline(shineOn(b));
  stamp(g, b, 0, 0);
  leaves(g, wide ? [[px + 50, py + 5, 7], [px + 36, py + 25, 5]] : [[px + 58, py + 6, 8]], 6);
  // The rack: a pole on two posts. A stick stands above it (better) or hangs below it (worse).
  const [sx, sy, pitch] = L.sticks, x1 = sx + pitch * (STICKS - 1);
  const [a, z] = [Math.min(sx, x1) - 4, Math.max(sx, x1) + 5];
  const k = grid(L.w, L.h);
  for (const x of [a + 1, z - 3]) for (let y = sy - 3; y < bed(x); y++) rect(k, x, y, 2, 1, y > L.up ? T.g2 : T.g3);
  rect(k, a, sy, z - a, 2, T.g4);
  outline(k);
  stamp(g, k, 0, 0);
  // Each log has its own ink line, so the light also finds the lower edge of a log in the heap.
  // It ends in a dither before the left side of the heap.
  const logs = shine(heap(L)), low = shine({ ...logs, a: logs.a.slice() }, 1, 1, T.ink);
  dither(logs, L.dam - 14, L.up - 8, 60, L.bed - L.up + 16, T.ray, (x, y) => (at(low, x, y) === T.ray ? (x - L.dam + 14) / 28 : 0));
  stamp(g, logs, 0, 0);
  if (!wide) grass(g, () => L.pool.top - 7, L.fall[1], L.w, 3);
  if (L.fade) {
    const half = 214;
    dither(g, 0, 0, L.w, L.h, 0, (x) => (Math.abs(x - L.w / 2) - half) / L.fade);
  }
  return g;
}

/** One scene: the two animals, the ground, and where the water is in the picture. */
export function createRiver(kind, dam) {
  const L = RIVER[kind];
  const v = { kind, L, bg: ground(L), pool: createPool(L), dam: createDam(L, dam) };
  const [x, y] = drift(v.pool);
  point(v.pool, x, y, plain(v.pool.f, x, y));
  return v;
}

const SIN = Float32Array.from({ length: 256 }, (_, i) => Math.sin((i / 256) * Math.PI * 2) * 0.5 + 0.2);
function water(g, L, x0, x1, top, floor, t, wave) {
  const edge = (x) => (L.fade ? (Math.abs(x - L.w / 2) - 214) / L.fade : 0);
  for (let x = x0; x < x1; x++) {
    const y0 = Math.round(top + wave(x)), y1 = Math.min(g.h, floor(x) + 1), e = edge(x);
    const slant = (x / 9 + Math.sin(x / 31 + t * 0.3) * 2) * 40.7 + 2560;
    for (let y = y0; y < y1; y++) {
      const i = y * g.w + x;
      if (g.a[i]) continue;
      const th = threshold(x, y), d = y - y0;
      if (e > th) continue;
      // Light comes in as slanted rays that go out with the depth.
      const ray = SIN[(slant + d * 2.04) & 255];
      g.a[i] = d < 1 ? T.light : d < 2 ? T.g5 : ray * (1 - d / 84) > th ? T.g3 : 1.25 - d / 95 > th ? T.g2 : T.g1;
    }
  }
}
/** Falling water: streaks that go down. */
function fall(g, [a, b], y0, y1, t, end = false) {
  for (let x = a; x < b; x++) {
    const k = Math.abs(Math.sin(x * 12.9898) * 43758.5453) % 1;
    for (let y = Math.round(y0 + (x === a || x === b - 1 ? 1 : 0)); y < y1; y++) {
      const u = (((y - t * 115) / 34 + k * 7) % 1 + 1) % 1;
      const th = threshold(x, y);
      if (end && (y - y0) / (y1 - y0) > 0.35 + th * 0.65) continue;
      put(g, x, y, u < 0.12 ? T.light : u < 0.3 ? T.g5 : u < 0.62 ? T.g4 : T.g3);
    }
  }
}
function foam(g, x, y, w, t, n = 26) {
  for (let i = 0; i < n; i++) {
    const u = (t * (0.9 + (i % 5) * 0.17) + i * 0.381) % 1;
    const X = x + (((i * 53) % 100) / 50 - 1) * w * (0.5 + u * 0.6);
    put(g, X, y - Math.sin(u * Math.PI) * (3 + (i % 4) * 1.6), u < 0.7 ? T.light : T.g5);
    if (i % 2) put(g, X + 1, y + (i % 3), T.g5);
  }
}

function logAt(g, x, y, a, { L = 15, wood = [T.g3, T.g5, T.paper], end = T.light } = {}) {
  const s = grid(44, 44);
  const c = Math.cos(a) * L, q = Math.sin(a) * L;
  limb(s, 22 - c, 22 - q, 3.4, 22 + c, 22 + q, 3.4, wood, 0.4);
  for (const u of [-0.55, -0.1, 0.4]) line(s, 22 + c * u, 22 + q * u, 22 + c * (u + 0.2), 22 + q * (u + 0.2), T.g3);
  limb(s, 22 + c, 22 + q, 2.6, 22 + c, 22 + q, 2.6, [end]);
  put(s, 22 + c, 22 + q, T.g3);
  outline(s);
  stamp(g, s, x - 22, y - 22);
}

// The base of the dam: old logs and branches in a heap, each with its own outline.
function heap(L) {
  const s = grid(L.w, L.h), r = rng(L.w);
  const y0 = bedAt(L, L.dam), base = L.up - 2;
  const half = (y) => 11 + (y - base) * 0.36;
  const piece = (x, y, a, len, rad, ramp, end) => {
    const c = Math.cos(a) * len, q = Math.sin(a) * len;
    limb(s, x - c, y - q, rad + 1, x + c, y + q, rad + 1, [T.ink]);
    limb(s, x - c, y - q, rad, x + c, y + q, rad, ramp, 0.7);
    if (end) { limb(s, x + c, y + q, rad - 0.4, x + c, y + q, rad - 0.4, [T.g5]); put(s, x + c, y + q, T.g2); }
  };
  for (let i = 0; i < 30; i++) {
    const y = base + 6 + r() * (y0 - base - 14), side = i % 2 ? 1 : -1;
    piece(L.dam + side * half(y) * 0.8, y, side * -(0.35 + r() * 0.7), 6 + r() * 5, 0.5, [i % 3 ? T.g3 : T.g4]);
  }
  for (let y = y0 - 1; y >= base; y -= 3.4) {
    const w = half(y), n = w > 16 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const x = L.dam + (n === 2 ? (k ? 0.48 : -0.48) * w : 0) + (Math.round(y / 3.4) % 2 ? 1 : -1) * w * 0.17 + (r() - 0.5) * 4;
      const ramp = r() > 0.6 ? [T.g1, T.g2, T.g3] : [T.g2, T.g3, T.g4];
      piece(x, y + (r() - 0.5) * 2, (r() - 0.5) * 0.34 + (r() > 0.5 ? Math.PI : 0), n === 2 ? w * 0.52 : w * 0.9, 2.1 + r() * 0.7, ramp, r() > 0.25);
    }
  }
  return s;
}
function paintDam(g, d) {
  const { L } = d;
  // The logs that passed: they are light, so each one shows.
  for (let i = 0; i < d.built; i++) logAt(g, L.dam + (i % 2 ? 2 : -2), L.up - 5 - i * 3, i % 2 ? Math.PI : 0, { L: 14 - i * 0.5, wood: [T.shade, T.body, T.light], end: T.paper });
}

function paintBeaver(g, d) {
  const { L } = d;
  const s = grid(52, 40);
  const up = d.mode === "over" ? d.u < 0.7 : d.t - d.thump < 0.07 || (d.t - d.cheer < 0.8 && Math.floor(d.t * 9) % 2 === 0);
  // It hops for a log that passed, and jumps over a log that did not. On a high dam it jumps less,
  // because the verdict is above it.
  const jump = d.mode === "over" ? Math.sin(Math.max(0, Math.min(1, (d.u - 0.1) / 0.62)) * Math.PI) * (17 - d.level * 1.6) : 0;
  const hop = d.t - d.cheer < 0.8 ? Math.round(Math.abs(Math.sin((d.t - d.cheer) * 12)) * 3) : 0;
  // The flat tail: it hits the dam one time for each few cases.
  const ty = up ? 20 : 30;
  limb(s, 21, 29, 2.4, 14, (29 + ty) / 2 + 1, 3, [T.deep]);
  limb(s, 14, (29 + ty) / 2 + 1, 3.4, 5, ty, 4, [T.deep, T.shade], 1.6);
  stamp(s, BEAVER, 15, 9 - hop);
  if (d.mode === "test" || d.mode === "float") rect(s, 41, 21, 3, 2, T.deep);
  // It looks up the river, at the log that comes.
  const flip = L.dir > 0;
  outline(shine(s, flip ? -1 : 1));
  const crest = L.up - 5 - d.level * 3;
  stamp(g, s, L.dam - (flip ? 24 : 28), crest - 33 - jump, { flip });
}

function paintSticks(g, d) {
  const [sx, sy, pitch] = d.L.sticks;
  for (let i = 0; i < STICKS; i++) {
    const x = sx + i * pitch, m = i < d.shown ? d.marks[i] : null;
    const now = i === d.shown - 1 && d.mode === "test";
    if (m === 1) { rect(g, x - 1, sy - 11, 3, 11, T.body); rect(g, x - 1, sy - 11, 1, 11, T.light); rect(g, x - 1, sy - 12, 3, 1, T.light); }
    else if (m === -1) { rect(g, x - 1, sy + 2, 3, 8, T.mark); }
    else if (m === 0) rect(g, x - 1, sy - 3, 3, 3, T.g5);
    else rect(g, x, sy - 2, 1, 2, T.g4);
    if (now) rect(g, x - 2, sy, 5, 2, T.light);
  }
}

function paintBird(g, p) {
  const b = p.bird;
  if (perched(p)) {
    const s = grid(30, 28);
    const bob = Math.floor(p.t * 0.7) % 4 === 3 ? 1 : 0;
    stamp(s, KINGFISHER, 2, 2 + bob);
    outline(shine(s, -1));
    stamp(g, s, b.x - 16, b.y - 14, { flip: true });
    return;
  }
  const s = grid(56, 56), c = 28;
  if (b.mode === "up" || b.mode === "look") {
    // Wings beat hard: it carries a lot.
    const w = Math.sin(p.t * 44) > 0 ? -1 : 1;
    limb(s, c + 1, c - 5, 3.4, c + 14, c - 5 + w * 10, 1.6, [T.deep, T.shade], 0.7);
    limb(s, c + 5, c - 1, 5.6, c + 1, c - 7, 4.4, [T.mark, T.shade, T.body], 0.3);
    limb(s, c + 9, c + 3, 2, c + 13, c + 7, 1.2, [T.deep]);
    limb(s, c - 1, c - 9, 4.6, c - 1, c - 9, 4.6, [T.shade, T.body, T.body]);
    rect(s, c - 3, c - 11, 2, 2, T.ink); put(s, c - 3, c - 11, T.light);
    rect(s, c + 1, c - 9, 3, 2, T.light);
    limb(s, c - 5, c - 7, 1.4, c - 10, c - 1, 0.6, [T.g4, T.g5]);
    limb(s, c + 2, c - 5, 3.2, c + 12, c - 5 - w * 11, 1.4, [T.shade, T.body, T.light], 0.6);
    outline(shine(s));
    stamp(g, s, b.x - c + 9, b.y - c + 3);
    return;
  }
  // Down: a dart, the bill first.
  const dx = b.to[0] - b.from[0], dy = Math.max(30, b.to[1] - b.from[1]), n = Math.hypot(dx, dy), ux = dx / n, uy = dy / n;
  const P = (k, side = 0) => [c + ux * k - uy * side, c + uy * k + ux * side];
  const L = (k0, s0, r0, k1, s1, r1, ramp) => limb(s, ...P(k0, s0), r0, ...P(k1, s1), r1, ramp, 0.4);
  L(-22, 0, 0.8, -12, 0, 2, [T.deep]);
  L(-13, -3, 1, -3, -3, 3.4, [T.shade, T.body]);
  L(-13, 3, 1, -3, 3, 3.4, [T.deep, T.shade]);
  L(-11, 0, 2.6, -1, 0, 5, [T.mark, T.body, T.body]);
  L(1, 0, 4.4, 2, 0, 4.2, [T.shade, T.body, T.body]);
  L(6, 0, 1.6, 15, 0, 0.6, [T.g4, T.g5]);
  rect(s, ...P(3, -1), 2, 2, T.ink);
  outline(shine(s));
  stamp(g, s, b.x - c - ux * 14, b.y - c - uy * 14);
}

const HALO = 15; // cells from the nearest fish to the open ring
const RING = Array.from({ length: 160 }, (_, i) => [Math.cos((i / 160) * Math.PI * 2), Math.sin((i / 160) * Math.PI * 2)]);
function paintPool(g, p) {
  const { L } = p;
  const lit = new Set(p.hits), R = p.reach * p.grow;
  for (let i = 0; i < p.f.length; i++) {
    const q = p.f[i];
    if (q.held || lit.has(i)) continue;
    const x = Math.round(q.x), y = Math.round(q.y);
    const [a, b] = waved(p, q) ? [T.light, T.paper] : q.tone < 0.5 ? [T.g4, T.g3] : q.tone < 0.88 ? [T.g5, T.g4] : [T.paper, T.g5];
    put(g, x, y, a);
    put(g, x - q.dir, y, b);
  }
  if (p.aim) {
    // The small ring goes through the last of the nearest fish, not past it. For a catch it opens,
    // and a line goes from the ring to each fish that the bird gets.
    const [ax, ay] = p.aim, O = R + HALO * p.halo;
    const inWater = (x, y) => y > L.pool.top + 1 && y < poolFloor(L, x);
    const ring = (r, t) => { for (const [c, s] of RING) if (inWater(ax + c * r, ay + s * r)) put(g, ax + c * r, ay + s * r, t); };
    if (p.lines) for (const i of p.hits) {
      const q = p.f[i], dx = q.x - ax, dy = q.y - ay, d = Math.hypot(dx, dy) || 1;
      const x = ax + (dx / d) * O, y = ay + (dy / d) * O;
      if (inWater(x, y)) line(g, x, y, x + (q.x - x) * p.lines, y + (q.y - y) * p.lines, T.g5);
    }
    if (p.halo) limb(g, ax, ay, R + 1, ax, ay, R + 1, [T.ink]);
    // Dots, so that nobody takes them for the ring of the nearest fish.
    for (const u of calls(p)) RING.forEach(([c, s], i) => { const r = O + 4 + u * 24; if (i % 5 < 2 && inWater(ax + c * r, ay + s * r)) put(g, ax + c * r, ay + s * r, u < 0.55 ? T.light : u < 0.85 ? T.g5 : T.g4); });
    ring(O + 1, T.ink);
    ring(O, T.light);
  }
  for (const i of p.hits) {
    const q = p.f[i], on = !p.aim || Math.hypot(q.x - p.aim[0], q.y - p.aim[1]) <= R + 0.01;
    rect(g, q.x - (q.dir > 0 ? 1 : 0), q.y, 2, 1, on ? T.mark : T.g5);
  }
  for (const i of p.load) { const q = p.f[i]; rect(g, q.x - 2, q.y - 1, 6, 4, T.ink); rect(g, q.x, q.y, 3, 2, T.mark); put(g, q.x - 1, q.y + (i % 2), T.mark); put(g, q.x + 2, q.y, T.light); }
  for (const r of p.rings) {
    const w = 4 + r.u * 26 * r.n;
    for (const side of [-1, 1]) rect(g, r.x + side * w - 2, L.pool.top - 1, 5 - Math.round(r.u * 3), 1, T.light);
  }
  for (const s of p.drops) put(g, s.x, s.y, T.light);
}

export function paintRiver(v, g) {
  const { L, pool: p, dam: d } = v;
  g.a.set(v.bg.a);
  const t = p.t, up = levelUp(d), wide = L.dir > 0;
  const calm = 1 - d.level / 8;
  water(g, L, L.pool.x0, L.pool.x1 + 1, L.pool.top, (x) => poolFloor(L, x), t, (x) => Math.sin(x / 11 + t * 1.6) * 0.6);
  // Above the dam, and below it: with each log of the dam the lower water is calmer.
  const [a, b] = wide ? [L.lip[1], L.dam] : [L.dam, L.fall[1] + 1];
  water(g, L, a, b, up, (x) => bedAt(L, x), t + 9, (x) => Math.sin(x / 9 - L.dir * t * 2.2) * 0.8);
  const [m, n] = wide ? [L.dam, L.river[1]] : [L.river[0], L.dam];
  water(g, L, m, n, L.down, (x) => Math.max(L.down + 3, bedAt(L, x)), t + 4, (x) => Math.sin(x / 4.2 - L.dir * t * 7) * 2.6 * calm + Math.sin(x / 2.1 + t * 9) * calm);
  // The lip of the pool, the fall, and the last fall that goes on down the page.
  for (let x = L.lip[0]; x < L.fall[0] + 2; x++) { rect(g, x, L.pool.top, 1, 2, T.g5); put(g, x, L.pool.top, T.light); }
  fall(g, L.fall, L.pool.top + 1, up + 1, t);
  fall(g, L.last, L.down, L.h, t, true);
  if (d.mode === "over") { if (d.u > 1) logAt(g, d.log.x, d.log.y, d.log.a); }
  foam(g, (L.fall[0] + L.fall[1]) / 2, up, 13, t);
  foam(g, L.dam + L.dir * 34, L.down, 9 + 5 * calm, t + 3, Math.round(6 + 18 * calm));
  paintSticks(g, d);
  paintPool(g, p);
  paintBird(g, p);
  paintDam(g, d);
  paintBeaver(g, d);
  if (d.mode !== "gone" && !(d.mode === "over" && d.u > 1)) logAt(g, d.log.x, d.log.y, d.log.a);
  for (const s of d.drops) put(g, s.x, s.y, T.light);
}
export function riverStill(kind) {
  const v = createRiver(kind);
  const g = grid(v.L.w, v.L.h);
  v.dam.log.y = levelUp(v.dam);
  paintRiver(v, g);
  return g;
}
