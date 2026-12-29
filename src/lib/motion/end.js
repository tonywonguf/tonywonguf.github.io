// The last place: the animals of the page on a small bank at a still lake, at the bottom of the
// world, with a mailbox in the middle. State and picture only; src/scripts/motion.js moves it.
import { grid, limb, line, outline, shine, put, rect, rng, sprite, stamp, T } from "../animals/pixel.js";
import { MARMOT, MARMOT_TAIL, SAOLA_SIDE, EAR_BACK, EAR_OUT, SPIDER_ABDOMEN, SPIDER_HEAD } from "../animals/sprites.js";
import { BEAVER, KINGFISHER } from "../river/sprites.js";
import { paintGator, POSES } from "../animals/gator.js";
import { grass } from "../animals/land.js";
import { threshold } from "../dither.js";

// words: the fireflies stay at the right of this x. lake: the row of the water. bank: [left, right] of the ground. at: the place of each one.
export const END = {
  wide: {
    w: 660, h: 262, off: 100, words: 186, lake: 186, bank: [138, 410], ground: 172, plain: 18, box: 282, fall: [424, 442],
    at: { saola: 168, one: 244, two: 318, gator: 358, beaver: 396, spider: [218, 74] },
  },
  narrow: {
    w: 420, h: 350, off: 102, words: 0, lake: 262, bank: [2, 214], ground: 250, plain: 40, box: 100, fall: [186, 204],
    at: { saola: 18, one: 70, two: 128, gator: 149, beaver: null, spider: [172, 142] },
  },
};
const COME = ["saola", "one", "box", "snake", "two", "gator", "beaver", "bird", "spider"];
const COATS = [T.deep, T.shade, T.shade];
const LETTER = sprite(`
  kkkkkkkkkkk
  kpppppppppk
  kpkpppppkpk
  kppkpppkppk
  kpppkmkpppk
  kpppppppppk
  kkkkkkkkkkk
`);

export function createEnd(kind, { all = false } = {}) {
  const L = END[kind];
  const s = { kind, L, t: 0, up: Object.fromEntries(COME.map((k) => [k, all ? 1 : 0])), all, go: all ? 1 : 0, mail: 0, want: 0, wave: { one: -9, two: -9, beaver: -9 }, look: 0, eye: [-1, 0], sent: -9, blink: 2, rings: [], drops: [], flies: [] };
  s.bg = ground(L, kind);
  const r = rng(5);
  for (let i = 0; i < (kind === "wide" ? 26 : 13); i++) s.flies.push({ x: L.off + Math.max(L.words, L.bank[0] - 40) + r() * (L.bank[1] + 50 - Math.max(L.words, L.bank[0] - 40)), y: L.ground - 22 - r() * 74, a: r() * 6.28, s: 0.5 + r(), dx: 0, dy: 0 });
  return s;
}

function ground(L, kind) {
  const g = grid(L.w, L.h);
  const [a, b] = [L.bank[0] + L.off, L.bank[1] + L.off];
  const top = (x) => {
    const u = (x - a) / (b - a);
    return Math.round(L.ground + Math.max(0, 0.1 - u) * 120 + Math.max(0, u - 0.9) * 120 + Math.sin(x / 19) * 1.1);
  };
  for (let x = a; x < b; x++)
    for (let y = top(x); y < L.lake + 2; y++) put(g, x, y, y - top(x) < 2 ? T.snow : y - top(x) < 4 ? T.g4 : 0.9 - (y - top(x)) / 16 > threshold(x, y) ? T.g3 : T.g2);
  grass(g, (x) => top(x) - 1, a + 8, b - 8, 27);
  // Reeds at both ends of the bank.
  const r = rng(kind === "wide" ? 3 : 4);
  for (const [x0, n] of [[a + 2, 7], [b - 26, 8]])
    for (let i = 0; i < n; i++) {
      const x = x0 + i * 3.2 + r() * 2, h = 13 + r() * 17, lean = (r() - 0.5) * 6;
      line(g, x, L.lake + 1, x + lean, L.lake - h, i % 2 ? T.g4 : T.g5);
      if (i % 3 === 0) { rect(g, x + lean - 1, L.lake - h - 5, 3, 7, T.g3); rect(g, x + lean - 1, L.lake - h - 5, 1, 7, T.g4); }
    }
  return g;
}

/** Water moves away from a point of the lake. */
export function ring(s, x, y, n = 1) {
  s.rings.push({ x, y: Math.max(s.L.lake + 2, y), t: s.t, n });
  if (s.rings.length > 9) s.rings.shift();
  if (n > 1) for (let i = 0; i < 9; i++) s.drops.push({ x, y: Math.max(s.L.lake, y), vx: (i - 4) * 7, vy: -34 - ((i * 37) % 26), life: 0.6 });
}
export const send = (s) => { if (s.t - s.sent > 3.4) s.sent = s.t; };

/** go: how far the visitor is in this place, 0 to 1. Each animal comes when its part is reached. */
export function stepEnd(s, dt, go = s.go) {
  s.t += dt;
  s.go = Math.max(s.go, go);
  COME.forEach((k, i) => { if (s.go > 0.16 + i * 0.09) s.up[k] = Math.min(1, s.up[k] + dt / 0.42); });
  s.mail += Math.sign(s.want - s.mail) * Math.min(Math.abs(s.want - s.mail), dt / 0.14);
  s.blink -= dt;
  if (s.blink < -0.12) s.blink = 1.9 + ((s.t * 5.3) % 3);
  s.rings = s.rings.filter((r) => s.t - r.t < 1.5);
  for (const d of s.drops) { d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 170 * dt; d.life -= dt; }
  s.drops = s.drops.filter((d) => d.life > 0);
  for (const f of s.flies) {
    f.a += dt * f.s;
    f.dx *= 1 - Math.min(1, dt * 1.6);
    f.dy *= 1 - Math.min(1, dt * 1.6);
  }
}
/** The fireflies go out of the way of the cursor. */
export function scare(s, x, y) {
  for (const f of s.flies) {
    const [fx, fy] = flyAt(f);
    const d = Math.hypot(fx - x, fy - y);
    if (d < 34) { f.dx += ((fx - x) / (d + 1)) * 7; f.dy += ((fy - y) / (d + 1)) * 7; }
  }
}
const flyAt = (f) => [f.x + Math.cos(f.a) * 9 + f.dx, f.y + Math.sin(f.a * 1.7) * 5 + f.dy];

const S = grid(110, 100);
/** Draw one thing on its own surface with an outline; it comes up from behind the ground. */
function show(g, s, key, x, draw, ox = 40, oy = 80) {
  const u = s.up[key];
  if (u <= 0) return;
  S.a.fill(0);
  draw(S, ox, oy);
  outline(shine(S));
  const e = 1 - (1 - u) ** 3;
  // It goes a little too high, then it stands.
  const y = Math.round((1 - e) * 46 - Math.sin(u * Math.PI) * 5);
  stamp(g, S, x + s.L.off - ox, s.L.ground - oy + y, u < 1 ? { clipY: s.L.ground + 3 } : {});
}

function saola(s) {
  return (g, x, y) => {
    const b = Math.floor(s.t * 1.1) % 2;
    limb(g, x + 6, y - 5, 4.6, x + 21, y - 3, 3, COATS);
    limb(g, x + 8, y - 11, 9, x + 34, y - 11 + b * 0.4, 8.4, COATS, 0.8);
    limb(g, x + 32, y - 5, 4, x + 46, y - 3, 2.6, COATS);
    rect(g, x + 45, y - 4, 4, 4, T.ink);
    rect(g, x + 20, y - 4, 4, 4, T.ink);
    limb(g, x + 3, y - 18, 1, x + 30, y - 19, 1, [T.deep]);
    rect(g, x - 1, y - 9, 5, 2, T.light);
    limb(g, x + 34, y - 14, 7, x + 39, y - 30 + b, 5.2, COATS, 0.8);
    const hx = x + 31, hy = y - 43 + b;
    for (const [d, q] of [[10, 0], [5, 1]])
      for (let i = 0; i <= 38; i++) {
        const u = i / 38, w = u < 0.6 ? 3 : u < 0.88 ? 2 : 1, X = hx + d - 18 * u + Math.sin(u * Math.PI) * 3, Y = hy + 2 + q - 34 * u;
        rect(g, X, Y, w, 1, T.light);
        if (w > 1) put(g, X + w - 1, Y, i % 4 < 2 && u < 0.4 ? T.deep : T.g5);
      }
    stamp(g, SAOLA_SIDE, hx, hy);
    const f = Math.floor(s.t * 14) % 2 && s.blink > 1 && s.blink < 1.3;
    stamp(g, f ? EAR_OUT : EAR_BACK, hx - 6, hy + (f ? 1 : 3));
    if (s.blink < 0) { rect(g, hx + 10, hy + 4, 4, 3, T.shade); rect(g, hx + 10, hy + 5, 4, 1, T.ink); }
  };
}
function marmot(s, k, flip) {
  return (g, x, y) => {
    const up = s.t - s.wave[k] < 1, top = y - MARMOT.h + 1, hop = up ? Math.round(Math.abs(Math.sin((s.t - s.wave[k]) * 9)) * 3) : 0;
    stamp(g, MARMOT_TAIL, flip ? x + 9 : x - 15, top + 16 - hop, { flip });
    stamp(g, MARMOT, x - 10, top - hop);
    for (const e of [5, 14]) {
      if (s.blink < 0) { rect(g, x - 10 + e, top + 6 - hop, 2, 3, T.body); rect(g, x - 10 + e, top + 7 - hop, 2, 1, T.ink); continue; }
      if (s.look) { rect(g, x - 10 + e, top + 6 - hop, 2, 3, T.body); rect(g, x - 10 + e + s.look, top + 6 - hop, 2, 3, T.ink); }
      put(g, x - 10 + e + s.look, top + 6 - hop, T.light);
    }
    const arm = (side, x1, y1) => { limb(g, x + side * 8, top + 17 - hop, 2.2, x + x1, top + y1 - hop, 1.7, COATS); rect(g, x + x1 - 1, top + y1 - 1 - hop, 2, 2, T.deep); };
    arm(-1, up ? -11 : -4, up ? 6 + (Math.floor(s.t * 8) % 2) * 3 : 19);
    arm(1, up ? 11 : 4, up ? 9 - (Math.floor(s.t * 8) % 2) * 3 : 19);
  };
}
const LIFT = 7; // the snake lies below the box
function mailbox(s) {
  return (g, x, foot) => {
    const open = s.mail > 0.5, y = foot - LIFT;
    rect(g, x - 2, y - 22, 4, 23 + LIFT, T.g3);
    rect(g, x - 2, y - 22, 1, 23 + LIFT, T.g5);
    for (let i = 0; i < 26; i++) {
      const c = i < 2 || i > 23 ? 3 : i < 4 || i > 21 ? 1 : 0;
      rect(g, x - 13 + i, y - 38 + c, 1, 16 - c, i < 9 ? T.g5 : T.g4);
      put(g, x - 13 + i, y - 38 + c, T.light);
    }
    // The door is at the left, and the letter looks out.
    limb(g, x - 9, y - 30, 4, x - 9, y - 27, 4, [T.ink]);
    if (open) { stamp(g, LETTER, x - 17, y - 32); rect(g, x - 15, y - 22, 10, 2, T.g5); }
    else limb(g, x - 9, y - 30, 3, x - 9, y - 27, 3, [T.g3]);
    // The flag goes up when there is mail to send.
    const u = s.mail;
    if (u > 0.5) { rect(g, x + 8, y - 51, 2, 22, T.mark); rect(g, x + 8, y - 51, 9, 6, T.mark); }
    else if (u > 0.05) { limb(g, x + 8, y - 30, 0.8, x + 19, y - 40, 0.8, [T.mark]); rect(g, x + 17, y - 44, 6, 6, T.mark); }
    else { rect(g, x + 7, y - 31, 14, 2, T.mark); rect(g, x + 16, y - 35, 5, 6, T.mark); }
  };
}
const HEAD = [7, -17]; // the head of the snake, from the foot of the post
/** The snake looks at a point: s.eye is the way to it, -1 to 1 in each direction. */
export function gaze(s, x, y) {
  const dx = x - (s.L.box + s.L.off + HEAD[0]), dy = y - (s.L.ground + HEAD[1]), d = Math.max(14, Math.hypot(dx, dy));
  s.eye = [dx / d, dy / d];
}
/** The snake of the first screen, around the post: solid at the head and thin at the tail. */
function snake(s, front) {
  return (g, x, y) => {
    const [ex, ey] = s.eye, hx = x + HEAD[0] + ex * 2, hy = y + HEAD[1] + ey * 1.5 + Math.sin(s.t * 1.8) * 0.6;
    // The tail lies on the ground, the body goes around the post, and the neck goes up to the head.
    const at = (u) => {
      if (u < 0.2) return [x - 29 + u * 80, y - 1 - Math.sin(u * 32 + s.t * 1.2) * 0.8 - u * 6, 1];
      const v = Math.min(1, (u - 0.2) / 0.62), a = Math.PI - v * Math.PI * 4, n = Math.max(0, (u - 0.82) / 0.18);
      return [x + Math.cos(a) * 13 * (1 - n) + (hx - x) * n, y - 3 - v * 10 + Math.sin(a) * 2.4 + (hy - y + 13) * n, n > 0 ? 1 : Math.sin(a)];
    };
    const N = 170;
    for (let i = 0; i <= N; i++) {
      const u = i / N, [px, py, near] = at(u), r = 0.8 + Math.min(1, u * 3.6) * 2.3;
      if (near >= -0.05 !== front) continue;
      // A dark line under each turn keeps the turns apart.
      for (let dx = -r; dx <= r; dx++) put(g, px + dx, py + r + 1, T.ink);
      for (let dy = -4; dy <= 4; dy++)
        for (let dx = -4; dx <= 4; dx++) {
          if (dx * dx + dy * dy > r * r) continue;
          const X = Math.round(px + dx), Y = Math.round(py + dy);
          put(g, X, Y, front && dy < r * 0.5 && threshold(X, Y) < 0.3 + u ? T.body : T.shade);
        }
    }
    if (!front) return;
    limb(g, hx - 2.5, hy, 6.4, hx + 2.5, hy, 6.4, [T.ink]);
    limb(g, hx - 2.5, hy, 5.4, hx + 2.5, hy, 5.4, [T.shade, T.body, T.body], 0.3);
    const lick = s.t % 3.4;
    if (lick < 0.5) {
      const n = Math.round(5 * Math.sin((lick / 0.5) * Math.PI));
      for (let k = 0; k < n; k++) rect(g, hx + ex * (6 + k), hy + 3 + Math.max(0, ey) * (4 + k), 1, 1, T.mark);
    }
    for (const side of [-1, 1]) {
      const X = Math.round(hx + side * 3.5 - 2), Y = Math.round(hy) - 3;
      if (s.blink < 0) { rect(g, X, Y + 2, 4, 1, T.ink); continue; }
      rect(g, X, Y, 4, 4, T.light);
      rect(g, X + 1 + Math.round(ex), Y + 1 + Math.round(ey), 2, 2, T.ink);
    }
  };
}
function bird(g, s) {
  const { L } = s, age = s.t - s.sent, x0 = L.box + L.off + 2, y0 = L.ground - 38 - LIFT;
  if (s.up.bird <= 0) return;
  const u = s.up.bird, fly = age < 3.2 || u < 1;
  if (!fly) {
    S.a.fill(0);
    stamp(S, KINGFISHER, 40, 40 + (Math.floor(s.t * 0.7) % 4 === 3 ? 1 : 0));
    outline(shine(S));
    return stamp(g, S, x0 - 52, y0 - 63, { flip: false });
  }
  // Away with the letter, up and to the side, then back to its place.
  const v = u < 1 ? 1 - u : age < 1.7 ? (age / 1.7) ** 1.6 : ((3.2 - age) / 1.5) ** 1.6;
  const out = age < 1.7 && u >= 1, side = 1;
  const x = x0 + v * 190 * side, y = y0 - 10 - v * (L.ground + 20) - Math.sin(v * 9) * 5;
  const w = Math.floor(s.t * 16) % 2 ? -1 : 1, d = out ? side : -side, c = 50;
  S.a.fill(0);
  limb(S, c - d * 2, c - 3, 3, c - d * 12, c - 3 + w * 10, 1.4, [T.deep, T.shade]);
  limb(S, c - d * 7, c + 1, 3.4, c + d * 4, c - 1, 5, [T.mark, T.shade, T.body], 0.3);
  limb(S, c + d * 7, c - 4, 4.2, c + d * 7, c - 4, 4.2, [T.shade, T.body, T.body]);
  limb(S, c + d * 11, c - 3, 1.2, c + d * 18, c - 2, 0.6, [T.g4, T.g5]);
  rect(S, c + d * 8, c - 6, 2, 2, T.ink);
  limb(S, c, c - 3, 3, c - d * 6, c - 4 - w * 12, 1.4, [T.shade, T.body, T.light], 0.5);
  outline(shine(S));
  if (out) stamp(S, LETTER, c - 5, c + 7);
  stamp(g, S, x - c, y - c);
}
function spider(g, s) {
  const { L } = s, u = s.up.spider;
  if (u <= 0) return;
  const [sx, sy] = L.at.spider, x = sx + L.off, e = 1 - (1 - u) ** 3;
  const from = L.w > 500 ? -20 : 96; // on a phone it starts behind the keys, not behind the words
  const y = Math.round(from + (sy - from) * e + Math.sin(s.t * 1.3) * 2);
  if (y > 28) line(g, x, 18, x, y - 9, T.g5);
  S.a.fill(0);
  const c = 50, k = Math.floor(s.t * 2) % 2;
  for (const side of [-1, 1])
    for (const [i, [kx, ky, fx, fy]] of [[13, -9, 17, -19], [16, -4, 24, -8], [16, 3, 23, 10], [11, 8, 13, 19]].entries()) {
      const m = (i + (side > 0 ? 1 : 0)) % 2 === k ? 1 : 0;
      limb(S, c + side * 5, c + 4, 1.2, c + side * kx, c + 4 + ky - m, 1, [T.shade]);
      limb(S, c + side * kx, c + 4 + ky - m, 0.9, c + side * fx, c + 4 + fy, 0.6, [T.body]);
    }
  stamp(S, SPIDER_ABDOMEN, c - 10, c - 13);
  stamp(S, SPIDER_HEAD, c - 9, c + 1);
  outline(shine(S));
  stamp(g, S, x - c, y - c);
}

const DARK = [];
for (const [a, b] of [["light", "g5"], ["paper", "g5"], ["body", "shade"], ["snow", "g4"], ["shade", "deep"], ["deep", "g3"], ["g5", "g3"], ["g4", "g3"], ["g3", "g2"], ["mark", "mark"], ["ray", "deep"], ["ink", "g1"], ["bloom", "g3"], ["g2", "g2"], ["g1", "g1"]]) DARK[T[a]] = T[b];

export function paintEnd(s, g) {
  const { L } = s;
  g.a.fill(0);
  show(g, s, "saola", L.at.saola, saola(s), 20);
  show(g, s, "one", L.at.one, marmot(s, "one", false));
  show(g, s, "snake", L.box, snake(s, false));
  show(g, s, "box", L.box, mailbox(s));
  // The marmot stands in front of the tail of the gator.
  if (s.up.gator > 0) {
    const e = 1 - (1 - s.up.gator) ** 3, h = grid(g.w, L.ground + 2);
    paintGator(h, L.at.gator + L.off, L.ground + 1 + Math.round((1 - e) * 70), POSES.wait, { breath: Math.floor(s.t * 1.2) % 2, shut: s.blink < 0, wag: Math.floor(s.t * 1.6) % 2, held: false });
    stamp(g, h, 0, 0);
  }
  show(g, s, "two", L.at.two, marmot(s, "two", true));
  if (L.at.beaver) show(g, s, "beaver", L.at.beaver, (q, x, y) => {
    const up = s.t - s.wave.beaver < 0.6 && Math.floor(s.t * 9) % 2;
    limb(q, x + 8, y - 4, 3, x + 20, y - (up ? 13 : 2), 4, [T.deep, T.shade], 1.6);
    stamp(q, BEAVER, x - 14, y - 23, { flip: true });
  });
  show(g, s, "snake", L.box, snake(s, true));
  for (let i = 0; i < s.bg.a.length; i++) if (s.bg.a[i]) g.a[i] = s.bg.a[i];
  bird(g, s);
  spider(g, s);
  // Fireflies: a light point that goes on and off.
  for (const f of s.flies) {
    const [x, y] = flyAt(f), on = Math.sin(f.a * 2.3) > -0.35;
    if (!on) { put(g, x, y, T.g4); continue; }
    rect(g, x, y, 2, 2, T.light);
    for (const [a, b] of [[-1, 0], [2, 1], [0, -1], [1, 2]]) put(g, x + a, y + b, T.shade);
  }
  lake(g, s);
  for (const d of s.drops) rect(g, d.x, d.y, 1, 1, T.light);
}

function lake(g, s) {
  const { L } = s, y0 = L.lake, [v0, v1] = s.view ?? [0, L.w];
  for (let y = y0; y < L.h; y++) {
    const d = y - y0, from = y0 - 1 - Math.round(d * 1.1);
    const calm = Math.max(0, y - (L.h - L.plain - 14)) / 14; // the words of the footer lie here
    const sway = Math.round(Math.sin(y / 2.6 + s.t * 1.7) * Math.min(3, d / 9));
    for (let x = v0; x < v1; x++) {
      const i = y * L.w + x, th = threshold(x, y);
      const up = from >= 0 ? g.a[from * L.w + Math.max(0, Math.min(L.w - 1, x + sway))] : 0;
      let t = d < 1 ? T.g5 : 0.5 - d / 60 > th ? T.g2 : T.g1;
      if (up && 0.95 - d / 74 - calm > th) t = DARK[up] ?? T.g2;
      if (d > 2 && !calm && y % 3 === 0 && Math.sin(x / 9 + Math.sin(y * 1.9) * 9 + s.t * 0.9 * (y % 2 ? 1 : -1)) > 0.93 + d / 1300) t = T.g4;
      g.a[i] = t;
    }
  }
  const [a, b] = L.fall.map((x) => x + L.off);
  for (let i = 0; i < 34; i++) {
    const u = (s.t * (0.8 + (i % 5) * 0.16) + i * 0.381) % 1, x = (a + b) / 2 + (((i * 53) % 100) / 50 - 1) * 15 * (0.5 + u * 0.7);
    put(g, x, y0 - Math.sin(u * Math.PI) * (3 + (i % 4) * 2), u < 0.7 ? T.light : T.g5);
  }
  for (let k = 0; k < 3; k++) {
    const u = (s.t * 0.42 + k / 3) % 1;
    oval(g, (a + b) / 2, y0 + 5, 8 + u * 46, u > 0.6 ? T.g3 : T.g5, y0);
  }
  for (const r of s.rings) {
    const u = (s.t - r.t) / 1.5;
    oval(g, r.x, r.y, 2 + u * 22 * r.n, u < 0.5 ? T.light : T.g5, y0);
    if (u > 0.2) oval(g, r.x, r.y, (u - 0.2) * 20 * r.n, T.g4, y0);
  }
}
function oval(g, x, y, R, t, y0) {
  const n = Math.ceil(R * 5);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, Y = y + Math.sin(a) * R * 0.28;
    if (Y > y0) put(g, x + Math.cos(a) * R, Y, t);
  }
}
