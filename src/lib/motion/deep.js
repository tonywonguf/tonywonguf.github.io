// The one place behind the page: what is between, behind and in front of the scenes. Each piece
// is a still picture in cells; src/styles/motion.css moves it with the scroll. Build only.
//
// The middle of a piece is the middle of the page. X is the same as in the scene it belongs to,
// so a root or a fall lands where the scene needs it.
import { dither, grid, limb, outline, put, rect, rng, stamp, at, T } from "../animals/pixel.js";
import { grass, leaves } from "../animals/land.js";
import { threshold } from "../dither.js";
import { SPECTRE } from "../spectre.js";
import { DESK } from "../animals/desk.js";
import { PAPERS } from "../animals/papers.js";
import { RIVER } from "../river/layout.js";
import { createEnd, paintEnd } from "./end.js";

const SCENE = { wide: 460, narrow: 216 };
export const WIDTH = { wide: 660, narrow: 420 };
/** From an x of a scene to an x of a piece. */
export const inPiece = (kind, x) => x + (WIDTH[kind] - SCENE[kind]) / 2;

// How far the earth goes down into the last place, in cells. The words there begin below it.
export const INTO = { wide: 40, narrow: 16 };
// h: the height in cells. y: the top, in cells from the anchor in the page. The numbers of a
// scene come from its layout, so a new height of the scene moves its piece too.
export const PIECES = {
  far: { wide: { h: 372, y: -10 }, narrow: { h: 560, y: -10 } },
  mid: { wide: { h: 372, y: -10 }, narrow: { h: 560, y: -10 } },
  canopy: { wide: { h: 96, y: -12 }, narrow: { h: 78, y: -10 } },
  earth: { wide: { h: 130, y: 74 }, narrow: { h: 126, y: 80 } },
  roots: { wide: { h: 74, y: 196 }, narrow: { h: 60, y: 196 } },
  wood: { wide: { h: 206, y: -14 }, narrow: { h: 226, y: -34 } },
  ledge: { wide: { h: 40, y: DESK.wide.floor - 6 }, narrow: { h: 72, y: DESK.narrow.floor - 6 } },
  drips: { wide: { h: 62, y: DESK.wide.h + 12 }, narrow: { h: 40, y: 0 } },
  shore: { wide: { h: 182, y: RIVER.wide.h - 146 }, narrow: { h: 122, y: RIVER.narrow.h - 82 } },
  hills: { wide: { h: 120, y: -46 }, narrow: { h: 110, y: -34 } },
  ridge: { wide: { h: 110, y: -24 }, narrow: { h: 90, y: -16 } },
  deep: { wide: { h: PAPERS.wide.h - 34 + INTO.wide, y: 34 }, narrow: { h: 640, y: 26 } },
  cave: { wide: { h: 250, y: -20 }, narrow: { h: 330, y: -20 } },
  teeth: { wide: { h: 70, y: 18 }, narrow: { h: 56, y: 0 } },
  end: { wide: { h: 262, y: 0 }, narrow: { h: 350, y: 0 } },
};

const wave = (x, s) => Math.sin(x / 13 + s) * 2.4 + Math.sin(x / 5.3 + s * 2) * 1.5 + Math.sin(x / 31 + s * 3) * 4;

/** Ground between two lines: a lit edge above, stones and dark earth inside, a torn edge below. */
export function soil(g, top, low, seed, { turf = true, stones = 14 } = {}) {
  const r = rng(seed);
  for (let x = 0; x < g.w; x++) {
    const a = Math.round(top(x)), b = Math.round(low(x));
    for (let y = Math.max(0, a); y < Math.min(g.h, b); y++) {
      const up = y - a, down = b - 1 - y, th = threshold(x, y);
      put(g, x, y, turf && up < 2 ? T.snow : turf && up < 5 ? T.g3 : down < 1 ? T.g4 : down < 2 ? T.g3 : 0.62 - up / 30 > th || 0.55 - down / 12 > th ? T.g2 : T.g1);
    }
  }
  for (let i = 0; i < stones; i++) {
    const x = r() * g.w, y = top(x) + 9 + r() * (low(x) - top(x) - 14);
    if (y > low(x) - 5) continue;
    const s = grid(26, 14), n = 2 + r() * 8;
    limb(s, 7, 7, 1.6 + r() * 2.4, 7 + n, 7 + r(), 1.4 + r() * 2, [T.g1, T.g2, T.g3]);
    stamp(g, outline(s, T.g1), x - 7, y - 7);
  }
}

/** One root: it goes down, bends, gets thin, and has small arms. */
export function root(g, x, y, len, seed, thick = 2) {
  const r = rng(seed * 977 + 13);
  let X = x, bend = 0;
  for (let k = 0; k < len; k++) {
    if (k % 5 === 0) bend = (r() - 0.5) * 1.5;
    X += bend * 0.6;
    const w = Math.max(1, Math.round(thick * (1 - k / len) + 0.4));
    rect(g, X, y + k, w, 1, T.g3);
    put(g, X, y + k, k < len * 0.75 ? T.g4 : T.g3);
    if (k > 5 && k < len - 6 && r() < 0.13) {
      const side = r() < 0.5 ? -1 : 1, n = 4 + r() * 8;
      for (let i = 1; i < n; i++) put(g, X + side * i * 0.8, y + k + i * 0.9 + Math.sin(i) * 0.4, T.g3);
    }
  }
}

function trunks(g, list, { tone, lit, density = 1, fade = 60, foot = 0 }) {
  for (const [x, w, lean] of list)
    for (let y = 0; y < g.h; y++) {
      const X = Math.round(x + (lean * y) / g.h + Math.sin(y / 23 + x) * 1.6), W = Math.round(w) + Math.round(Math.max(0, y - g.h + 30) / 5);
      const d = density * Math.min(1, y / fade) * (foot ? Math.min(1, (g.h - y) / foot) : 1);
      dither(g, X - W, y, W * 2, 1, tone, () => d);
      dither(g, X - W, y, Math.max(2, W >> 2), 1, lit, () => d * 0.9);
    }
}
const row = (n, w, seed, thick) => {
  const r = rng(seed);
  return Array.from({ length: n }, (_, i) => [((i + 0.2 + r() * 0.6) / n) * w, thick * (0.6 + r() * 0.8), (r() - 0.5) * 24]);
};

/** A line of hills far away, with small trees on it. */
function hills(g, base, high, seed, tone, lit, trees) {
  const r = rng(seed);
  const y = (x) => base - high * (0.5 + 0.5 * Math.sin(x / 47 + seed)) - Math.sin(x / 17 + seed * 2) * 3;
  for (let i = 0; i < trees; i++) {
    const x = r() * g.w, n = 9 + r() * 13;
    for (let k = 0; k < n; k++) rect(g, x - Math.floor(((k % 5) + k * 0.4) / 2), y(x) - n + k, 1 + Math.floor((k % 5) + k * 0.4), 1, tone);
  }
  for (let x = 0; x < g.w; x++) for (let Y = Math.round(y(x)); Y < g.h; Y++) put(g, x, Y, Y - y(x) < 1 ? lit : tone);
  dither(g, 0, g.h - 34, g.w, 34, 0, (_, Y) => (Y - g.h + 34) / 30);
}

const PAINT = {
  far(g, wide) { trunks(g, row(wide ? 11 : 8, g.w, 41, wide ? 15 : 12), { tone: T.g1, lit: T.g1, density: 0.5, foot: 1 }); },
  mid(g, wide) {
    trunks(g, row(wide ? 6 : 5, g.w, 63, wide ? 9 : 7), { tone: T.g1, lit: T.g2, fade: 70 });
  },
  canopy(g, wide, X) {
    const r = rng(8);
    const vine = (x, len) => {
      for (let k = 0; k < len; k++) {
        const y = 14 + k, q = X(x) + Math.sin(k / 9 + x) * 2;
        put(g, q, y, T.g3);
        if (k % 6 === 3) { const s = r() > 0.5 ? 1 : -1; rect(g, q + (s > 0 ? 1 : -3), y, 3, 1, T.g4); rect(g, q + (s > 0 ? 1 : -2), y + 1, 2, 1, T.g3); }
      }
    };
    const low = wide ? [[-70, 54], [-40, 76], [168, 40], [214, 30], [262, 70], [352, 36], [372, 60], [470, 74], [500, 50], [530, 66]] : [[-60, 50], [-20, 40], [3, 44], [128, 30], [172, 34], [201, 56], [240, 42], [290, 50]];
    low.forEach(([x, n]) => vine(x, n));
    leaves(g, (wide
      ? [[-90, 9, 13], [-58, 13, 12], [-20, 8, 10], [18, 6, 8], [176, 8, 9], [206, 11, 11], [250, 8, 10], [292, 6, 8], [344, 9, 11], [384, 12, 12], [430, 9, 12], [472, 13, 14], [520, 10, 13], [552, 8, 10]]
      : [[-90, 9, 11], [-52, 12, 11], [-14, 9, 10], [6, 6, 7], [134, 7, 8], [160, 9, 9], [190, 12, 11], [226, 9, 11], [262, 11, 11], [306, 9, 11]]
    ).map(([x, y, R]) => [X(x), y + 2, R]), 21);
  },
  // The ground of the marmots goes on to both sides and down, to a torn edge.
  earth(g, wide, X, kind) {
    const y0 = PIECES.earth[kind].y;
    const top = (x) => {
      const s = x - X(0);
      return (wide ? 89 - 12 * Math.exp(-(((s - 318) / 90) ** 2)) + 34 / (1 + Math.exp((s - 150) / 13)) : 95 - 5 * Math.cos((Math.max(-20, Math.min(236, s)) - 108) / 46)) - y0;
    };
    soil(g, (x) => Math.round(top(x)), (x) => g.h - 12 + wave(x, 2), 31, { stones: wide ? 34 : 20 });
    grass(g, (x) => (x > X(0) + 14 && x < X(0) + SCENE[kind] - 14 ? -9 : Math.round(top(x)) - 1), 0, g.w, 12);
  },
  roots(g, wide, X) {
    const list = wide
      ? [[-84, 60, 4], [-52, 44, 3], [-8, 66, 4], [12, 26, 2], [66, 20, 2], [112, 22, 2], [158, 44, 3], [178, 62, 4], [196, 34, 2], [236, 28, 2], [296, 22, 2], [350, 26, 2], [430, 60, 4], [446, 40, 3], [480, 66, 4], [520, 50, 3]]
      : [[-70, 50, 3], [-24, 40, 3], [14, 24, 2], [58, 16, 2], [96, 18, 2], [126, 14, 2], [150, 20, 2], [196, 50, 3], [210, 36, 2], [252, 44, 3]];
    list.forEach(([x, n, w], i) => root(g, X(x), 0, n, i + 3, w));
  },
  // The forest behind the saola: it goes past the picture on both sides.
  wood(g, wide) { trunks(g, row(wide ? 13 : 10, g.w, 87, wide ? 8 : 7), { tone: T.g1, lit: T.g2, density: 0.8, fade: 26, foot: 1 }); },
  ledge(g, wide, X, kind) {
    const line = (x) => (wide ? 6 : 6) + Math.sin((x - X(0)) / 23) * 1.4;
    soil(g, (x) => Math.round(line(x)), (x) => g.h - 9 + wave(x, 5), 47, { stones: wide ? 16 : 14 });
    grass(g, (x) => (x > X(0) + 26 && x < X(0) + SCENE[kind] - 26 ? -9 : Math.round(line(x)) - 1), 0, g.w, 15);
  },
  drips(g, wide, X) {
    const list = wide
      ? [[-60, 50, 3], [-14, 38, 3], [10, 58, 4], [174, 24, 2], [204, 48, 3], [226, 34, 2], [248, 54, 3], [400, 46, 3], [440, 58, 4], [476, 40, 3], [520, 54, 3]]
      : [[-50, 34, 3], [-10, 30, 2], [160, 14, 2], [206, 36, 3], [244, 30, 3]];
    list.forEach(([x, n, w], i) => root(g, X(x), 0, n, i + 40, w));
  },
  // The banks of the river, and the rock under it down to the next open place.
  shore(g, wide, X) {
    if (wide) {
      const low = (x) => g.h - 14 + wave(x, 1);
      const top = (x) => {
        const s = x - X(0);
        return s < 22 ? 6 + Math.sin(s / 9) : s > 452 ? 64 + Math.sin(s / 11) * 2 : 118 + Math.sin(s / 21) * 3;
      };
      soil(g, top, low, 53, { turf: false, stones: 36 });
      for (let x = 0; x < g.w; x++) if (x < X(22) || x > X(452)) { const y = Math.round(top(x)); rect(g, x, y, 1, 2, T.snow); rect(g, x, y + 2, 1, 2, T.g3); }
      grass(g, (x) => (x < X(20) || x > X(454) ? Math.round(top(x)) - 1 : -9), 0, g.w, 4);
      return;
    }
    // On a phone the last fall lands on a shelf, and its water runs to the other side.
    const shelf = 98;
    soil(g, (x) => (x < X(38) && x > X(12) ? shelf : 34 + Math.sin(x / 9) * 2), (x) => g.h - 3 + wave(x, 1) * 0.5, 53, { turf: false, stones: 18 });
    for (let x = X(8); x < X(192); x++) {
      for (let y = shelf - 8; y < shelf - 1; y++) put(g, x, y, y === shelf - 8 ? T.light : y === shelf - 7 ? T.g5 : threshold(x, y) > 0.6 ? T.g4 : T.g3);
      put(g, x, shelf - 1, T.g4);
      if (x % 7 < 4) put(g, x, shelf - 5 + (x % 3), T.g5);
    }
  },
  hills(g, wide) { hills(g, 64, 26, 2, T.g1, T.g1, wide ? 20 : 12); dither(g, 0, 0, g.w, g.h, 0, () => 0.45); },
  ridge(g, wide) { hills(g, 60, 16, 5, T.g1, T.g2, wide ? 14 : 9); },
  // Below the hill of papers: layers of earth, with things from the first screen in them.
  deep(g, wide, X, kind) {
    const y0 = PIECES.deep[kind].y, w = SCENE[kind];
    const edge = (x) => {
      const u = (x - X(0) - w / 2) / (w / 2);
      return Math.abs(u) > 0.93 ? (wide ? 32 + u * u * 21 : 30 + u * u * 17) + Math.max(0, Math.abs(u) - 1) * -14 - y0 + 1 : wide ? 98 : 140;
    };
    const low = (x) => g.h - 13 + wave(x, 4);
    soil(g, (x) => Math.round(edge(x)), low, 71, { turf: false, stones: wide ? 46 : 40 });
    for (let x = 0; x < g.w; x++) if (Math.abs(x - g.w / 2) > w * 0.47) rect(g, x, Math.round(edge(x)), 1, 2, T.snow);
    grass(g, (x) => (Math.abs(x - g.w / 2) > w * 0.48 ? Math.round(edge(x)) - 1 : -9), 0, g.w, 19);
    // Bands of older earth.
    for (const [k, y1] of (wide ? [216, 230] : [214, 268, 330, 388, 446]).entries())
      for (let x = 0; x < g.w; x++) {
        const y = Math.round(y1 + Math.sin(x / (41 + k * 9) + k) * 5 + Math.sin(x / 13) * 1.2);
        if (x % (17 + k * 5) < 11 + k) put(g, x, y, T.g3);
        for (let j = 1; j < 9; j++) if (0.55 - j / 16 > threshold(x, y + j) && at(g, x, y + j)) put(g, x, y + j, T.g2);
      }
    const spots = wide ? [[-58, 200, 0], [24, 222, 2], [168, 226, 5], [470, 210, 3]] : [[-40, 230, 0], [-22, 372, 2], [234, 396, 1], [240, 280, 3]];
    for (const [x, y, turn] of spots) stamp(g, tile(4, turn, T.g2, T.g3), X(x), y - 8);
  },
  cave(g, wide) {
    const r = rng(90);
    for (let i = 0; i < (wide ? 34 : 24); i++) {
      const x = r() * g.w, y = g.h * (0.12 + r() * 0.8), n = 12 + r() * 30;
      limb(g, x, y, 5 + r() * 9, x + n, y + (r() - 0.5) * 9, 5 + r() * 8, [T.g1]);
      for (let k = 0; k < n; k++) if (k % 6 < 4) put(g, x + k, y - 7 - Math.sin((k / n) * 3) * 3, T.g2);
    }
    dither(g, 0, 0, g.w, g.h, 0, (_, y) => 0.3 + Math.max(0, (y - g.h + 70) / 70));
  },
  teeth(g, wide, X) {
    const list = wide ? [[-80, 40, 9], [-40, 26, 6], [6, 34, 7], [186, 22, 5], [204, 44, 8], [262, 30, 6], [330, 48, 9], [352, 24, 5], [396, 30, 6], [446, 54, 10], [474, 34, 7], [520, 50, 9]] : [[-50, 34, 7], [2, 20, 5], [124, 14, 4], [150, 20, 5], [176, 14, 4], [204, 40, 8], [240, 28, 6]];
    for (const [x, n, w] of list)
      for (let k = 0; k < n; k++) {
        const q = Math.max(0.5, w * (1 - k / n) ** 0.8);
        for (let i = -q; i < q; i++) put(g, X(x) + i, k, i < -q * 0.5 ? T.g4 : i < q * 0.2 ? T.g3 : T.g2);
      }
  },
  end(g, wide, X, kind) { const s = createEnd(kind, { all: true }); paintEnd(s, g); },
};

/** A Spectre tile as a sprite. size: cells for one edge. turn: twelfths of a turn. */
export function tile(size, turn, fill, edge) {
  const a = (turn * Math.PI) / 6;
  const p = SPECTRE.map(([x, y]) => [(x * Math.cos(a) - y * Math.sin(a)) * size, (x * Math.sin(a) + y * Math.cos(a)) * size]);
  const x0 = Math.min(...p.map((q) => q[0])) - 2, y0 = Math.min(...p.map((q) => q[1])) - 2;
  const g = grid(Math.ceil(Math.max(...p.map((q) => q[0])) - x0 + 3), Math.ceil(Math.max(...p.map((q) => q[1])) - y0 + 3));
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      let on = false;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [ax, ay] = p[i], [bx, by] = p[j], X = x + x0, Y = y + y0;
        if (ay > Y !== by > Y && X < ((bx - ax) * (Y - ay)) / (by - ay) + ax) on = !on;
      }
      if (on) g.a[y * g.w + x] = fill;
    }
  return outline(g, edge);
}

export const FALL = { w: 20, period: 36, times: 12 };
/** Falling water that repeats after `period` cells, so a move of one period has no seam. */
function water() {
  const g = grid(FALL.w, FALL.period * FALL.times);
  for (let x = 0; x < g.w; x++) {
    const k = Math.abs(Math.sin(x * 12.9898) * 43758.5453) % 1;
    for (let y = 0; y < g.h; y++) {
      const u = (y / FALL.period + k * 7) % 1;
      put(g, x, y, u < 0.12 ? T.light : u < 0.3 ? T.g5 : u < 0.62 ? T.g4 : T.g3);
    }
  }
  return g;
}
export const SHARDS = 7;
/** Near things: a bunch of leaves at the edge of the screen, and reeds. */
function bunch() {
  const g = grid(54, 64);
  leaves(g, [[20, 20, 13], [30, 34, 13], [18, 46, 11]], 77);
  for (let i = 0; i < g.a.length; i++) if (g.a[i] >= T.g3 && g.a[i] <= T.g5) g.a[i]--;
  return g;
}
export function piece(id, kind) {
  if (id === "fall") return water();
  if (id === "near") return bunch();
  if (id.startsWith("tile")) return tile(kind === "wide" ? 6 : 5, Number(id.slice(4)) * 2 + 1, T.g2, T.g4);
  const g = grid(WIDTH[kind], PIECES[id][kind].h);
  PAINT[id](g, kind === "wide", (x) => inPiece(kind, x), kind);
  return g;
}
export const IDS = [...Object.keys(PIECES), "fall", "near", ...Array.from({ length: SHARDS }, (_, i) => `tile${i}`)];
