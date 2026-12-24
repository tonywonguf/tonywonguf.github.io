// The floor of the first screen: Spectre tiles from edge to edge, with a clearing in which
// the words stand. No DOM here. The build (scripts/floor-data.mjs) and the page
// (src/scripts/floor.js) draw with this one file, so the picture in the first HTML and the
// first live frame are the same.
//
// All lengths are in cells. One cell is one pixel of the pixel world (--c in the CSS: 2, 3, 4
// or 5 CSS px). The point (0, 0) is the middle of the top edge of the page, so a wider
// screen shows more tiles and never other tiles.

import { patch } from "./spectre.js";
import { outline } from "./template.js";
import { buildGraph, largestComponent, tileCenter } from "./graph.js";
import { threshold } from "./dither.js";
import { FRUITS } from "./fieldlayout.js";

export const LIP = 28; // the bottom rows that change with the height of the screen (one tile)

// unit: the cells for each edge unit of a tile. part: the place in the tiling (edge units) that
// is the middle of the top edge of the page, then the half width and the depth to take.
// boxes: the boxes that hold words, [x0, y0, x1, y1]. They mirror the hero rows in site.css.
// width: the width of the still picture. narrow: the narrowest screen, for the start of the
// snake. ends: the heights of the floor. pond: the middle and the half size of the clearing.
export const LAYOUTS = {
  tall: {
    unit: 5,
    part: [-6, -85, 52, 102],
    width: 280,
    narrow: 180,
    ends: [424, 446, 490],
    margin: 6,
    shift: [-24, -21],
    pond: [0, 214, 78, 130],
    start: { at: [34, 78], length: 7 },
    boxes: [
      [-57, 0, 57, 28],
      [-54, 104, 54, 174],
      [-54, 182, 54, 208],
      [-40, 212, 40, 247],
      [-54, 256, 54, 279],
      [-48, 283, 48, 304],
      [-54, 308, 54, 326],
    ],
  },
  wide: {
    unit: 6,
    part: [-24, -22, 60, 64],
    width: 560,
    narrow: 366,
    ends: [270, 292, 322],
    margin: 11,
    shift: [-6, -12],
    pond: [0, 148, 170, 92],
    start: { at: [120, 62], length: 9 },
    boxes: [
      [-46, 0, 46, 22],
      [-137, 92, 137, 137],
      [-102, 143, 102, 156],
      [-76, 160, 76, 170],
      [-78, 177, 78, 193],
      [-52, 197, 52, 212],
    ],
  },
};

// The screens, from the default to the largest. A later match wins. c: CSS px of a cell (a
// rem value on the page, so a larger root font makes the full first screen larger).
export const SCREENS = [
  { c: 2, floor: "tall", rows: 424 },
  { media: "(min-height: 801px)", rows: 446 },
  { media: "(min-height: 849px)", rows: 490 },
  { media: "(min-width: 600px) and (min-height: 700px)", c: 3, rows: 424 },
  { media: "(min-width: 1100px)", c: 3, floor: "wide", rows: 270 },
  { media: "(min-width: 1100px) and (min-height: 746px)", rows: 292 },
  { media: "(min-width: 1100px) and (min-height: 813px)", rows: 322 },
  { media: "(min-width: 1500px) and (min-height: 860px)", c: 4, rows: 270 },
  { media: "(min-width: 1500px) and (min-height: 996px)", rows: 292 },
  { media: "(min-width: 1500px) and (min-height: 1085px)", rows: 322 },
  { media: "(min-width: 2200px) and (min-height: 1180px)", c: 5, rows: 270 },
  { media: "(min-width: 2200px) and (min-height: 1250px)", rows: 292 },
  { media: "(min-width: 2200px) and (min-height: 1360px)", rows: 322 },
];
export const WIDE = "(min-width: 1100px)";

// The middle of the largest circle in a tile (its radius is 1.07), for the face and the fruit.
// In edge units, in the frame of the tile.
const HEART = [1.08, 1.08];

const gapTo = (box, x, y) =>
  Math.hypot(Math.max(box[0] - x, 0, x - box[2]), Math.max(box[1] - y, 0, y - box[3]));

/** Every tile near the first screen, in cells: outline, middle, heart and neighbours. */
export function allTiles(layout) {
  const { shift, unit } = layout;
  const [px, py, half, deep] = layout.part;
  const raw = patch(4, [px - half, py - 4, px + half, py + deep]);
  const { adj } = buildGraph(raw);
  const shape = outline();
  return raw.map((t, i) => {
    const at = ([x, y]) => [
      (t.c * x - t.s * y + t.x - px) * unit + shift[0],
      (t.s * x + t.c * y + t.y - py) * unit + shift[1],
    ];
    const mid = tileCenter(t);
    return {
      poly: shape.map(at),
      mid: [(mid[0] - px) * unit + shift[0], (mid[1] - py) * unit + shift[1]],
      heart: at(HEART),
      adj: adj[i],
    };
  });
}

/** The floor for a height: which tiles are down. A tile near a word, or past the end, is not. */
export function lay(layout, tiles, rows) {
  const { boxes, margin, unit } = layout;
  const free = tiles.map(({ poly, mid }) => {
    const near = boxes.filter((b) => gapTo(b, mid[0], mid[1]) < margin + 4 * unit);
    return poly.every(([x, y]) => y < rows && near.every((b) => gapTo(b, x, y) > margin));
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
  const cuts = Array.from({ length: LIP + 4 }, () => []);
  tiles.forEach(({ poly }, k) => {
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const [x, y] of poly) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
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

// The codes of a cell: 0 nothing, 1 to 4 the floor (strong to faint), then solid colours.
export const [LIPS, SLAB, SPECK, LIT, ACCENT, SIGNAL, INK, SHINE] = [1, 2, 3, 4, 5, 6, 7, 8];
/** How much of the accent the floor codes 0 to 4 have, 0 to 255. */
export const STRENGTH = [0, 110, 30, 78, 78];
const FRUIT_CODE = { ".": 0, f: SIGNAL, l: ACCENT, k: INK, s: SHINE };

/** The part of a slab that has specks: quiet patterns, so that the floor is not flat. */
const grain = (k) => [0, 0, 8 / 64, 0, 16 / 64][(k * 73 + 41) % 5];

/** What lies on the floor. season: null draws food with no fruit. order: -1, or the place of the tile in the snake (0 = head). */
export function newLook(n, season = "winter") {
  return {
    season,
    order: new Int16Array(n).fill(-1),
    length: 1,
    berry: new Uint8Array(n), // a meal that goes through the snake
    food: new Uint8Array(n),
    route: new Uint8Array(n),
    lit: new Uint8Array(n),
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

/**
 * The code of the cell (x, y) of a window.
 * view = { ids, cols, rows, left, down, tiles }, look = see newLook().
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
    if (!on && !onR && !onB) return 0;
    const n = link(look, k, X, y);
    const nr = r === k ? n : link(look, r, X, y);
    const nb = b === k ? n : link(look, b, X, y);
    if (n >= 0 || nr >= 0 || nb >= 0) {
      // Two links that follow each other hold together with a dithered seam.
      const next = (n >= 0 && nr >= 0 && Math.abs(n - nr) === 1) || (n >= 0 && nb >= 0 && Math.abs(n - nb) === 1);
      return next && (X + y) & 1 ? ACCENT : 0;
    }
    if ((on && look.food[k]) || (onR && look.food[r]) || (onB && look.food[b])) return SIGNAL;
    if (look.hot >= 0 && (k === look.hot || r === look.hot || b === look.hot)) return ACCENT;
    return on && onR && onB ? 0 : LIPS;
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
  if (look.food[k]) {
    if (look.season === null || Math.abs(dx) > 4 || Math.abs(dy) > 4) return 0;
    return FRUIT_CODE[FRUITS[look.season][dy + 4][dx + 4]];
  }
  if (look.route[k] && far < 3) return ACCENT;
  if (look.lit[k]) return LIT;
  return t < grain(k) ? SPECK : SLAB;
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

/** Where a point is on the circle around the clearing: -PI..PI, clockwise on the screen. */
export function around(layout, [x, y]) {
  const [cx, cy, rx, ry] = layout.pond;
  return Math.atan2((y - cy) / ry, (x - cx) / rx);
}

/**
 * The weight of a tile for food that the snake finds by itself: about a third of a circle
 * ahead, clockwise and near the clearing. So the snake travels around the words.
 */
export function aheadWeight(layout, head, tile, reach) {
  const turn = (around(layout, tile) - around(layout, head) + 4 * Math.PI) % (2 * Math.PI);
  if (turn < 1.2 || turn > 2.4) return 0;
  const [cx, cy, rx, ry] = layout.pond;
  const far = Math.hypot((tile[0] - cx) / rx, (tile[1] - cy) / ry);
  return Math.abs(tile[0]) < reach ? 1 / (0.2 + Math.abs(far - 1.15)) : 0;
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
