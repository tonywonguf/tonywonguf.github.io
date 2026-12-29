// The floor of the first screen: Spectre tiles from edge to edge, with a clearing in which
// the words stand. No DOM here. The build (scripts/floor-data.mjs) and the page
// (src/scripts/floor.js) draw with this one file, so the picture in the first HTML and the
// first live frame are the same.
//
// All lengths are in cells. One cell is one pixel of the pixel world (--c in the CSS: 2, 3, 4
// or 5 CSS px). The point (0, 0) is in the middle of the screen, EAVES cells above the lower edge of the
// top bar: the floor ends there in whole tiles, and the signs of the bar hang over its rim. A wider
// screen shows more tiles and never other tiles.

import { patch } from "./spectre.js";
import { outline } from "./template.js";
import { buildGraph, largestComponent, tileCenter } from "./graph.js";
import { threshold } from "./dither.js";
import { particles, pixelsOf } from "./fx.js";

export const EAVES = 16; // the cells of the floor behind the top bar (.floor and .hero in site.css have it too)
export const LIP = 36; // the bottom rows that change with the height of the screen (one tile and its light)

// unit: the cells for each edge unit of a tile. part: the place in the tiling (edge units) that
// is the point (0, 0), then the half width and the depth to take.
// boxes: the boxes that hold words, [x0, y0, x1, y1]. They mirror the hero rows in site.css, EAVES cells lower.
// width: the width of the still picture. narrow and usual: the width of the narrowest and of
// the usual screen, for the start of the snake. ends: the heights of the floor. pond: the
// middle and the half size of the clearing.
export const LAYOUTS = {
  tall: {
    unit: 5,
    part: [23 + EAVES / 5, -20, 54, 74],
    width: 368,
    narrow: 160,
    usual: 195,
    ends: [342],
    margin: 4,
    pond: [0, 175, 78, 115],
    start: { at: [22, 40], length: 7, food: [68, 60] },
    boxes: [
      [-54, 90, 54, 164],
      [-54, 168, 54, 196],
      [-28, 199, 28, 210],
      [-62, 210, 62, 222],
      [-62, 226, 62, 249],
      [-64, 251, 64, 273], // the links and the fruit: wider, and the floor of a phone splits
    ],
  },
  wide: {
    unit: 6,
    part: [10 + EAVES / 6, -23, 74, 52],
    width: 560,
    narrow: 340,
    usual: 427,
    ends: [234, 260, 288],
    margin: 7,
    pond: [0, 128, 170, 80],
    start: { at: [150, 56], length: 9, food: [160, 116] },
    boxes: [
      [-137, 76, 137, 130],
      [-102, 129, 102, 142],
      [-76, 146, 76, 156],
      [-88, 163, 88, 179],
    ],
  },
};

// The screens, from the default to the largest. A later match wins. c: CSS px of a cell (a
// rem value on the page, so a larger root font makes the full first screen larger). The floor
// ends above the lower edge of the screen, so that the heading of the work shows.
export const SCREENS = [
  { c: 2, floor: "tall", rows: 342 },
  { media: "(min-width: 600px) and (min-height: 900px)", c: 3, rows: 342 },
  { media: "(min-width: 1020px)", c: 3, floor: "wide", rows: 234 },
  { media: "(min-width: 1020px) and (min-height: 876px)", rows: 260 },
  { media: "(min-width: 1020px) and (min-height: 960px)", rows: 288 },
  { media: "(min-width: 1500px) and (min-height: 860px)", c: 4, rows: 234 },
  { media: "(min-width: 1500px) and (min-height: 1120px)", rows: 260 },
  { media: "(min-width: 1500px) and (min-height: 1232px)", rows: 288 },
  { media: "(min-width: 2200px) and (min-height: 1180px)", c: 5, rows: 234 },
  { media: "(min-width: 2200px) and (min-height: 1364px)", rows: 260 },
  { media: "(min-width: 2200px) and (min-height: 1504px)", rows: 288 },
];
export const WIDE = "(min-width: 1020px)";

// The middle of the largest circle in a tile (its radius is 1.07), for the face and the fruit.
// In edge units, in the frame of the tile.
const HEART = [1.08, 1.08];

const gapTo = (box, x, y) =>
  Math.hypot(Math.max(box[0] - x, 0, x - box[2]), Math.max(box[1] - y, 0, y - box[3]));

/** The part of the tiling near the first screen. */
export const cutOut = ({ part: [px, py, half, deep] }) => patch(4, [px - deep, py - half, px + 4, py + half]);

/** Every tile near the first screen, in cells: outline, middle, heart and neighbours. The page
    cuts the part out in a task before this one, because the two together block a slow phone. */
export function allTiles(layout, raw = cutOut(layout)) {
  const { unit } = layout;
  const [px, py] = layout.part;
  const { adj } = buildGraph(raw);
  const shape = outline();
  // The tiling lies on its side here: only that way it covers the widest floor with no hole.
  const put = (x, y) => [(y - py) * unit, (px - x) * unit];
  return raw.map((t, i) => {
    const at = ([x, y]) => put(t.c * x - t.s * y + t.x, t.s * x + t.c * y + t.y);
    return { poly: shape.map(at), mid: put(...tileCenter(t)), heart: at(HEART), adj: adj[i] };
  });
}

/** The floor for a height: which tiles are down. A tile near a word, or past an end, is not. */
export function lay(layout, tiles, rows) {
  const { boxes, margin, unit } = layout;
  const free = tiles.map(({ poly, mid }) => {
    const near = boxes.filter((b) => gapTo(b, mid[0], mid[1]) < margin + 4 * unit);
    return poly.every(([x, y]) => y > 1 && y < rows && near.every((b) => gapTo(b, x, y) > margin));
  });
  // A tile that lost nearly all its neighbours is a crumb in the clearing, not floor.
  const { nodes } = largestComponent(tiles.map((t) => t.adj), (i) => free[i]);
  const down = new Uint8Array(tiles.length);
  for (const i of nodes) down[i] = 1;
  return down;
}

/** The tile of each cell of a window: x from left, cols wide, y from 0, rows high. -1 = none. */
export function raster(tiles, left, cols, rows) {
  const ids = new Int16Array(cols * rows).fill(-1);
  const cuts = Array.from({ length: 32 }, () => []);
  tiles.forEach(({ poly }, k) => {
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    // Plain tests: this runs for each corner of each tile, and Math.min took most of the time.
    for (const p of poly) {
      if (p[0] < x0) x0 = p[0];
      if (p[0] > x1) x1 = p[0];
      if (p[1] < y0) y0 = p[1];
      if (p[1] > y1) y1 = p[1];
    }
    if (x1 < left || x0 > left + cols || y1 < 0 || y0 > rows) return;
    const top = Math.floor(y0);
    for (const c of cuts) c.length = 0;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, ay] = poly[i];
      const [bx, by] = poly[j];
      const from = Math.ceil(Math.min(ay, by) - 0.5);
      const to = Math.ceil(Math.max(ay, by) - 0.5);
      for (let y = from; y < to; y++) cuts[y - top].push(ax + ((bx - ax) * (y + 0.5 - ay)) / (by - ay));
    }
    cuts.forEach((c, dy) => {
      const y = top + dy;
      if (y < 0 || y >= rows) return;
      c.sort((a, b) => a - b);
      for (let n = 0; n + 1 < c.length; n += 2) {
        const from = Math.max(0, Math.ceil(c[n] - left - 0.5));
        const to = Math.min(cols, Math.ceil(c[n + 1] - left - 0.5));
        for (let x = from; x < to; x++) ids[y * cols + x] = k;
      }
    });
  });
  return ids;
}

/**
 * The tiles on which the snake can play: the largest part of the floor in which each two
 * tiles are on one circle (a biconnected component), so that the snake can always get out.
 */
export function playground(tiles, keep) {
  const n = tiles.length;
  const depth = new Int32Array(n).fill(-1);
  const low = new Int32Array(n);
  let best = [];
  for (let s = 0; s < n; s++) {
    if (depth[s] >= 0 || !keep(s)) continue;
    depth[s] = low[s] = 0;
    const walk = [[s, -1, 0]];
    const open = [s];
    while (walk.length) {
      const top = walk[walk.length - 1];
      const [u, from] = top;
      const v = tiles[u].adj[top[2]++];
      if (v === undefined) {
        walk.pop();
        if (from < 0) continue;
        low[from] = Math.min(low[from], low[u]);
        if (low[u] >= depth[from]) {
          const part = [from, ...open.splice(open.indexOf(u))];
          if (part.length > best.length) best = part;
        }
      } else if (v !== from && keep(v)) {
        if (depth[v] >= 0) low[u] = Math.min(low[u], depth[v]);
        else {
          depth[v] = low[v] = depth[u] + 1;
          walk.push([v, u, 0]);
          open.push(v);
        }
      }
    }
  }
  const nodes = best.sort((a, b) => a - b);
  const local = new Map(nodes.map((g, l) => [g, l]));
  return { nodes, local, adj: nodes.map((g) => tiles[g].adj.filter((v) => local.has(v)).map((v) => local.get(v))) };
}

// The codes of a cell: 0 nothing, 1 to 4 the floor (strong to faint), then four solid colours
// (accent, food, ink, white), then the same four in a pale form, then the light of the season.
export const [LIPS, SLAB, SPECK, LIT, ACCENT, SIGNAL, INK, SHINE] = [1, 2, 3, 4, 5, 6, 7, 8];
export const PALE = 4; // from a solid colour to its pale form
/** How much of the accent the floor codes 0 to 4 have, 0 to 255. */
export const STRENGTH = [0, 110, 30, 78, 78];
/**
 * The light of the season. RAY shows in both modes. RIM is the solid edge of the floor: only on a
 * dark page, and LIPS on a light one. SHADE makes the dither wider on a light page, and it is
 * SLAB on a dark one.
 */
export const [RAY, RIM, SHADE] = [1, 2, 3].map((n) => SHINE + PALE + n);
/**
 * The tones of the pulse (src/lib/pulse.js): a high tile, a raised tile, a low tile and the front side
 * of a raised one. Then a high and a raised tile below the words, and the lines between those tiles.
 */
export const [HIGH, UP, LOW, SIDE, UNDER_HIGH, UNDER_UP, SEAM] = [1, 2, 3, 4, 5, 6, 7].map((n) => SHADE + n);
/** A tile of the clearing that a pulse found: its lines show from then on (below() in src/lib/pulse.js). */
export const FOUND = 2;
/** How much of the accent they have, 0 to 255. A bare tile has 30. The words keep a contrast of 4.5 to 1. */
export const PULSE_STRENGTH = [112, 70, 12, 150, 52, 44, 14];

/**
 * The food for each season, 9 x 9 cells: strawberry, watermelon, persimmon, apple.
 * f fruit (signal), l leaf (accent), k ink, s shine.
 */
export const FRUITS = {
  spring: [
    "...l.l...",
    "..lllll..",
    ".fffffff.",
    ".fsfkfff.",
    ".fffffkf.",
    "..fkffff.",
    "..ffffk..",
    "...fff...",
    "....f....",
  ],
  summer: [
    ".........",
    ".........",
    "sffffffff",
    "lfkfffkfl",
    ".lfffkfl.",
    "..lfffl..",
    "...lll...",
    ".........",
    ".........",
  ],
  autumn: [
    "....k....",
    "..lllll..",
    ".fffffff.",
    "fsfffffff",
    "fsfffffff",
    "fffffffff",
    ".fffffff.",
    "..fffff..",
    ".........",
  ],
  winter: [
    "....l.ll.",
    "....lll..",
    ".fff.fff.",
    "fffffffff",
    "fsfffffff",
    "fsfffffff",
    "fffffffff",
    ".fffffff.",
    "..ff.ff..",
  ],
};
const FRUIT_CODE = { ".": 0, f: SIGNAL, l: ACCENT, k: INK, s: SHINE };

/** The part of a slab that has specks: quiet patterns, so that the floor is not flat. */
const grain = (k) => [0, 0, 8 / 64, 0, 16 / 64][(k * 73 + 41) % 5];

/** True for a tile that a screen shows well enough to play on. half: half the width of the screen. */
export const inside = ({ mid }, half) => Math.abs(mid[0]) < half - 1 && mid[1] > EAVES + 4;

export const GLOW = 6; // the steps in which a warm tile goes out
export const GLOW_MS = 1500;
/** How warm a tile is, 0 to GLOW, some ms after the pointer left it. */
export const warmth = (ms) => Math.max(0, Math.min(GLOW, Math.ceil(GLOW * (1 - ms / GLOW_MS))));
/** The points of a quick move, so that the trail has no holes. step: the distance between two. */
export function between([ax, ay], [bx, by], step) {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
  return Array.from({ length: n }, (_, i) => [ax + ((bx - ax) * (i + 1)) / n, ay + ((by - ay) * (i + 1)) / n]);
}

/** How many tiles of a route show, some ms after it starts: one more each CRUMB_MS, and none before the start. */
export const CRUMB_MS = 22;
export const crumbs = (ms, length) => Math.max(0, Math.min(length, Math.floor(ms / CRUMB_MS)));

/** What lies on the floor. season: null draws food with no fruit. order: -1, or the place of the tile in the snake (0 = head). */
export function newLook(n, season = "winter") {
  return {
    season,
    order: new Int16Array(n).fill(-1),
    length: 1,
    berry: new Uint8Array(n), // a meal that goes through the snake
    food: new Uint8Array(n),
    route: new Uint8Array(n),
    warm: new Uint8Array(n), // the trail of the pointer: 0, or 1 to GLOW
    hot: -1, // the tile under the pointer
    head: null, // { tile, x, y, dx, dy, to }: the head fills its tile up to the line "to"
    tail: null, // the same for the tile that the tail leaves
  };
}

/** The place in the snake at the point (X, y) of tile k, or -1. */
function link(look, k, X, y) {
  if (k < 0) return -1;
  const h = look.head;
  if (h !== null && h.tile === k) return (X - h.x) * h.dx + (y - h.y) * h.dy < h.to ? look.order[k] : -1;
  const t = look.tail;
  if (t !== null && t.tile === k) return (X - t.x) * t.dx + (y - t.y) * t.dy >= t.to ? look.length : -1;
  return look.order[k];
}

// The light of the season is low and comes from the lower right. So it lies on the lower right
// side of each thing: one solid cell at the edge, then a dither that ends after some cells.
export const DEPTH = { edge: 6, shine: 9 };
export const FULL = { edge: 0.5, shine: 0.6 };

/** The steps from (x, y) along (s, s) to the first cell where hit(x, y) is true, or 0: none in n steps. */
function steps(x, y, s, n, hit) {
  for (let d = 1; d <= n; d++) if (hit(x + s * d, y + s * d)) return d;
  return 0;
}

/** The light on a bare tile, 0 to 1: from the edge of the floor, and beside the snake. */
function lightAt(view, look, x, y) {
  const { ids, cols, rows, left, down, tiles } = view;
  const { edge, shine } = DEPTH;
  const { adj } = tiles[ids[y * cols + x]];
  // A window ends, but the floor goes on there, so the end of a window gives no light.
  const d = steps(x, y, 1, edge, (a, b) => a < cols && b < rows && !(down[ids[b * cols + a]] === 1));
  const near = d ? FULL.edge * (1 - d / (edge + 1)) : 0;
  let order = -1;
  let from = -1;
  const e = steps(x, y, -1, shine, (a, b) => a >= 0 && b >= 0 && (order = link(look, (from = ids[b * cols + a]), a + left, b)) >= 0);
  // Strong beside the head, and gone at the tail: the shine goes with the snake.
  // Only from a neighbor: the live floor draws a tile again when it or a neighbor changes.
  return e && adj.includes(from) ? Math.max(near, FULL.shine * (1 - e / (shine + 1)) * (1 - order / look.length)) : near;
}

/**
 * The code of the cell (x, y) of a window.
 * view = { ids, cols, rows, left, down, tiles } and under after the first pulse, look = see newLook().
 */
export function cell(view, look, x, y) {
  const { ids, cols, left, down } = view;
  const i = y * cols + x;
  const k = ids[i];
  const r = x + 1 < cols ? ids[i + 1] : k;
  const b = y + 1 < view.rows ? ids[i + cols] : k;
  const X = x + left; // the pattern follows the page, not the window
  const on = k >= 0 && down[k] === 1;
  if (r !== k || b !== k) {
    const onR = r >= 0 && down[r] === 1;
    const onB = b >= 0 && down[b] === 1;
    if (!on && !onR && !onB) return [k, r, b].some((v) => v >= 0 && view.under?.[v] === FOUND) ? SEAM : 0;
    const n = link(look, k, X, y);
    const nr = r === k ? n : link(look, r, X, y);
    const nb = b === k ? n : link(look, b, X, y);
    if (n >= 0 && (nr < 0 || nb < 0)) return RAY;
    if (n >= 0 || nr >= 0 || nb >= 0) {
      // Two links that follow each other hold together with a dithered seam.
      const next = (n >= 0 && nr >= 0 && Math.abs(n - nr) === 1) || (n >= 0 && nb >= 0 && Math.abs(n - nb) === 1);
      return next && (X + y) & 1 ? ACCENT : 0;
    }
    if (look.hot >= 0 && (k === look.hot || r === look.hot || b === look.hot)) return ACCENT;
    return !on ? LIPS : onR && onB ? 0 : RIM;
  }
  if (!on) return 0;
  const { heart } = view.tiles[k];
  const dx = X - Math.floor(heart[0]);
  const dy = y - Math.floor(heart[1]);
  const far = Math.abs(dx) + Math.abs(dy);
  const t = threshold(X & 7, y & 7);
  const n = link(look, k, X, y);
  if (n >= 0) {
    if (look.berry[k] && far < 5) return far < 4 ? SIGNAL : 0;
    // The front half is solid. The dither gets thinner toward the tail.
    return t < 1.45 - (0.9 * (n + 1)) / look.length ? ACCENT : 0;
  }
  // The fruit lies on its tile. A line around the tile looked like a broken shape.
  if (look.food[k] && look.season !== null) {
    const code = FRUIT_CODE[FRUITS[look.season][dy + 4]?.[dx + 4]];
    if (code) return code;
  }
  if (look.route[k] && far < 3 && !look.food[k]) return ACCENT;
  const light = lightAt(view, look, x, y);
  if (t < light) return RAY;
  if (look.warm[k]) return t < (0.7 * look.warm[k]) / GLOW ? ACCENT + PALE : LIT;
  return t < 1.8 * light ? SHADE : t < grain(k) ? SPECK : SLAB;
}

/** True where the eyes can be: on the first two tiles of the snake. */
export function onFace(view, look, x, y) {
  const k = view.ids[y * view.cols + x];
  return k >= 0 && (look.order[k] === 0 || look.order[k] === 1);
}

/**
 * The marks on top: eyes, tongue and the sparkle of a meal, as [x, y, code, on] in floor
 * cells. on = 1: only on the face (see onFace()).
 * f = { x, y, dx, dy, look: [-1..1, -1..1], blink, tongue: 0..1, eat: null | [x, y, age 0..1] }
 */
export function marks(f) {
  const out = [];
  const cx = Math.floor(f.x);
  const cy = Math.floor(f.y);
  for (const side of [-1, 1]) {
    const ex = Math.round(cx - f.dy * 2.8 * side) - 1;
    const ey = Math.round(cy + f.dx * 2.8 * side) - 1;
    const gx = 1 + Math.round(f.look[0]);
    const gy = 1 + Math.round(f.look[1]);
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        if (f.blink && y !== 2) continue;
        // The pupil stays inside the white: ink is the colour of the ground in the dark sets,
        // so ink at the edge of the head looks like a hole.
        const pupil = f.blink || (x >= gx && x < gx + 2 && y >= gy && y < gy + 2);
        out.push([ex + x, ey + y, pupil ? INK : SHINE, 1]);
      }
  }
  if (f.tongue > 0) {
    const len = Math.round(5 * Math.sin(Math.PI * Math.min(1, f.tongue)));
    for (let a = 0; a < len; a++) {
      const px = cx + f.dx * (9 + a);
      const py = cy + f.dy * (9 + a);
      out.push([Math.round(px), Math.round(py), SIGNAL, 0]);
      if (a === len - 1 && len > 3)
        for (const side of [-1, 1])
          out.push([Math.round(px + f.dx - f.dy * side), Math.round(py + f.dy + f.dx * side), SIGNAL, 0]);
    }
  }
  if (f.eat && f.eat[2] < 1) {
    const [x, y, age] = f.eat;
    for (let n = 0; n < 8; n++) {
      const a = (n * Math.PI) / 4;
      for (let d = 0; d < 3; d++) {
        const far = 6 + 12 * age + d;
        const px = Math.round(Math.floor(x) + Math.cos(a) * far);
        const py = Math.round(Math.floor(y) + Math.sin(a) * far);
        if (threshold(px & 7, py & 7) < 1.1 - age) out.push([px, py, n & 1 ? ACCENT : SIGNAL, 0]);
      }
    }
  }
  return out;
}

const WEATHER_CODE = { a: ACCENT, s: SIGNAL, k: INK, w: SHINE };
/**
 * The weather of the season (src/lib/fx.js) at t seconds, as marks: only over bare tiles, so
 * it is never behind a word and never on the snake or its food.
 */
export function weather(view, look, mode, t, n) {
  const out = [];
  for (const p of particles(look.season, t, view.cols, view.rows, n, 7))
    for (const [x, y, key, alpha] of pixelsOf(look.season, mode, p, (a, b) => threshold(a & 7, b & 7))) {
      if (x < 0 || y < 0 || x >= view.cols || y >= view.rows) continue;
      const k = view.ids[y * view.cols + x];
      if (k < 0 || !view.down[k] || look.order[k] >= 0 || look.food[k]) continue;
      out.push([x + view.left, y, WEATHER_CODE[key] + (alpha < 1 ? PALE : 0), 0]);
    }
  return out;
}

/** Where a point is on the circle around the clearing: -PI..PI, clockwise on the screen. */
export function around(layout, [x, y]) {
  const [cx, cy, rx, ry] = layout.pond;
  return Math.atan2((y - cy) / ry, (x - cx) / rx);
}

/**
 * The weight of a tile for food that the snake finds by itself: about a third of a circle
 * ahead, clockwise and near the clearing. So the snake travels around the words.
 */
export function aheadWeight(layout, head, tile, half) {
  const turn = (around(layout, tile) - around(layout, head) + 4 * Math.PI) % (2 * Math.PI);
  if (turn < 1.2 || turn > 2.4) return 0;
  const [cx, cy, rx, ry] = layout.pond;
  const far = Math.hypot((tile[0] - cx) / rx, (tile[1] - cy) / ry);
  return Math.abs(tile[0]) < half - 5 ? 1 / (0.2 + Math.abs(far - 1.15)) : 0;
}

/** The face of a snake that stands still: from the neck to the head, eyes on the food. */
export function startFace(tiles, body, food) {
  const [x, y] = tiles[body[0]].heart;
  const from = tiles[body[1]].heart;
  const to = food >= 0 ? tiles[food].heart : [x, y];
  const d = Math.hypot(x - from[0], y - from[1]) || 1;
  const l = Math.hypot(to[0] - x, to[1] - y) || 1;
  return { x, y, dx: (x - from[0]) / d, dy: (y - from[1]) / d, look: [(to[0] - x) / l, (to[1] - y) / l], blink: false, tongue: 0, eat: null };
}
