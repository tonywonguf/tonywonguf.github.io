// The water of the first screen: one height field that all waves share. No DOM here.
//
// The field is a grid with one node for each WATER.node x WATER.node cells of the floor. Each
// step is the wave equation with damping. It is linear, so two waves add up and cancel by
// themselves. A node is open water, a wall (the clearing of the words) or slow water (the
// snake). A wave runs around a wall and comes back from it softly.
//
// The page loads this file with the first touch of the floor (src/scripts/floor.js).
import { ACCENT, CREST, LIT, PALE, SLAB, SPECK, TROUGH, WAVE } from "./floor.js";

/** Everything that gives the water its character. */
export const WATER = {
  node: 2, // cells of the floor for one node
  speed: 74, // cells in a second
  damping: 0.7, // the part of the speed that a wave loses in a second
  level: 0.6, // how fast high water goes back to the usual height, so that a pond does not stay full
  strength: 1.55, // the push of a fruit
  beat: 3.8, // how many times in a second a fruit goes up and down
  calm: 0.28, // the seconds in which this bobbing falls to a third
  size: 2, // the radius of a push, in nodes
  shore: 0.25, // the part of a wave that a wall takes in each step
  snake: 0.45, // how easily a wave goes through the snake: 1 is open water
  steps: [0.18, 0.16, 0.38], // the height where a low place, a wave and a high wave start
  stay: 0.6, // the part of this height that a cell needs to keep its step
  hold: 4, // the steps in which a cell does not turn back
  float: 0.3, // the height that lifts a fruit by a cell
};
/** The seconds of one step: one for each frame of a usual screen. */
export const STEP = 1 / 60;
/** The square of the nodes in a step. The grid is stable below 0.5. */
export const LIMIT = 0.45;
const LATE_MS = 100; // the live water plays no more than this in one frame
const BOB_STEPS = 8; // the steps in which a fruit does not move again
const PAD = 10; // nodes around the window that take a wave in, so that it goes out of the picture
const STILL = 0.01; // below this the water is still: no cell shows a height that is so small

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
    this.state = new Int8Array(view.ids.length); // the step of each cell: see level()
    this.last = new Int8Array(view.ids.length); // the direction of its last change: 1 up, -1 down
    this.until = new Uint32Array(view.ids.length); // the cell does not turn back before this step
    this.pushes = [];
    this.moving = false;
    this.steps = 0;
    const { ids, cols, rows, down } = view;
    const mid = set.node >> 1;
    // Plain loops: this runs when the page starts, and a callback for each cell is ten times slower.
    this.floor = new Uint8Array(ids.length); // the cells of the floor
    for (let c = 0; c < ids.length; c++) if (ids[c] >= 0 && down[ids[c]] === 1) this.floor[c] = 1;
    this.each((i, a, b) => {
      const x = Math.min(cols - 1, a * set.node + mid);
      const y = Math.min(rows - 1, b * set.node + mid);
      this.tile[i] = ids[y * cols + x];
      this.open[i] = this.floor[y * cols + x];
    });
    this.free = this.open.slice();
    this.join();
    // The nodes that a step moves: not the walls, and not the last ring around the window.
    const { w, n, open } = this;
    const high = n / w;
    const sea = new Int32Array(n);
    let count = 0;
    const each = Math.exp(-set.damping * STEP);
    this.sink = Math.exp(-set.level * STEP);
    for (let b = 1; b < high - 1; b++)
      for (let a = 1, i = b * w + 1; a < w - 1; a++, i++) {
        if (!open[i]) continue;
        sea[count++] = i;
        const out = Math.max(PAD - a, a - (w - 1 - PAD), PAD - b, b - (high - 1 - PAD), 0) / PAD;
        const shore = !open[i - 1] || !open[i + 1] || !open[i - w] || !open[i + w];
        this.keep[i] = each * (1 - 0.55 * out * out) * (shore ? 1 - set.shore : 1);
      }
    this.sea = sea.slice(0, count);
  }

  /** Calls back for each node of the window: its number, its column and its row. */
  each(put) {
    for (let b = 0; b < this.deep; b++) for (let a = 0, i = (b + PAD) * this.w + PAD; a < this.across; a++, i++) put(i, a, b);
  }

  /** The node at a cell of the window. */
  at(x, y) {
    return (Math.floor(y / this.set.node) + PAD) * this.w + Math.floor(x / this.set.node) + PAD;
  }

  /** How far the water lifts a fruit at a cell of the window: -1, 0 or 1 cell. was: how far it did. */
  lift(x, y, was) {
    const { float, stay } = this.set;
    const z = this.h[this.at(x, y)];
    const now = Math.sign(z);
    return Math.abs(z) >= (was === now ? stay * float : float) ? now : 0;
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

// What a wave covers: bare tiles and the lines between them, so that a ring is one curve that no
// line cuts. A low place only changes the tiles. The light of the season stays above the water.
const RISE = 1;
const FALL = 2;
const KIND = new Uint8Array(32);
KIND[0] = RISE;
for (const code of [SLAB, SPECK, LIT, ACCENT + PALE]) KIND[code] = RISE | FALL;

/**
 * The step of a cell with this height, from -1 (low) to 2 (high). It has few steps, and it needs
 * less height to keep a step than to get it, so a cell does not go on and off.
 */
export function level(set, height, was) {
  const [low, wave, crest] = set.steps;
  const need = (step, limit) => (was >= step ? set.stay * limit : limit);
  if (height < 0) return -height >= (was < 0 ? set.stay * low : low) ? -1 : 0;
  return height >= need(2, crest) ? 2 : height >= need(1, wave) ? 1 : 0;
}

/**
 * Writes the code of each cell that shows a wave, and of each cell that showed one before.
 * base: the codes of the floor without water.
 * It runs in each frame for each cell, so it uses flat arrays and makes no object for a cell.
 * It gives the box of these cells, [x0, y0, x1, y1], or null when there is none.
 */
export function paint(view, water, base, codes) {
  const { cols, rows } = view;
  const { h, w, wet, free, floor, across, deep, set, state, last, until, steps } = water;
  const { node, hold } = set;
  const [low, wave] = set.steps;
  const least = set.stay * Math.min(low, wave);
  let [x0, y0, x1, y1] = [cols, rows, 0, 0];
  for (let b = 0; b < deep; b++)
    for (let a = 0, i = (b + PAD) * w + PAD; a < across; a++, i++) {
      if (!free[i]) continue;
      const z = h[i];
      // Many nodes have no wave near them: look at the heights around the node first.
      const show = Math.max(Math.abs(z), Math.abs(h[i + 1]), Math.abs(h[i - 1]), Math.abs(h[i + w]), Math.abs(h[i - w])) >= least;
      if (!show && !wet[i]) continue;
      let left = 0; // the cells of this node that show a wave after this frame
      const yEnd = Math.min(rows, (b + 1) * node);
      const xEnd = Math.min(cols, (a + 1) * node);
      if (a * node < x0) x0 = a * node;
      if (b * node < y0) y0 = b * node;
      if (xEnd > x1) x1 = xEnd;
      if (yEnd > y1) y1 = yEnd;
      for (let y = b * node; y < yEnd; y++) {
        // Between the middles of the nodes the height is a mix of the four nodes around the cell.
        const fy = (y + 0.5) / node - b - 0.5;
        const n = i + (fy < 0 ? -w : w);
        const ty = Math.abs(fy);
        for (let x = a * node; x < xEnd; x++) {
          const c = y * cols + x;
          if (!floor[c]) continue;
          const was = state[c];
          const fx = (x + 0.5) / node - a - 0.5;
          const e = fx < 0 ? -1 : 1;
          const tx = Math.abs(fx);
          // A wall has the height of the water beside it.
          const beside = free[i + e] ? h[i + e] : z;
          const over = free[n] ? h[n] : z;
          const corner = free[n + e] ? h[n + e] : z;
          let now = level(set, (1 - ty) * ((1 - tx) * z + tx * beside) + ty * ((1 - tx) * over + tx * corner), was);
          if (now !== was) {
            // A cell can go on in the same direction at once, but it waits before it goes back:
            // nothing is there for one frame only.
            const way = now > was ? 1 : -1;
            if (water.moving && way !== last[c] && steps < until[c]) now = was;
            else {
              state[c] = now;
              last[c] = way;
              until[c] = steps + hold;
            }
          }
          if (now) left = 1;
          const code = base[c];
          codes[c] = now > 0 && KIND[code] & RISE ? (now === 2 ? CREST : WAVE) : now < 0 && KIND[code] & FALL ? TROUGH : code;
        }
      }
      wet[i] = left;
    }
  return x1 ? [x0, y0, x1, y1] : null;
}

/** The water of a live floor: it joins the field, the clock of the page and the fruits. */
export class Surface {
  /** view: the window of the floor, with its tiles. mark(k): the fruit of tile k moved. */
  constructor(view, mark) {
    this.view = view;
    this.mark = mark;
    this.water = new Water(view);
    this.played = 0; // the time up to which the water moved
    this.turned = new Map(); // the step up to which the fruit of a tile stays where it is
  }

  get moving() {
    return this.water.moving;
  }

  /** A fruit falls on tile k. All fruits go to the same field, so the waves affect each other. */
  splash(k, look, now, part = 1) {
    const { water, view, turned } = this;
    if (!water.moving) this.played = now - 1000 * STEP;
    const [x, y] = view.tiles[k].heart;
    water.drop(x - view.left, y, part * WATER.strength);
    turned.set(k, water.steps + BOB_STEPS); // a new fruit does not move at once
    water.cover(look.order);
    this.flow(look, now);
  }

  /** Plays the time that passed. It says if the water moved. */
  flow(look, now) {
    const { water } = this;
    const from = water.steps;
    if (now - this.played > LATE_MS) this.played = now - LATE_MS;
    for (; water.moving && now - this.played >= 1000 * STEP - 1; this.played += 1000 * STEP) water.step();
    if (water.steps > from) this.float(look);
    return water.steps > from;
  }

  /** The fruits go up and down with the water, and each one stays up or down for some steps. */
  float({ food, up }) {
    const { water, view, turned } = this;
    for (let k = 0; k < food.length; k++) {
      if (!food[k]) up[k] = 0;
      if (!food[k] || (water.moving && turned.get(k) > water.steps)) continue;
      const [x, y] = view.tiles[k].heart;
      const to = water.lift(x - view.left, y, up[k]);
      if (to === up[k]) continue;
      turned.set(k, water.steps + BOB_STEPS);
      up[k] = to;
      this.mark(k);
    }
  }

  /** The snake moved. */
  cover(order) {
    this.water.cover(order);
  }

  /** No wave stays in the picture. */
  rest(look) {
    this.water.rest();
    this.float(look);
  }

  paint(base, codes) {
    return paint(this.view, this.water, base, codes);
  }
}
