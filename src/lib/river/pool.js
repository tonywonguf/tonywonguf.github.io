// The shoal and the kingfisher. A search gives the nearest fish at the moment of the tap; the
// shoal stands still until the bird has them, so the ring is exact in each frame that shows it.
import { rng } from "../animals/pixel.js";
import { CATCH, FISH, poolFloor } from "./layout.js";

const TAU = Math.PI * 2;
export function createPool(L, n = FISH) {
  const r = rng(41);
  const f = Array.from({ length: n }, (_, i) => {
    const lobe = i % 9 < 5 ? 0 : i % 9 < 8 ? 1 : 2;
    return { lobe, a: r() * TAU, d: Math.sqrt(0.05 + 0.95 * r()), w: 0.75 + r() * 0.5, p: r() * TAU, tone: r(), x: 0, y: 0, ox: 0, oy: 0, vx: 0, vy: 0, dir: 1, held: false, drop: false };
  });
  const p = { L, f, t: 3, s: 3, drops: [], rings: [], bird: { x: L.perch[0], y: L.perch[1], mode: "sit", u: 0, from: L.perch, to: L.perch }, aim: null, hits: [], reach: 0, grow: 1, load: [], lines: 0, halo: 0, wave: null, call: true };
  swim(p, 0);
  return p;
}

// Three groups that turn on their own centers and reach over the full pool.
const LOBES = [[0.37, 0.52, 0.34, 0.4, 0.42], [0.72, 0.5, 0.22, 0.34, -0.5], [0.13, 0.62, 0.15, 0.27, 0.6]];
function home(p, q) {
  const { x0, x1, top, floor } = p.L.pool;
  const W = x1 - x0, H = floor - top;
  const [cx, cy, rx, ry, w] = LOBES[q.lobe];
  const a = q.a + p.s * w * q.w;
  const wave = 1 + 0.07 * Math.sin(a * 3 + p.s * 0.5 + q.lobe) + 0.05 * Math.sin(q.p + p.s * 2);
  const x = x0 + W * (cx + Math.sin(p.s * 0.21 + q.lobe * 2) * 0.03) + Math.cos(a) * q.d * rx * W * wave;
  const y = top + H * (cy + Math.sin(p.s * 0.3 + q.lobe) * 0.03) + Math.sin(a + 0.35 * Math.cos(a)) * q.d * ry * H * wave;
  return [x, y, -Math.sin(a) * w];
}
export function swim(p, dt) {
  p.s += dt;
  const { x0, x1, top } = p.L.pool;
  for (const q of p.f) {
    if (q.held || q.drop) continue;
    const [x, y, v] = home(p, q);
    q.vx *= 1 - Math.min(1, dt * 5);
    q.vy *= 1 - Math.min(1, dt * 5);
    q.ox = (q.ox + q.vx * dt) * (1 - Math.min(1, dt * 1.4));
    q.oy = (q.oy + q.vy * dt) * (1 - Math.min(1, dt * 1.4));
    q.x = Math.max(x0 + 2, Math.min(x1 - 6, x + q.ox));
    q.y = Math.max(top + 5, Math.min(poolFloor(p.L, q.x) - 2, y + q.oy));
    q.dir = Math.abs(q.vx) > 14 ? Math.sign(q.vx) : Math.sign(v);
  }
}
/** The k nearest without the engine: for the still picture, and until the engine is there. */
export const plain = (points, x, y, k = CATCH) =>
  points.map((q, index) => ({ index, distance: Math.hypot(q.x - x, q.y - y) })).sort((a, b) => a.distance - b.distance || a.index - b.index).slice(0, k);

export function point(p, x, y, hits) {
  p.aim = [x, y];
  p.hits = hits.map((h) => h.index);
  p.reach = hits.at(-1)?.distance ?? 0;
  p.lines = p.halo = 0;
}
export const inPool = ({ pool }, x, y) => [Math.max(pool.x0 + 14, Math.min(pool.x1 - 22, x)), Math.max(pool.top + 12, Math.min(pool.floor - 18, y))];
/** Where the ring is when nobody points at the water. */
export const drift = ({ L, t }) => inPool(L, L.pool.x1 * (0.45 + 0.26 * Math.sin(t * 0.37)), L.pool.top + 56 + 22 * Math.sin(t * 0.53));
/** The sign that the water can be tapped: two rings that go out from the ring, each from 0 to 1. They
    show until somebody taps (call = false), and not while the bird works. */
export const calls = (p) => (p.call && p.aim && p.bird.mode === "sit" && !p.load.length ? [0, 0.5].map((late) => (p.t * 0.5 + late) % 1) : []);
export const diving = (p) => ["look", "down", "grab"].includes(p.bird.mode);
/** The bird is on its branch: it can also look at the water from there. */
export const perched = ({ bird: b, L }) => b.mode === "sit" || (b.mode === "look" && b.x === L.perch[0] && b.y === L.perch[1]);

// Before the bird dives: a wave of light passes each fish, then lines go to the nearest ones.
const WAVE = 0.22, LINES = [0.12, 0.3], LOOK = 0.5;
export const BAND = 11;
/** The wave touches this fish now. */
export const waved = (p, q) => p.wave !== null && Math.abs(Math.hypot(q.x - p.aim[0], q.y - p.aim[1]) - p.wave) < BAND;

export function strike(p, x, y, hits) {
  letGo(p, true);
  point(p, x, y, hits);
  p.grow = 0;
  p.wave = 0;
  Object.assign(p.bird, { mode: "look", u: 0, from: [p.bird.x, p.bird.y], to: [x, y] });
}
function letGo(p, all) {
  for (const i of all ? p.load.splice(0) : p.load.splice(0, 1)) {
    const q = p.f[i];
    q.held = false;
    Object.assign(q, { drop: true, vx: (((i * 37) % 17) - 8) * 3 - 14, vy: -26 - (i % 5) * 5 });
  }
}
function splash(p, x, n, force = 1) {
  const { top } = p.L.pool;
  for (let i = 0; i < n; i++) p.drops.push({ x, y: top - 1, vx: (((i * 29 + n) % 21) - 10) * 4.2 * force, vy: -(20 + ((i * 47) % 60)) * force });
  p.rings.push({ x, u: 0, n: force });
}
/** One step to the result, for a page with reduced motion. */
export function jump(p, x, y, hits) {
  letGo(p, true);
  for (const q of p.f) Object.assign(q, { drop: false, held: false });
  swim(p, 0);
  point(p, x, y, hits);
  p.grow = p.lines = p.halo = 1;
}
export function stepPool(p, dt) {
  p.t += dt;
  const b = p.bird;
  const { top } = p.L.pool;
  b.u += dt;
  if (diving(p)) p.grow = Math.min(1, p.grow + dt / 0.16);
  else swim(p, dt);
  if (b.mode === "look") {
    const { x0, x1, floor } = p.L.pool;
    const far = Math.hypot(Math.max(b.to[0] - x0, x1 - b.to[0]), Math.max(b.to[1] - top, floor - b.to[1]));
    p.wave = b.u < WAVE ? (b.u / WAVE) * far : null;
    p.halo = Math.min(1, b.u / 0.1);
    p.lines = Math.max(0, Math.min(1, (b.u - LINES[0]) / (LINES[1] - LINES[0])));
    if (b.u >= LOOK) Object.assign(b, { mode: "down", u: 0 });
  } else if (b.mode === "down") {
    const u = Math.min(1, b.u / 0.3), e = u * u, y0 = b.y;
    // A short hop up from the branch, then straight down to the place.
    b.x = b.from[0] + (b.to[0] - b.from[0]) * (u * 0.55 + e * 0.45);
    b.y = b.from[1] + (b.to[1] - b.from[1]) * e * u - Math.sin(Math.min(1, u * 1.5) * Math.PI) * 7;
    if (y0 < top && b.y >= top) splash(p, b.x, 26);
    if (u === 1) Object.assign(b, { mode: "grab", u: 0 });
  } else if (b.mode === "grab" && b.u > 0.13) {
    for (const i of p.hits) p.f[i].held = true;
    p.load = [...p.hits];
    p.hits = [];
    // All others go out of the way.
    for (const q of p.f) {
      const dx = q.x - b.x, dy = q.y - b.y, d = Math.hypot(dx, dy) || 1, k = Math.max(0, 1 - d / 62);
      if (!q.held) { q.vx += (dx / d) * k * k * 250; q.vy += (dy / d) * k * k * 200; }
    }
    p.aim = null;
    Object.assign(b, { mode: "up", u: 0, from: [b.x, b.y] });
  } else if (b.mode === "up") {
    const u = Math.min(1, b.u / 0.62), e = 1 - (1 - u) ** 2, y0 = b.y, [px, py] = p.L.perch;
    const cx = b.from[0] + (px - b.from[0]) * 0.25, cy = py - 26;
    b.x = (1 - e) ** 2 * b.from[0] + 2 * (1 - e) * e * cx + e * e * px;
    b.y = (1 - e) ** 2 * b.from[1] + 2 * (1 - e) * e * cy + e * e * py;
    if (y0 >= top && b.y < top) splash(p, b.x, 30, 1.15);
    if (u === 1) Object.assign(b, { mode: "sit", u: 0 });
  } else if (b.mode === "sit" && p.load.length && b.u > 1) {
    letGo(p);
    b.u -= 0.045;
  }
  // The caught fish hang at the bill as one bunch, and the last ones come a little later.
  const [bx, by] = bill(p);
  p.load.forEach((i, j) => {
    const q = p.f[i], k = 1 - Math.exp(-dt * (34 - j * 1.1));
    const a = j * 2.4, r = 2.1 * Math.sqrt(j);
    q.x += (bx - 2 + Math.cos(a) * r * 1.15 - q.x) * k;
    q.y += (by + 9 + Math.sin(a) * r - q.y) * k;
  });
  for (const q of p.f) {
    if (!q.drop) continue;
    q.vy += 230 * dt;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    if (q.y < top + 3) continue;
    q.drop = false;
    const [hx, hy] = home(p, q);
    q.ox = q.x - hx; q.oy = q.y - hy; q.vx = 0; q.vy = 50;
    splash(p, q.x, 3, 0.55);
  }
  for (const d of p.drops) { d.vy += 230 * dt; d.x += d.vx * dt; d.y += d.vy * dt; }
  p.drops = p.drops.filter((d) => d.y < top + 1);
  for (const r of p.rings) r.u += dt / 0.7;
  p.rings = p.rings.filter((r) => r.u < 1);
}
/** The point of the bill: it looks to the left on the branch. */
export const bill = (p) => (perched(p) ? [p.bird.x - 13, p.bird.y - 9] : [p.bird.x, p.bird.y + 4]);
export const lively = (p) => p.bird.mode !== "sit" || p.load.length || p.drops.length || p.f.some((q) => q.drop);
