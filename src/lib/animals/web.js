// The web of Kumodesu: 156 bundles (one skill each) on the threads, and the spider that gets
// the ones that fit. State and picture only; the caller gives the scores.
import { cap, grid, put, line, curve, limb, rect, stamp, outline, shine, shineOn, dither, rng, T } from "./pixel.js";
import { SPIDER_ABDOMEN, SPIDER_HEAD, COCOON } from "./sprites.js";
import { bark, leaves } from "./land.js";
import { threshold } from "../dither.js";

const SPOKES = 20;
const RINGS = 8;
export const COUNT = 156;
const RUN = 320; // cells each second
const REST = [[-13, 21], [-25, 10], [-27, -7], [-17, -22], [13, 21], [25, 10], [27, -7], [17, -22]];
const HIP = [[-5, 5], [-7, 3], [-7, 0], [-5, -3], [5, 5], [7, 3], [7, 0], [5, -3]];

// rows: the place of the first picked bundle and the step to the next one. On a phone the picked
// bundles hang on one thread below the web, with the name at the right. On a desktop they come to
// the words of the visitor, with the name at the left.
export const LAYOUT = {
  wide: { w: 460, h: 176, hub: [306, 90], rx: 104, ry: 76, door: [168, 90], rows: { x: 174, y: 113, step: 14 } },
  narrow: { w: 216, h: 191, hub: [108, 88], rx: 93, ry: 69, door: [108, 0], rows: { x: null, y: 159, step: 11 } },
};
const CHAR = { wide: 2.35, narrow: 3.45 }; // cells for one letter of a small label

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const out3 = (u) => 1 - (1 - u) ** 3;

function wood(kind, L) {
  const g = grid(L.w, L.h);
  const ramp = [T.g2, T.g3, T.g3, T.g4];
  if (kind === "wide") {
    limb(g, 440, 260, 15, 438, 90, 15, ramp);
    limb(g, 438, 90, 15, 442, 14, 12, ramp);
    limb(g, 442, 14, 12, 446, -10, 6, ramp);
    limb(g, 438, 46, 11, 380, 14, 7, ramp);
    limb(g, 380, 14, 7, 300, 9, 5, ramp);
    limb(g, 300, 9, 5, 224, 14, 3, ramp);
    limb(g, 224, 14, 3, 188, 11, 1.6, ramp);
    limb(g, 432, 136, 9, 412, 150, 4, ramp);
    limb(g, 412, 150, 4, 400, 148, 1.6, ramp);
  } else {
    // The branches leave air below the field with the words; only the thread goes up to it.
    limb(g, 226, 12, 9, 176, 16, 4, ramp);
    limb(g, 176, 16, 4, 146, 14, 1.6, ramp);
    limb(g, 226, 40, 12, 210, 200, 7, ramp);
    limb(g, -8, 13, 7, 34, 17, 3.4, ramp);
    limb(g, 34, 17, 3.4, 64, 15, 1.4, ramp);
    limb(g, -4, 20, 9, 4, 200, 4, ramp);
  }
  bark(g, 5);
  cap(g, 2, T.snow, 60);
  outline(shineOn(g));
  leaves(g, kind === "wide" ? [[194, 13, 9], [234, 12, 10], [318, 10, 11], [392, 18, 12], [430, 24, 14], [448, 12, 7], [404, 147, 7]] : [[14, 18, 9], [46, 15, 7], [168, 15, 7], [200, 19, 10]], 7);
  // On a phone the trees go out before the next scene. On a desktop the tree goes on into it.
  if (kind === "narrow") dither(g, 0, L.h - 24, L.w, 24, 0, (x, y) => (y - L.h + 24) / 22);
  return g;
}

export function createWeb(kind) {
  const L = LAYOUT[kind];
  const r = rng(11);
  const spokes = Array.from({ length: SPOKES }, (_, i) => ((i + (r() - 0.5) * 0.45) / SPOKES) * Math.PI * 2 - Math.PI / 2 + 0.16);
  const ring = Array.from({ length: RINGS }, (_, i) => 0.27 + (i / (RINGS - 1)) * 0.69);
  const nodes = [];
  spokes.forEach((a, s) =>
    ring.forEach((q, k) => {
      const f = q * (1 + (r() - 0.5) * 0.045);
      nodes.push({ s, k, x: L.hub[0] + Math.cos(a) * f * L.rx, y: L.hub[1] + Math.sin(a) * f * L.ry, a, dx: 0, dy: 0 });
    }),
  );
  // Each skill gets a fixed node, mixed over the web; four nodes stay empty.
  const order = nodes.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const w = {
    kind, L, t: 0, nodes, spokes, order: order.slice(0, COUNT), bg: wood(kind, L),
    heat: new Float32Array(COUNT), ripples: [], pulses: [], picks: [], queue: [],
    sp: { x: L.hub[0], y: L.hub[1], path: [], feet: [], look: [0, 1], blink: 2, wait: 0, grab: null, gait: 0 },
  };
  w.sp.feet = REST.map(([x, y]) => ({ x: w.sp.x + x, y: w.sp.y + y, fx: 0, fy: 0, tx: 0, ty: 0, u: 1 }));
  return w;
}

export const nodeOf = (w, skill) => w.nodes[w.order[skill]];

/** The skill whose bundle is nearest to a cell, or -1. */
export function skillAt(w, x, y, reach = 7) {
  let best = -1, d = reach * reach;
  for (let i = 0; i < COUNT; i++) {
    const n = nodeOf(w, i);
    const q = (n.x - x) ** 2 + (n.y - y) ** 2;
    if (q < d) { d = q; best = i; }
  }
  return best;
}

export function ripple(w, x, y, amp) {
  w.ripples.push({ x, y, amp, t: w.t });
  if (w.ripples.length > 5) w.ripples.shift();
}

/** The place of the picked bundle k. chars: the length of the longest name below the web. */
export function spot(w, k, chars = 8) {
  const { rows, hub } = w.L;
  return { x: rows.x ?? Math.round(Math.max(hub[0] - 74, hub[0] - (chars * CHAR.narrow) / 2 - 5)), y: rows.y + k * rows.step };
}

/**
 * Names that show at their bundles, so that a square reads as a skill: the best scores first, then
 * some known ones. A name that would cover the spider, the wood or an other name stays away.
 */
export function tags(w, names, rest, n = w.kind === "wide" ? 5 : 4) {
  const { hub, h, rows } = w.L;
  const side = w.kind === "wide" ? 126 : 78; // inside a screen of 320 px on a phone
  const tall = w.kind === "wide" ? 7 : 10;
  const gone = new Set([...w.picks.filter((p) => !p.up).map((p) => p.i), ...w.queue.map((q) => q.i)]);
  const order = [...w.heat.keys()].filter((i) => w.heat[i] > 0.45).sort((a, b) => w.heat[b] - w.heat[a] || a - b);
  const out = [];
  for (const i of [...order, ...rest]) {
    if (out.length === n) break;
    if (i < 0 || gone.has(i) || out.some((t) => t.i === i)) continue;
    const at = nodeOf(w, i);
    const half = (names[i].length * CHAR[w.kind]) / 2 + 2;
    const y = at.y + 4;
    const free = Math.abs(at.x - hub[0]) + half < side && at.y > hub[1] - w.L.ry + 10 && y + tall < Math.min(h, rows.x ? h : rows.y) - 2 &&
      (Math.abs(at.x - hub[0]) > 27 + half || Math.abs(y + tall / 2 - hub[1]) > 25 + tall / 2) &&
      out.every((t) => Math.abs(t.x - at.x) > half + t.half + 2 || Math.abs(t.y - y) > tall + 3);
    if (free) out.push({ i, x: at.x, y, half });
  }
  return out;
}

function pathTo(w, x, y) {
  const { hub, rx, ry } = w.L;
  const s = w.sp;
  const ang = (px, py) => Math.atan2((py - hub[1]) / ry, (px - hub[0]) / rx);
  const far = (px, py) => Math.hypot((px - hub[0]) / rx, (py - hub[1]) / ry);
  const turn = Math.abs(((ang(x, y) - ang(s.x, s.y) + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
  return far(s.x, s.y) > 0.22 && far(x, y) > 0.22 && turn > 1 ? [hub.slice(), [x, y]] : [[x, y]];
}

/**
 * A new prompt. score: one number for each skill, picks: the skills to get, in order.
 * jump: no motion, the result is there at once. chars: the length of the longest name.
 */
export function ask(w, score, picks, { jump = false, amp = 3, chars = 8 } = {}) {
  let top = 0;
  for (const v of score) top = Math.max(top, v);
  for (let i = 0; i < COUNT; i++) w.heat[i] = top > 0 ? score[i] / top : 0;
  const keep = new Set(picks);
  for (const p of w.picks) if (!keep.has(p.i)) p.up = true;
  w.picks = w.picks.filter((p) => !p.up || !jump);
  const slot = (i) => spot(w, picks.indexOf(i), chars);
  for (const p of w.picks) if (!p.up) p.slot = slot(p.i);
  w.queue = picks.filter((i) => !w.picks.some((p) => p.i === i && !p.up)).map((i) => ({ i, slot: slot(i) }));
  const [dx, dy] = w.L.door;
  if (!jump) {
    w.pulses.push({ t: w.t, amp });
    ripple(w, dx, dy, amp);
    w.sp.wait = Math.max(w.sp.wait, w.queue.length ? 0.16 : 0);
    w.sp.grab = null;
    w.sp.path = w.queue.length ? [] : pathTo(w, ...w.L.hub);
    return;
  }
  for (const q of w.queue) w.picks.push({ i: q.i, slot: q.slot, u: 1, up: false });
  w.queue = [];
}

export const landed = (w) => w.picks.filter((p) => !p.up && p.u >= 0.82).map((p) => p.i);
export const busy = (w) => w.queue.length > 0 || w.sp.grab !== null || w.sp.path.length > 0 || w.picks.some((p) => (p.up ? p.u > 0 : p.u < 1)) || w.ripples.length > 0;

function stepSpider(w, dt) {
  const s = w.sp;
  s.blink -= dt;
  if (s.blink < -0.12) s.blink = 2 + ((w.t * 7.3) % 3);
  if (s.wait > 0) {
    s.wait -= dt;
    if (s.wait <= 0 && s.grab !== null) {
      const q = w.queue.shift();
      s.grab = null;
      if (q) {
        const n = nodeOf(w, q.i);
        w.picks.push({ i: q.i, slot: q.slot, u: 0, up: false });
        ripple(w, n.x, n.y, 2);
      }
      if (!w.queue.length) { s.path = pathTo(w, ...w.L.hub); s.wait = 0.25; }
    }
  } else if (s.path.length) {
    let left = RUN * dt;
    while (left > 0 && s.path.length) {
      const [x, y] = s.path[0];
      const d = Math.hypot(x - s.x, y - s.y);
      const go = s.path.length === 1 ? Math.min(left, Math.max(d * dt * 14, 24 * dt)) : left;
      if (d <= go || d < 0.7) { s.x = x; s.y = y; s.path.shift(); left -= d; }
      else { s.x += ((x - s.x) / d) * go; s.y += ((y - s.y) / d) * go; left = 0; }
    }
    if (!s.path.length && w.queue.length) { s.grab = w.queue[0].i; s.wait = 0.16; }
  } else if (w.queue.length) {
    const n = nodeOf(w, w.queue[0].i);
    s.path = pathTo(w, n.x, n.y - 13); // the head comes to the bundle
  }
  const goal = w.queue.length ? nodeOf(w, w.queue[0].i) : null;
  if (goal && s.path.length) s.look = [Math.sign(Math.round((goal.x - s.x) / 14)), Math.sign(Math.round((goal.y - s.y) / 14))];
  else if (s.grab !== null) s.look = [0, 1];
  const free = s.feet.filter((f) => f.u < 1).length;
  let can = 4 - free;
  s.feet.forEach((f, k) => {
    const tx = s.x + REST[k][0], ty = s.y + REST[k][1];
    if (f.u < 1) {
      f.u = Math.min(1, f.u + dt / 0.075);
      f.x = f.fx + (f.tx - f.fx) * f.u;
      f.y = f.fy + (f.ty - f.fy) * f.u - Math.sin(f.u * Math.PI) * 3;
      return;
    }
    const d = Math.hypot(tx - f.x, ty - f.y);
    if (d > (s.path.length ? 8 : 3) && can > 0) {
      const lead = s.path.length ? 0.6 : 0;
      Object.assign(f, { fx: f.x, fy: f.y, tx: tx + (tx - f.x) * lead, ty: ty + (ty - f.y) * lead, u: 0 });
      can--;
    }
    // A foot never stays far behind on a fast run.
    if (d > 30) { f.x = tx; f.y = ty; }
  });
}

export function stepWeb(w, dt) {
  w.t += dt;
  w.ripples = w.ripples.filter((q) => w.t - q.t < 1.5);
  w.pulses = w.pulses.filter((q) => w.t - q.t < 0.4);
  for (const n of w.nodes) {
    n.dx = n.dy = 0;
    for (const q of w.ripples) {
      const age = w.t - q.t;
      const far = Math.hypot(n.x - q.x, n.y - q.y);
      const lag = age - far / 420;
      if (lag < 0) continue;
      const v = q.amp * Math.exp(-lag * 4.2) * Math.sin(lag * 34);
      n.dx -= Math.sin(n.a) * v;
      n.dy += Math.cos(n.a) * v;
    }
  }
  for (const p of w.picks) p.u = clamp(p.u + (p.up ? -dt / 0.22 : dt / 0.5), 0, 1);
  w.picks = w.picks.filter((p) => !p.up || p.u > 0);
  stepSpider(w, dt);
}

const layer = grid(96, 88);
export function paintSpider(g, s, t) {
  layer.a.fill(0);
  const ox = Math.round(s.x) - 48, oy = Math.round(s.y) - 42;
  const bob = s.path.length ? (Math.floor(t * 16) % 2) : Math.floor(t * 1.6) % 2;
  const cx = 48, cy = 42 + (s.path.length ? bob : 0);
  for (let k = 0; k < 8; k++) {
    const f = s.feet[k];
    const hx = cx + HIP[k][0], hy = cy + HIP[k][1];
    const fx = f.x - ox, fy = f.y - oy;
    const side = k < 4 ? -1 : 1;
    // The knee stands out to the side and up, as with a real spider.
    const mx = hx + (fx - hx) * 0.52 + side * 5, my = hy + (fy - hy) * 0.46 - (k % 4 < 2 ? 6 : 5);
    line(layer, hx, hy, mx, my, T.shade);
    line(layer, hx, hy + 1, mx, my + 1, T.shade);
    line(layer, mx, my, fx, fy, T.body);
    line(layer, mx + side, my, fx + side, fy, T.body);
    // The side of the leg that looks to the light.
    line(layer, Math.max(mx, mx + side), my, Math.max(fx, fx + side), fy, T.ray, side > 0 ? 1 : 2);
    rect(layer, mx, my, 2, 2, T.light);
    rect(layer, fx, fy, 2, 1, T.light);
  }
  stamp(layer, SPIDER_ABDOMEN, cx - 10, cy - 17 - (s.path.length ? 0 : bob));
  // An ink line keeps the head apart from the back.
  const hx = cx - 9, hy = cy - 4;
  for (let i = 3; i < 16; i++) put(layer, hx + i, hy - 1, T.deep);
  stamp(layer, SPIDER_HEAD, hx, hy);
  const [lx, ly] = s.look;
  for (const e of [hx + 3, hx + 11]) {
    if (s.blink < 0) { rect(layer, e, hy + 5, 5, 1, T.ink); continue; }
    rect(layer, e, hy + 3, 5, 5, T.ink);
    put(layer, e, hy + 3, T.body); put(layer, e + 4, hy + 3, T.body);
    put(layer, e, hy + 7, T.body); put(layer, e + 4, hy + 7, T.body);
    rect(layer, e + 1 + (lx > 0 ? 1 : lx < 0 ? 0 : 0), hy + 4 + (ly > 0 ? 1 : 0), 2, 2, T.light);
  }
  put(layer, hx + 8, hy + 2, T.ink); put(layer, hx + 10, hy + 2, T.ink);
  outline(shine(layer));
  stamp(g, layer, ox, oy);
}

/**
 * The low light of the season on the threads: full at the lower right edge of the web, and a
 * dither that ends before the hub. Only cells that a thread changed take it, not the wood.
 */
function glint(g, { L, bg }) {
  const [hx, hy] = L.hub;
  for (let y = hy; y < Math.min(L.h, hy + L.ry * 1.4); y++)
    for (let x = hx; x < Math.min(L.w, hx + L.rx * 1.4); x++) {
      const i = y * L.w + x;
      const u = ((x - hx) / L.rx + (y - hy) / L.ry) * Math.SQRT1_2;
      if (g.a[i] !== bg.a[i] && (u - 0.05) / 0.6 > threshold(x, y)) g.a[i] = T.ray;
    }
}

export function paintWeb(w, g) {
  const { L, nodes, spokes } = w;
  g.a.set(w.bg.a);
  const [hx, hy] = L.hub;
  const N = (s, k) => nodes[((s + SPOKES) % SPOKES) * RINGS + k];
  const X = (n) => n.x + n.dx, Y = (n) => n.y + n.dy;
  // The thread from the words of the visitor to the web, and the pulse that runs on it.
  const door = L.door;
  const edge = N(L.door[1] === 0 ? 0 : 15, RINGS - 1);
  line(g, door[0], door[1], X(edge), Y(edge), T.g5);
  spokes.forEach((a, s) => {
    let px = hx + Math.cos(a) * 9, py = hy + Math.sin(a) * 8;
    for (let k = 0; k < RINGS; k++) {
      const n = N(s, k);
      line(g, px, py, X(n), Y(n), T.g4);
      px = X(n); py = Y(n);
    }
    // The frame threads go on to the wood or out of the picture.
    const far = s % 2 ? 1.12 : 1.34;
    // Below the web they end above the names of the picked skills.
    const reach = Math.sin(a) > 0 ? Math.min(far, Math.max(1, ((L.rows.x ? L.h : L.rows.y - 2) - hy) / (Math.sin(a) * L.ry))) : far;
    line(g, px, py, hx + Math.cos(a) * L.rx * reach, hy + Math.sin(a) * L.ry * reach, T.g3);
  });
  for (let k = 0; k < RINGS; k++)
    for (let s = 0; s < SPOKES; s++) {
      const a = N(s, k), b = N(s + 1, k);
      const mx = (X(a) + X(b)) / 2, my = (Y(a) + Y(b)) / 2;
      curve(g, X(a), Y(a), mx + (hx - mx) * 0.11, my + (hy - my) * 0.11, X(b), Y(b), k > 5 ? T.g3 : T.g4, 1, 4);
    }
  for (let q = 1; q < 3; q++)
    for (let s = 0; s < SPOKES; s++) {
      const a = spokes[s], b = spokes[(s + 1) % SPOKES], f = 0.05 + q * 0.055;
      line(g, hx + Math.cos(a) * L.rx * f, hy + Math.sin(a) * L.ry * f, hx + Math.cos(b) * L.rx * f, hy + Math.sin(b) * L.ry * f, T.g3);
    }
  glint(g, w);
  const down = new Set(w.picks.map((p) => p.i));
  const want = new Set(w.queue.map((q) => q.i));
  for (let i = 0; i < COUNT; i++) {
    const n = nodeOf(w, i), h = w.heat[i];
    let x = X(n), y = Y(n);
    if (down.has(i)) { put(g, x, y, T.g5); continue; }
    if (h > 0.12) x += Math.round(Math.sin(w.t * 46 + i * 2.1) * Math.min(1.4, h * 1.6) * (w.still ? 0 : 1));
    x = Math.round(x) - 1; y = Math.round(y) - 1;
    const hot = want.has(i);
    const a = hot ? T.mark : h > 0.45 ? T.light : h > 0.12 ? T.body : T.silk;
    const b = hot ? T.light : h > 0.45 ? T.body : h > 0.12 ? T.shade : T.g3;
    const edge = h > 0.12 || hot ? T.ink : T.ring;
    const big = hot || h > 0.45 ? 1 : 0;
    rect(g, x - 1 - big, y, 5 + 2 * big, 4 + big, edge);
    rect(g, x - big, y - 1, 3 + 2 * big, 6 + big, edge);
    rect(g, x - big, y, 3 + 2 * big, 4 + big, a);
    put(g, x + 1, y + 1, b); put(g, x + 2, y + 1, b); put(g, x, y + 2, b); put(g, x + 1, y + 3, b);
  }
  for (const q of w.pulses) {
    const u = Math.min(1, (w.t - q.t) / 0.16);
    const x = door[0] + (X(edge) - door[0]) * u, y = door[1] + (Y(edge) - door[1]) * u;
    rect(g, x - 1, y - 1, 3, 3, T.mark);
  }
  for (const p of w.picks.slice().reverse()) {
    const n = nodeOf(w, p.i);
    const u = p.up ? p.u : out3(p.u);
    // On a phone the thread bends at the lower edge of the web and then goes straight down.
    const bend = L.rows.x ? p.slot.y : L.rows.y - 4;
    const cut = L.rows.x ? 1 : 0.7;
    const v = Math.min(1, u / cut), v2 = cut < 1 ? Math.max(0, (u - cut) / (1 - cut)) : 0;
    const x = n.x + (p.slot.x - n.x) * v, y = n.y + (bend - n.y) * v + (p.slot.y - bend) * v2;
    line(g, X(n), Y(n), x, Math.min(y, bend), T.g5);
    if (y > bend) line(g, x, bend, x, y, T.g5);
    const big = grid(8, 11);
    stamp(big, COCOON, 1, 1);
    outline(big);
    stamp(g, big, x - 4, y);
  }
  paintSpider(g, w.sp, w.t);
}
