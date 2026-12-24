// The desk of saola: an antelope with two long horns that listens, then types with its hooves
// on a big old keyboard. State and picture only; the text itself is page text on the screen.
import { cap, grid, put, rect, line, limb, stamp, outline, dither, rng, T } from "./pixel.js";
import { SAOLA_FRONT, SAOLA_SIDE, EAR_OUT, EAR_UP, EAR_BACK } from "./sprites.js";
import { grass, leaves, bark } from "./land.js";

export const DESK = {
  // x: the left edge of the stump; screen: [x, y, w, h] of the glass in cells.
  wide: { w: 460, h: 214, x: 196, floor: 200, screen: [258, 22, 162, 92], desk: [244, 424] },
  narrow: { w: 216, h: 206, x: 14, floor: 196, screen: [59, 12, 140, 98], desk: [60, 205] },
};
const COATS = [T.deep, T.shade, T.shade];
const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];

export function createDesk(kind) {
  const L = DESK[kind];
  const d = { kind, L, t: 0, blink: 2, flick: 3, listen: 0, heard: 0, hits: [0, 0], side: 0, keys: new Map(), sparks: [], nod: 0 };
  d.kb = { x: L.desk[0] + 2, y: L.floor - 46 };
  d.bg = forest(L, d.kb);
  return d;
}

function forest(L, kb) {
  const g = grid(L.w, L.h);
  const cx = L.w / 2;
  const half = L.w > 300 ? 206 : 126;
  const r = rng(77);
  const f = L.floor;
  const ground = (x) => Math.round(f + Math.sin(x / 23) * 1.4);
  // Tree trunks behind, each one a flat shape that goes out in a dither at the top.
  const far = L.w > 300 ? [[30, 9], [72, 5], [118, 7], [168, 11], [226, 6], [440, 13]] : [[6, 8], [40, 6], [212, 9]];
  for (const [x, w] of far) {
    const lean = (r() - 0.5) * 16;
    for (let y = 0; y < f; y++) {
      const X = Math.round(x + (lean * (f - y)) / f + Math.sin(y / 17) * 1.2), W = w + Math.round(Math.max(0, y - f + 16) / 3);
      const lit = Math.min(1, (y - 6) / (f * 0.62));
      dither(g, X - W, y, W * 2, 1, w > 8 ? T.g2 : T.g1, () => lit);
      if (lit > 0.4) dither(g, X - W, y, 2, 1, w > 8 ? T.g3 : T.g2, () => lit);
    }
  }
  for (let x = 0; x < L.w; x++) {
    const y0 = ground(x);
    for (let y = y0; y < L.h; y++) put(g, x, y, y - y0 < 2 ? T.snow : T.g2);
  }
  dither(g, 0, f, L.w, L.h - f, 0, (x, y) => (y - f - 3) / (L.h - f - 3));
  grass(g, (x) => ground(x) - 1, 0, L.w, 5, T.g4);
  // Ferns at the feet of the trees.
  for (const [x, w] of far)
    for (let k = 0; k < 7; k++) {
      const a = -Math.PI / 2 + (k - 3) * 0.36, n = 9 + (k % 3) * 3;
      for (let i = 0; i < n; i++) {
        const X = x + Math.cos(a) * i, Y = f - 1 + Math.sin(a) * i + (i * i) / 26;
        put(g, X, Y, T.g4);
        if (i > 2 && i % 2) { put(g, X - 1, Y - 1, T.g3); put(g, X + 1, Y - 1, T.g4); }
      }
    }
  dither(g, 0, 0, L.w, L.h, 0, (x) => (Math.abs(x - cx) - half) / 22);
  // The stump that it sits on.
  const wood = grid(L.w, L.h);
  limb(wood, L.x + 14, f - 21, 12, L.x + 14, f - 4, 14, [T.g2, T.g3, T.g4]);
  rect(wood, L.x, f - 24, 29, 3, T.g5);
  for (let y = f + 1; y < L.h; y++) rect(wood, 0, y, L.w, 1, 0);
  rect(wood, 0, 0, L.w, f - 24, 0);
  bark(wood, 9);
  cap(wood, 2);
  outline(wood);
  stamp(g, wood, 0, 0);
  // The desk.
  const [x0, x1] = L.desk, top = f - 36;
  const t = grid(L.w, L.h);
  const [sx, sy, sw, sh] = L.screen;
  const foot = Math.round(sx + sw * 0.62);
  limb(t, foot, sy + sh + 12, 9, foot, top - 1, 7, [T.g1, T.g2, T.g3]);
  rect(t, 0, top + 5, L.w, 20, 0);
  for (const lx of [x0 + 7, x1 - 13]) { rect(t, lx, top + 4, 6, 32, T.g3); rect(t, lx, top + 4, 1, 32, T.g4); rect(t, lx + 4, top + 4, 2, 32, T.g2); }
  rect(t, x0 + 13, top + 12, x1 - x0 - 26, 3, T.g2);
  rect(t, x0, top, x1 - x0, 5, T.g3);
  rect(t, x0, top, x1 - x0, 1, T.g5);
  for (let x = x0 + 5; x < x1 - 6; x += 9 + Math.floor(r() * 12)) line(t, x, top + 2 + Math.floor(r() * 2), x + 4 + r() * 6, top + 2 + Math.floor(r() * 2), T.g2);
  // The screen: an old box with a deep frame, a foot and two knobs.
  rect(t, foot - 22, top - 4, 44, 4, T.g3);
  rect(t, foot - 22, top - 4, 44, 1, T.g5);
  rect(t, sx - 6, sy - 5, sw + 12, sh + 18, T.g3);
  rect(t, sx - 6, sy - 5, sw + 12, 1, T.g5);
  rect(t, sx - 6, sy - 5, 1, sh + 18, T.g4);
  rect(t, sx - 6, sy + sh + 10, sw + 12, 3, T.g2);
  rect(t, sx + sw + 4, sy - 4, 2, sh + 15, T.g2);
  for (const [x, y] of [[sx - 6, sy - 5], [sx + sw + 5, sy - 5], [sx - 6, sy + sh + 12], [sx + sw + 5, sy + sh + 12]]) put(t, x, y, 0);
  rect(t, sx + sw - 9, sy + sh + 5, 3, 3, T.g5);
  rect(t, sx + sw - 3, sy + sh + 5, 3, 3, T.g5);
  for (let i = 0; i < 9; i++) rect(t, sx + 3 + i * 3, sy + sh + 5, 1, 4, T.g1);
  outline(t);
  rect(t, sx - 2, sy - 1, sw + 4, sh + 2, T.ink);
  rect(t, sx - 1, sy - 2, sw + 2, sh + 4, T.ink);
  rect(t, sx, sy, sw, sh, T.g1);
  for (const [x, y] of [[sx, sy], [sx + sw - 1, sy], [sx, sy + sh - 1], [sx + sw - 1, sy + sh - 1]]) put(t, x, y, T.ink);
  stamp(g, t, 0, 0);
  const b = grid(L.w, L.h);
  const ramp = [T.g2, T.g3, T.g4];
  if (L.w > 300) {
    limb(b, 14, 11, 6, 96, 12, 4, ramp);
    limb(b, 96, 12, 4, 190, 8, 1.6, ramp);
    limb(b, 60, 11, 3, 92, 24, 1.4, ramp);
  } else limb(b, -6, 8, 5, 44, 5, 1.6, ramp);
  cap(b, 2);
  outline(b);
  stamp(g, b, 0, 0);
  if (L.w > 300) leaves(g, [[22, 10, 12], [70, 10, 9], [96, 24, 8], [138, 9, 11], [188, 9, 9]], 3);
  else leaves(g, [[12, 10, 9], [40, 8, 7]], 3);
  return g;
}

/** One letter goes in: a hoof goes down on a key, and a spark goes to the text. */
export function hit(d, ch, to) {
  d.side ^= 1;
  d.hits[d.side] = d.t;
  let k = null;
  ROWS.forEach((row, j) => { const i = row.indexOf(ch.toLowerCase()); if (i >= 0) k = [i, j]; });
  k ??= [4, 3];
  d.keys.set(k.join(), d.t);
  if (to && d.sparks.length < 14) d.sparks.push({ x: d.kb.x + 8 + k[0] * 5, y: d.kb.y + 2, to, u: 0 });
}

/** A heard word: the ears move with it. */
export const hear = (d) => { d.heard = d.t; };

export function stepDesk(d, dt) {
  d.t += dt;
  d.blink -= dt;
  if (d.blink < -0.13) d.blink = 1.8 + ((d.t * 6.1) % 3);
  d.flick -= dt;
  if (d.flick < -0.3) d.flick = 2.2 + ((d.t * 3.7) % 4);
  for (const s of d.sparks) s.u += dt / 0.2;
  d.sparks = d.sparks.filter((s) => s.u < 1);
  for (const [k, t] of d.keys) if (d.t - t > 0.16) d.keys.delete(k);
}
export const calm = (d) => d.sparks.length === 0 && d.keys.size === 0;

function horn(g, x0, y0, x1, y1, bend) {
  const N = 40;
  for (let i = 0; i <= N; i++) {
    const u = i / N, w = u < 0.6 ? 3 : u < 0.88 ? 2 : 1;
    const x = x0 + (x1 - x0) * u + Math.sin(u * Math.PI) * bend, y = y0 + (y1 - y0) * u;
    rect(g, x, y, w, 1, T.light);
    if (w === 3) put(g, x + 2, y, i % 4 < 2 && u < 0.4 ? T.deep : T.g5);
    else if (w === 2) put(g, x + 1, y, T.g5);
  }
}

const S = grid(112, 160);
export function paintDesk(d, g) {
  const { L, kb } = d;
  g.a.set(d.bg.a);
  // The keyboard.
  const kbd = grid(66, 18);
  rect(kbd, 1, 3, 62, 13, T.g4);
  rect(kbd, 1, 3, 62, 1, T.g5);
  rect(kbd, 1, 14, 62, 2, T.g2);
  ROWS.forEach((row, j) => [...row].forEach((_, i) => {
    const down = d.keys.has(`${i},${j}`);
    rect(kbd, 5 + i * 5 + j * 2, 4 + j * 3 + (down ? 1 : 0), 4, 2, down ? T.mark : T.paper);
  }));
  rect(kbd, 20, 13, 22, 1, d.keys.has("4,3") ? T.mark : T.paper);
  outline(kbd);
  stamp(g, kbd, kb.x, kb.y - 5);

  // The saola, on its own layer so that one outline goes around all of it.
  S.a.fill(0);
  const O = 34, F = 152; // the stump edge and the floor on the layer
  const breath = Math.floor(d.t * 1.1) % 2;
  const typing = d.t - Math.max(...d.hits) < 0.25;
  const front = d.listen > 0;
  const hipY = F - 33, shX = O + 25, shY = F - 60 + breath;
  // Tail, far legs, body, near legs.
  limb(S, O + 1, hipY + 2, 1.6, O - 7, hipY + 12 + (Math.floor(d.t * 0.8) % 2), 1.2, COATS);
  rect(S, O - 9, hipY + 13, 4, 4, T.light);
  limb(S, O + 16, hipY + 1, 6, O + 36, hipY + 2, 4, [T.deep]);
  limb(S, O + 36, hipY + 2, 3.4, O + 38, F - 6, 2, [T.deep]);
  const reach = (k) => {
    const age = d.t - d.hits[k];
    const lift = typing ? (age < 0.09 ? 0 : 5) : k ? 1 : 0;
    return [O + (k ? 58 : 50), F - 49 - lift];
  };
  const leg = (k, ramp) => {
    const [hx, hy] = reach(k);
    limb(S, shX + 2, shY + 6, 4.6, shX + 12, F - 45, 3.2, ramp);
    limb(S, shX + 12, F - 45, 3, hx - 3, hy - 1, 1.9, ramp);
    rect(S, hx - 4, hy - 3, 2, 5, T.light);
    rect(S, hx - 2, hy - 2, 4, 4, T.ink);
  };
  leg(1, [T.deep]);
  limb(S, O + 11, hipY, 11.5, shX - 1, shY + 5, 9.6, COATS, 0.8);
  // The dark line on the back and the white mark on the rump.
  limb(S, O + 3, hipY - 9, 1, shX - 8, shY, 1, [T.deep]);
  rect(S, O + 1, hipY + 3, 6, 2, T.light);
  rect(S, O + 2, hipY + 5, 6, 1, T.light);
  limb(S, shX, shY + 3, 8, shX + 3, shY - 16, 5.4, COATS, 0.8);
  limb(S, O + 14, hipY + 3, 7.4, O + 33, hipY + 3, 4.6, COATS, 0.8);
  limb(S, O + 33, hipY + 4, 3.8, O + 33, F - 7, 2.2, COATS);
  rect(S, O + 31, F - 10, 5, 2, T.light);
  rect(S, O + 31, F - 6, 6, 4, T.ink);
  leg(0, COATS);
  const nod = typing ? Math.floor(d.t * 9) % 2 : 0;
  if (front) {
    const pulse = d.t - d.heard < 0.12 ? 1 : 0;
    const hx = shX - 6, hy = shY - 33 + pulse;
    horn(S, hx + 7, hy + 1, hx + 1, hy - 37, -2);
    horn(S, hx + 15, hy + 1, hx + 21, hy - 37, 2);
    stamp(S, EAR_UP, hx - 5, hy - 5 - pulse);
    stamp(S, EAR_UP, hx + 22, hy - 5 - pulse, { flip: true });
    stamp(S, SAOLA_FRONT, hx, hy);
    if (d.blink < 0) for (const e of [7, 16]) { rect(S, hx + e, hy + 5, 3, 2, T.shade); rect(S, hx + e, hy + 6, 3, 1, T.ink); }
  } else {
    const hx = shX - 5, hy = shY - 28 + nod;
    horn(S, hx + 10, hy + 2, hx - 10, hy - 35, 3);
    horn(S, hx + 5, hy + 3, hx - 16, hy - 32, 3);
    stamp(S, SAOLA_SIDE, hx, hy);
    const f = d.flick < 0 && Math.floor(d.t * 14) % 2;
    stamp(S, f ? EAR_OUT : EAR_BACK, hx - 6, hy + (f ? 1 : 3));
    if (d.blink < 0) { rect(S, hx + 10, hy + 4, 4, 3, T.shade); rect(S, hx + 10, hy + 5, 4, 1, T.ink); }
  }
  outline(S);
  stamp(g, S, L.x - O, L.floor - F);
  if (front) {
    // Sound that comes in: arcs that close on the ears.
    const n = (d.t * 9) % 12;
    for (const side of [-1, 1]) for (let k = 0; k < 2; k++) {
      const R = 26 - ((n + k * 6) % 12);
      for (let a = -0.42; a <= 0.42; a += 0.05) put(g, L.x + 31 + side * (6 + Math.cos(a) * R), L.floor - 90 + Math.sin(a) * R, T.mark);
    }
  }
  for (const s of d.sparks) {
    const x = s.x + (s.to[0] - s.x) * s.u, y = s.y + (s.to[1] - s.y) * s.u - Math.sin(s.u * Math.PI) * 9;
    rect(g, x, y, 2, 2, T.mark);
  }
}
