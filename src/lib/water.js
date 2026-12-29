// The water of the first screen: one height field that all waves share. No DOM here.
//
// The field is a grid with one node for each WATER.node x WATER.node cells of the floor. Each
// step is the wave equation with damping. It is linear, so two waves add up and cancel by
// themselves. A node is open water, a wall (the clearing of the words) or slow water (the
// snake). A wave runs around a wall and comes back from it softly.
import { ACCENT, CREST, GLEAM, LIT, PALE, RAY, SHADE, SLAB, SPECK, TROUGH } from "./floor.js";
import { threshold } from "./dither.js";

/** Everything that gives the water its character. */
export const WATER = {
  node: 2, // cells of the floor for one node
  speed: 74, // cells in a second
  damping: 1.25, // the part of the speed that a wave loses in a second
  level: 0.8, // how fast high water goes back to the usual height, so that a pond does not stay full
  strength: 1.3, // the push of a fruit
  wake: 0.2, // the push of the running head of the snake
  beat: 3.8, // how many times in a second a fruit goes up and down
  calm: 0.36, // the seconds in which this bobbing falls to a third
  size: 2, // the radius of a push, in nodes
  shore: 0.04, // the part of a wave that a wall takes in each step
  snake: 0.45, // how easily a wave goes through the snake: 1 is open water
  light: [2.2, 3.4], // the light of a wave: from its height, and from its side to the light
  bend: 5, // how far a slope moves the lines of the tiles, in cells
  float: 2.2, // how far the height moves the fruit and the snake, in cells
  low: 0.05, // a tone below this does not show
};
/** The seconds of one step: one for each frame of a usual screen. */
export const STEP = 1 / 60;
/** The square of the nodes in a step. The grid is stable below 0.5. */
export const LIMIT = 0.45;
const PAD = 10; // nodes around the window that take a wave in, so that it goes out of the picture
const STILL = 0.004; // a height below this is not a wave

export class Water {
  /** view = { ids, cols, rows, down }: the window of the floor. */
  constructor(view, set = WATER) {
    this.set = set;
    this.across = Math.ceil(view.cols / set.node);
    this.deep = Math.ceil(view.rows / set.node);
    this.w = this.across + 2 * PAD;
    this.n = this.w * (this.deep + 2 * PAD);
    this.k = Math.min(LIMIT, ((set.speed * STEP) / set.node) ** 2);
    this.h = new Float64Array(this.n); // the height
    this.v = new Float64Array(this.n); // what a step adds to it
    this.right = new Float64Array(this.n); // how open the way to the node on the right is
    this.below = new Float64Array(this.n);
    this.open = new Float64Array(this.n).fill(1);
    this.tile = new Int32Array(this.n).fill(-1);
    this.keep = new Float64Array(this.n);
    this.wet = new Uint8Array(this.n); // the nodes that show a wave now
    this.pushes = [];
    this.moving = false;
    this.steps = 0;
    const { ids, cols, rows, down } = view;
    const mid = set.node >> 1;
    this.floor = Uint8Array.from(ids, (k) => (k >= 0 && down[k] === 1 ? 1 : 0)); // the cells of the floor
    this.each((i, a, b) => {
      const x = Math.min(cols - 1, a * set.node + mid);
      const y = Math.min(rows - 1, b * set.node + mid);
      this.tile[i] = ids[y * cols + x];
      this.open[i] = this.floor[y * cols + x];
    });
    this.free = this.open.slice();
    this.join();
    // The nodes that a step moves: not the walls, and not the last ring around the window.
    const inner = (i) => this.open[i] && i % this.w > 0 && i % this.w < this.w - 1 && i >= this.w && i < this.n - this.w;
    this.sea = Int32Array.from({ length: this.n }, (_, i) => i).filter(inner);
    const each = Math.exp(-set.damping * STEP);
    this.sink = Math.exp(-set.level * STEP);
    for (let i = 0; i < this.n; i++) {
      const a = i % this.w;
      const b = (i - a) / this.w;
      const out = Math.max(PAD - a, a - (this.w - 1 - PAD), PAD - b, b - (this.n / this.w - 1 - PAD), 0) / PAD;
      const shore = [i - 1, i + 1, i - this.w, i + this.w].some((j) => this.open[j] === 0);
      this.keep[i] = each * (1 - 0.55 * out * out) * (shore ? 1 - set.shore : 1);
    }
  }

  /** Calls back for each node of the window: its number, its column and its row. */
  each(put) {
    for (let b = 0; b < this.deep; b++) for (let a = 0, i = (b + PAD) * this.w + PAD; a < this.across; a++, i++) put(i, a, b);
  }

  /** The node at a cell of the window. */
  at(x, y) {
    return (Math.floor(y / this.set.node) + PAD) * this.w + Math.floor(x / this.set.node) + PAD;
  }

  join() {
    const { open, right, below, w, n } = this;
    for (let i = 0; i < n; i++) {
      right[i] = (i + 1) % w ? Math.min(open[i], open[i + 1]) : 0;
      below[i] = i + w < n ? Math.min(open[i], open[i + w]) : 0;
    }
  }

  /** The snake makes the water under it slow. order: see newLook() in floor.js. */
  cover(order) {
    for (let i = 0; i < this.n; i++) this.open[i] = this.free[i] && order[this.tile[i]] >= 0 ? this.set.snake : this.free[i];
    this.join();
  }

  /** A fruit lands at a cell of the window, and bobs. */
  drop(x, y, strength = this.set.strength) {
    this.pushes.push({ i: this.at(x, y), strength, t: 0 });
    this.moving = true;
  }

  /** The head of the snake goes over a cell of the window. */
  trail(x, y) {
    this.press(this.at(x, y), this.set.wake);
  }

  /** Push the water down (or up) at one place, in one step. */
  press(i, much) {
    const { size } = this.set;
    const far = Math.ceil(2 * size);
    for (let b = -far; b <= far; b++)
      for (let a = -far; a <= far; a++) {
        const j = i + b * this.w + a;
        if (j >= 0 && j < this.n && this.open[j]) this.v[j] -= much * Math.exp(-(a * a + b * b) / (size * size));
      }
    this.moving = true;
  }

  step() {
    if (!this.moving) return;
    const { h, v, right, below, keep, sea, w, k, set, sink } = this;
    this.steps++;
    this.pushes = this.pushes.filter((p) => {
      this.press(p.i, p.strength * Math.exp(-p.t / set.calm) * Math.cos(2 * Math.PI * set.beat * p.t));
      p.t += STEP;
      return p.t < 5 * set.calm;
    });
    for (let q = 0; q < sea.length; q++) {
      const i = sea[q];
      const z = h[i];
      v[i] = (v[i] + k * (right[i] * (h[i + 1] - z) + right[i - 1] * (h[i - 1] - z) + below[i] * (h[i + w] - z) + below[i - w] * (h[i - w] - z))) * keep[i];
    }
    let most = 0;
    for (let q = 0; q < sea.length; q++) {
      const i = sea[q];
      const z = (h[i] + v[i]) * sink;
      h[i] = z;
      if (z > most) most = z;
      else if (-z > most) most = -z;
    }
    if (most < STILL && !this.pushes.length) this.rest();
  }

  rest() {
    this.h.fill(0);
    this.v.fill(0);
    this.pushes = [];
    this.moving = false;
  }
}

// What a slope can move: bare tiles, the lines between them and their light. The edge of the
// floor is the shore, so it stays. Only bare tiles, also warm ones, take light and shade.
const MOVES = 1;
const BARE = 2;
const KIND = new Uint8Array(32);
for (const code of [0, RAY]) KIND[code] = MOVES;
for (const code of [SLAB, SPECK, SHADE, LIT, ACCENT + PALE]) KIND[code] = MOVES | BARE;
// Tables, because a branch on a dither step is slow. TONE: the light or the shade for a depth in
// 64 parts and a cell of the 8 x 8 dither. MIX: what a code becomes with this light or shade.
const TONE = Uint8Array.from({ length: 129 * 64 }, (_, i) => shade((i >> 6) / 64 - 1, threshold(i & 7, (i >> 3) & 7)));
const MIX = Uint8Array.from({ length: 32 * 32 }, (_, i) => (i >> 5 && KIND[i & 31] & BARE ? i >> 5 : i & 31));
const clamp = (v, m) => Math.max(-m, Math.min(m, v));

/** How far a thing at a height floats up or down, in whole cells. */
export const lift = (set, h) => clamp(Math.round(set.float * h), 1);

/**
 * Writes the code of each cell that shows a wave, and of each cell that showed one before.
 * base: the codes of the floor without water. look: see newLook() in floor.js.
 * It runs in each frame for each cell, so it uses flat arrays and makes no object for a cell.
 * It gives the box of these cells, [x0, y0, x1, y1], or null when there is none.
 */
export function paint(view, look, water, base, codes) {
  const { ids, cols, rows, tiles, left } = view;
  const { h, w, wet, free, floor, across, deep, set } = water;
  const { order, food } = look;
  const { node, low } = set;
  const [high, side] = set.light;
  let [x0, y0, x1, y1] = [cols, rows, 0, 0];
  for (let b = 0; b < deep; b++)
    for (let a = 0, i = (b + PAD) * w + PAD; a < across; a++, i++) {
      if (!free[i]) continue;
      const z = h[i];
      // A wall has the height of the water beside it.
      const hx = ((free[i + 1] ? h[i + 1] : z) - (free[i - 1] ? h[i - 1] : z)) / 2;
      const hy = ((free[i + w] ? h[i + w] : z) - (free[i - w] ? h[i - w] : z)) / 2;
      const show = Math.abs(z) * high + Math.abs(hx + hy) * side > low;
      if (!show && !wet[i]) continue;
      wet[i] = show ? 1 : 0;
      const bend = clamp(Math.round(hx * set.bend), 2) + cols * clamp(Math.round(hy * set.bend), 2);
      const up = cols * lift(set, z);
      const tone = (Math.round(64 * depth(high * z - side * (hx + hy), low)) + 64) << 6;
      const yEnd = Math.min(rows, (b + 1) * node);
      const xEnd = Math.min(cols, (a + 1) * node);
      if (a * node < x0) x0 = a * node;
      if (b * node < y0) y0 = b * node;
      if (xEnd > x1) x1 = xEnd;
      if (yEnd > y1) y1 = yEnd;
      for (let y = b * node; y < yEnd; y++)
        for (let x = a * node; x < xEnd; x++) {
          const c = y * cols + x;
          let code = base[c];
          if (show && floor[c]) {
            const k = ids[c];
            if (food[k] === 1) {
              // The fruit goes up and down as one piece, inside the line of its tile.
              const [fx, fy] = tiles[k].heart;
              if (Math.abs(x + left - Math.floor(fx)) < 5 && Math.abs(y - Math.floor(fy)) < 6) code = base[c + cols * lift(set, h[water.at(fx - left, fy)])];
            } else if (up && floor[c + up] && (order[k] >= 0 || order[ids[c + up]] >= 0)) code = base[c + up];
            else if (bend && floor[c + bend] && KIND[code] && KIND[base[c + bend]]) code = base[c + bend];
            code = MIX[(TONE[tone | ((y & 7) << 3) | ((x + left) & 7)] << 5) | code];
          }
          codes[c] = code;
        }
    }
  return x1 ? [x0, y0, x1, y1] : null;
}

/** A tone (above 0: light, below 0: shade) as a part of the full tone, so that many fruits do not get loud. */
export function depth(tone, low) {
  const much = Math.max(0, Math.abs(tone) / (1 + Math.abs(tone)) - low);
  return tone < 0 ? -much : much;
}

/** The code of a cell with this depth and this dither step, or 0 when it keeps its own. */
export function shade(much, t) {
  if (much < 0) return t < -1.1 * much ? TROUGH : 0;
  return t < 0.9 * (much - 0.4) ? CREST : t < 1.7 * much ? GLEAM : 0;
}
