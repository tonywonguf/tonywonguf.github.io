// 600 sheets of paper on a hill, and an otter that grades them: one by hand, or all with a
// script. State and picture; no DOM.
import { cap, dither, grid, line, outline, put, rect, rng, stamp, limb, T } from "./pixel.js";
import { bark, grass } from "./land.js";
import { between, paintOtter, POSES, STAMP } from "./otter.js";

export const TOTAL = 600;
// rows, from the back of the hill to its foot: [sheets, width, height, step to the next row].
const many = (n, ...row) => Array.from({ length: n }, () => row);
export const PAPERS = {
  wide: {
    w: 460, h: 252, floor: 204, x: 210, ridge: 32, bend: 13, side: [24, 436], hill: 226,
    rows: [...many(4, 60, 5, 8, 7), ...many(4, 54, 6, 9, 8), ...many(3, 48, 7, 11, 10)],
    first: 34, ground: [132, 286], fade: 236,
    flag: [96, 5, 54, 24], board: [199, 0, 62, 29], sign: [326, 9, 50, 23], books: [142, 54],
  },
  narrow: {
    w: 216, h: 188, floor: 178, x: 92, ridge: 30, bend: 9, side: [14, 202], hill: 112,
    rows: [...many(6, 39, 4, 6, 5), ...many(6, 38, 4, 7, 6), ...many(2, 35, 5, 9, 8), ...many(2, 34, 5, 9, 8)],
    first: 33, ground: [0, 216], fade: 187,
    flag: [21, 3, 47, 23], board: [80, 0, 60, 28], sign: [150, 145, 46, 23], books: [22, 48],
  },
};
const STUMP = [20, 26, 19]; // from the hip: left edge, width, height

/** The places of the sheets, the back row first. */
export function places(L) {
  const r = rng(600), out = [];
  let y = L.ridge + L.first - 24;
  const cx = L.w / 2, half = (L.side[1] - L.side[0]) / 2;
  L.rows.forEach(([n, w, h, next], row) => {
    y += next;
    const step = (half * 2) / (n + 0.5), shift = (row % 2) / 2;
    for (let i = 0; i < n; i++) {
      const x = L.side[0] + step * (i + 0.5 + shift) + (r() - 0.5) * 0.9;
      const u = (x - cx) / half;
      out.push({ x: Math.round(x - w / 2), y: Math.round(y + u * u * L.bend + r() * 2.2 - 0.6), w, h, row, back: row < L.rows.length / 3 ? 2 : row < (L.rows.length * 2) / 3 ? 1 : 0, no: r() < 0.14, wind: r(), mark: 0, at: -9, jump: -9, late: 0 });
    }
  });
  return out;
}

export function createPapers(kind) {
  const L = PAPERS[kind];
  const s = { kind, L, t: 0, sheets: places(L), done: 0, queue: [], cur: null, u: 0, run: null, rested: 0, pose: "wait", from: "wait", turn: 1, blink: 2, dust: [], light: false };
  const mid = [L.x + 33, L.floor];
  const far = Math.max(...s.sheets.map((p) => Math.hypot(p.x - mid[0], (p.y - mid[1]) * 1.5)));
  const r = rng(7);
  for (const p of s.sheets) p.late = (Math.hypot(p.x - mid[0], (p.y - mid[1]) * 1.5) / far) ** 1.25 * 1.75 + r() * 0.16;
  s.bg = land(L);
  return s;
}

const top = (L, x) => L.ridge + ((x - L.w / 2) / (L.w / 2)) ** 2 * (L.bend + 8) + Math.sin(x / 19) * 1.2;

function land(L) {
  const g = grid(L.w, L.h);
  const cx = L.w / 2, half = L.w / 2;
  const edge = (x) => Math.min(1, (half - Math.abs(x - cx)) / (L.w > 300 ? 30 : 9));
  for (let x = 0; x < L.w; x++) for (let y = Math.round(top(L, x)); y < L.fade; y++) put(g, x, y, y - top(L, x) < 2 ? T.snow : T.g1);
  // Steps in the slope: a light band below each row of sheets.
  const r = rng(12);
  for (let i = 0; i < L.w * 1.3; i++) {
    const x = Math.floor(r() * L.w), y = Math.round(top(L, x) + 6 + r() * (L.floor - 40 - top(L, x)));
    rect(g, x, y, 3 + Math.floor(r() * 9), 1, T.g2);
  }
  dither(g, 0, L.ridge + 2, L.w, L.fade - L.ridge, T.g2, (x, y) => (y < top(L, x) + 2 ? 0 : 0.55 - (y - top(L, x)) / 46));
  // The hill goes out below: the page is its shadow.
  dither(g, 0, L.floor - 60, L.w, L.h - L.floor + 60, 0, (x, y) => (y - (L.w > 300 ? L.floor - 66 : L.floor + 2)) / (L.w > 300 ? 40 : 9));
  grass(g, (x) => Math.round(top(L, x)) - 1, 2, L.w - 2, 5, T.g4);
  // The floor where the otter sits.
  const [a, b] = L.ground;
  const lip = (x) => L.floor + Math.round(Math.sin(x / 23) * 1.2);
  for (let x = a; x < b; x++) {
    const out = L.w > 300 ? Math.min(1, Math.min(x - a, b - x) / 16) : 1;
    for (let y = lip(x); y < Math.min(L.h, lip(x) + 11); y++) dither(g, x, y, 1, 1, y - lip(x) < 2 ? T.snow : T.g2, () => out * (1.1 - (y - lip(x)) / 10));
  }
  grass(g, (x) => lip(x) - 1, a + 6, b - 6, 9, T.g4);
  dither(g, 0, 0, L.w, L.h, 0, (x) => 1 - edge(x));
  things(L, g);
  return g;
}

function things(L, g) {
  const t = grid(L.w, L.h);
  // The flag on its pole.
  const [fx, fy, fw, fh] = L.flag;
  rect(t, fx - 3, fy - 3, 2, Math.round(top(L, fx)) - fy + 5, T.g5);
  rect(t, fx - 4, fy - 4, 4, 2, T.mark);
  for (let i = 0; i < fw; i++) {
    const wave = Math.round(Math.sin(i / 8) * 0.9);
    const cut = i > fw - 7 ? Math.max(0, 7 - Math.abs(fw - i - 0)) : 0;
    for (let j = 0; j < fh; j++) if (!(cut && Math.abs(j - fh / 2) < cut)) put(t, fx - 1 + i, fy + j + wave, j === 0 ? T.light : i < 2 ? T.shade : T.body);
  }
  // The board with the count.
  const [bx, by, bw, bh] = L.board;
  for (const x of [bx + 8, bx + bw - 11]) rect(t, x, by + bh, 3, Math.round(top(L, x)) - by - bh + 3, T.g3);
  rect(t, bx, by + 1, bw, bh, T.g3);
  rect(t, bx, by + 1, bw, 1, T.g5);
  rect(t, bx, by + bh, bw, 1, T.g2);
  // The sign.
  const [sx, sy, sw, sh] = L.sign;
  const foot = sy > L.ridge ? L.floor : Math.round(top(L, sx + sw / 2)) + 1;
  rect(t, sx + sw / 2 - 2, sy + sh, 4, foot - sy - sh + 1, T.g3);
  rect(t, sx, sy, sw, sh, T.g4);
  rect(t, sx, sy, sw, 1, T.g5);
  rect(t, sx, sy + sh - 2, sw, 2, T.g3);
  outline(t);
  rect(t, bx + 3, by + 4, bw - 6, bh - 6, T.ink);
  rect(t, sx + 2, sy + 2, sw - 4, sh - 5, T.g1);
  stamp(g, t, 0, 0);
  // Three books, each with a paper label on its back.
  const [x, w] = L.books;
  const k = grid(L.w, L.h);
  [[0, 0, T.shade, T.body], [4, 7, T.g4, T.g5], [1, 3, T.mark, T.light]].forEach(([dx, less, fill, lit], i) => {
    const y = L.floor - 10 * (i + 1) + 1;
    rect(k, x + dx, y, w - less, 9, fill);
    rect(k, x + dx, y, w - less, 1, lit);
    rect(k, x + dx + 2, y + 1, 1, 8, T.ink);
    rect(k, x + dx + w - less - 3, y + 1, 1, 8, T.ink);
    rect(k, x + 9, y + 1, w - 20, 7, T.paper);
  });
  outline(k);
  stamp(g, k, 0, 0);
  // The stump.
  const [ux, uw, uh] = STUMP;
  const wood = grid(L.w, L.h), X = L.x + ux;
  limb(wood, X + uw / 2, L.floor - uh + 4, uw / 2 - 1, X + uw / 2, L.floor - 2, uw / 2 + 1, [T.g2, T.g3, T.g4]);
  rect(wood, 0, L.floor + 1, L.w, L.h - L.floor - 1, 0);
  rect(wood, 0, 0, L.w, L.floor - uh, 0);
  bark(wood, 9);
  rect(wood, X, L.floor - uh, uw, 3, T.g5);
  outline(wood);
  stamp(g, wood, 0, 0);
}

const cache = new Map();
/** One sheet. mark: 0 not graded, 1 a tick, 2 a cross. lean: the wind bends its top. light: a light
    set, where the color of a cross sheet is dark, so its cross is light. */
export function sheet(w, h, mark, back, lean, light = false) {
  const key = [w, h, mark, back, lean, light].join();
  if (cache.has(key)) return cache.get(key);
  const g = grid(w + 3, h + 2);
  const [fill, lit, text] = mark === 2 ? [T.mark, T.light, light ? T.light : T.ink] : mark ? [T.paper, T.light, T.deep] : [[T.g5, T.paper, T.g3], [T.g4, T.g5, T.g2], [T.g3, T.g4, T.g1]][back];
  for (let y = 0; y < h; y++) rect(g, 1 + (lean && y < h / 3 ? 1 : 0), 1 + y, w, 1, y ? fill : lit);
  // The upper right corner is folded.
  put(g, w + (lean ? 1 : 0), 1, 0);
  if (!mark) for (let y = 2; y < h - 1; y += 2) rect(g, 2, 1 + y, w - 2 - ((y >> 1) % 2), 1, text);
  else {
    const big = w > 6 ? 2 : 1, y0 = 1 + Math.round((h - w) / 2), n = w - 1;
    for (let k = 0; k < big; k++) {
      if (mark === 2) {
        const m = w > 6 ? 1 : 0;
        line(g, 1 + m + k, y0 + m, w - m - (big - 1) + k, y0 + n - m, text);
        line(g, 1 + m + k, y0 + n - m, w - m - (big - 1) + k, y0 + m, text);
      } else if (big < 2) {
        // Too small for a line at an angle: a short leg and a long one, cell by cell.
        const y = y0 + n;
        put(g, 1, y - 1, text);
        for (let i = 0; i < w - 1; i++) put(g, 2 + i, y - i, text);
      } else {
        const lo = Math.round(n * 0.36);
        line(g, 1 + (big > 1), y0 + n - lo - (big > 1) + k - (big > 1), 1 + lo, y0 + n - 1 - (big > 1) + k, text);
        line(g, 1 + lo, y0 + n - 1 - (big > 1) + k, w - (big > 1), y0 + 1 - (big > 1) + k, text);
      }
    }
  }
  outline(g);
  cache.set(key, g);
  return g;
}

/** The sheet at a point of the picture, or the next one that waits. */
export function sheetAt(s, x, y) {
  let best = null, d = 14;
  for (const p of s.sheets) {
    if (p.mark || p === s.cur || s.queue.includes(p)) continue;
    const e = Math.hypot(p.x + p.w / 2 - x, p.y - p.h / 2 - y);
    if (e < d) { d = e; best = p; }
  }
  return best;
}
const spare = (s) => {
  const c = s.L.x + 30;
  return s.sheets.reduce((a, p) => (p.mark || p === s.cur || s.queue.includes(p) ? a : !a || p.row > a.row || (p.row === a.row && Math.abs(p.x - c) < Math.abs(a.x - c)) ? p : a), null);
};

const turnTo = (s, pose) => { if (s.pose !== pose) { s.from = s.pose; s.pose = pose; s.turn = 0; } };

/** A touch on graded paper: the sheets around it jump. */
export function bump(s, x, y) {
  for (const p of s.sheets) if (Math.hypot(p.x + p.w / 2 - x, p.y - p.h / 2 - y) < 17) p.jump = s.t;
}

/** Grade one by hand. It waits its turn when the otter is busy. */
export function byHand(s, p = spare(s)) {
  if (!p || s.run != null || s.queue.length > 3) return false;
  p.jump = s.t;
  s.queue.push(p);
  return true;
}
const mark = (s, p) => { if (!p.mark) { p.no &&= s.done > 0; p.mark = p.no ? 2 : 1; p.at = s.t; s.done++; } };

/** The script: each sheet gets its mark in a wave that starts at the otter. */
export function runScript(s) {
  if (s.run != null) return false;
  if (s.cur) { mark(s, s.cur); s.cur = null; }
  s.queue = [];
  s.run = 0;
  turnTo(s, "rest");
  return true;
}
export const finished = (s) => s.done === TOTAL;
/** The result at once (reduced motion). */
export function settle(s) {
  for (const p of s.queue) mark(s, p);
  s.queue = [];
  if (s.run != null) for (const p of s.sheets) mark(s, p);
  for (const p of s.sheets) p.at = p.jump = -9;
  s.turn = 1;
}

// By hand, in seconds: the sheet comes, the otter reads it, lifts the stamp, holds, and stamps.
export const HAND = { come: 0.32, read: 0.62, lift: 0.9, slam: 1.08, show: 1.62, back: 1.92 };

export function stepPapers(s, dt) {
  s.t += dt;
  s.turn = Math.min(1, s.turn + dt / (s.pose === "slam" ? 0.07 : s.pose === "rest" ? 0.42 : 0.18));
  s.blink -= dt;
  if (s.blink < -0.12) s.blink = 1.6 + ((s.t * 6.1) % 3);
  for (const d of s.dust) { d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 90 * dt; d.life -= dt; }
  s.dust = s.dust.filter((d) => d.life > 0);
  if (s.run != null) {
    s.run += dt;
    for (const p of s.sheets) if (!p.mark && p.late <= s.run) mark(s, p);
    return;
  }
  if (!s.cur && s.queue.length) { s.cur = s.queue.shift(); s.u = 0; }
  if (!s.cur) return turnTo(s, "wait");
  const was = s.u;
  s.u += dt;
  if (s.u < HAND.read) turnTo(s, "look");
  else if (s.u < HAND.slam) turnTo(s, "lift");
  else if (s.u < HAND.show) turnTo(s, "slam");
  if (was < HAND.slam + 0.06 && s.u >= HAND.slam + 0.06) {
    mark(s, s.cur);
    const x = s.L.x + 33, y = s.L.floor - STUMP[2] - 2;
    for (let i = 0; i < 12; i++) s.dust.push({ x: x + (i - 5.5) * 1.6, y, vx: (i - 5.5) * 9, vy: -22 - ((i * 7) % 5) * 6, life: 0.36 });
  }
  if (s.u >= HAND.show) turnTo(s, "wait");
  if (s.u >= HAND.back) s.cur = null;
}

export const lively = (s) => s.cur || s.queue.length || s.turn < 1 || s.dust.length || (s.run != null && s.run < 2.6);

const ease = (u) => 1 - (1 - Math.min(1, Math.max(0, u))) ** 3;
export function paintPapers(s, g) {
  const { L } = s;
  g.a.set(s.bg.a);
  const gust = s.t * 34;
  for (const p of s.sheets) {
    if (p === s.cur) continue;
    const a = s.t - p.at, j = s.t - p.jump;
    const up = a < 0.34 ? Math.sin((a / 0.34) * Math.PI) * 6 : j < 0.2 ? Math.sin((j / 0.2) * Math.PI) * 4 : s.queue.includes(p) ? 2 : 0;
    const lean = !p.mark && (gust - p.x + p.y * 0.8 + p.wind * 14 + 4000) % 330 < 13;
    stamp(g, sheet(p.w, p.h, p.mark, p.mark ? 0 : p.back, lean, s.light), p.x - 1, p.y - p.h - 1 - Math.round(up));
  }
  // The body moves in steps of a twelfth of a second; a blow is not held back.
  const turn = s.turn >= 1 ? 1 : ease(Math.ceil(s.turn * 5) / 5);
  const pose = between(POSES[s.from], POSES[s.pose], turn);
  const deskY = L.floor - STUMP[2] - 1, deskX = L.x + 33;
  const flat = (tone) => { rect(g, deskX - 10, deskY - 2, 20, 1, T.ink); rect(g, deskX - 10, deskY - 1, 20, 2, tone); };
  if (s.cur && s.u >= HAND.come && s.u < HAND.slam + 0.1) flat(T.paper);
  if (s.run != null) {
    stamp(g, STAMP, deskX + 1, deskY - 12);
  }
  paintOtter(g, L.x, L.floor + 1, pose, { breath: Math.floor(s.t * 1.2) % 2, shut: s.blink < 0, wag: Math.floor(s.t * 1.6) % 2, held: s.run == null });
  for (const d of s.dust) rect(g, d.x, d.y, 1, 1, T.light);
  if (!s.cur) return;
  // The sheet in the hand of the otter: it comes, and it goes back with its mark.
  const c = s.cur, home = [c.x + c.w / 2, c.y];
  const fly = (u, a, b, high) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - Math.sin(u * Math.PI) * high];
  const show = (x, y, w, h) => stamp(g, sheet(w, h, c.mark, 0, false, s.light), x - w / 2 - 1, y - h - 1);
  if (s.u < HAND.come) {
    const u = s.u / HAND.come;
    const [x, y] = fly(u, home, [deskX, deskY], 16);
    show(x, y, Math.round(c.w + (16 - c.w) * u), Math.round(c.h + (20 - c.h) * u));
  } else if (s.u >= HAND.slam + 0.1 && s.u < HAND.show) show(deskX + 12, deskY - 4 - ease((s.u - HAND.slam - 0.1) / 0.16) * 13, 16, 20);
  else if (s.u >= HAND.show) {
    const u = ease((s.u - HAND.show) / (HAND.back - HAND.show));
    const [x, y] = fly(u, [deskX + 12, deskY - 16], home, 10);
    show(x, y, Math.round(16 + (c.w - 16) * u), Math.round(20 + (c.h - 20) * u));
  }
}
