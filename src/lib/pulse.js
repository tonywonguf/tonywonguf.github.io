// The pulse of the first screen: a fruit lands, and the tiles rise one after the other. No DOM.
//
// Each tile gets the time of the pulse from the way along its neighbors. The clearing of the words
// has tiles too, so the pulse goes on below the words. The height of a tile is the sum of all pulses
// that are on it: two crests make a high tile, a crest and a low place cancel. A tile has only whole
// steps, and it moves as one piece.
//
// The page loads this file with the first touch of the floor (src/scripts/floor.js).
import * as F from "./floor.js";

/** Everything that gives the pulse its character. Lengths are in cells, times in seconds. */
export const PULSE = {
  speed: 165, // cells in a second
  jitter: 0.045, // the largest delay of a tile
  strength: 1.1, // the height that a pulse gives to a tile
  near: 0.55, // what the tiles around the fruit get on top
  close: 26, // the way in which that falls to a third
  reach: 560, // the way after which nothing is left
  shore: 48, // the pulse gets lower in this many cells before the lower end of the floor
  bar: 22, // and in this many cells before the top bar
  steps: [0.3, 0.36, 1.28], // the height where a low, a raised and a high tile start
  stay: 0.7, // the part of this height that a tile needs to keep its step
  hold: 0.075, // the time in which a tile does not change again
};
/** The height of a tile over the time, from the moment when the pulse comes. */
const SHAPE = [[0, 0], [0.09, 1], [0.2, 1], [0.32, 0], [0.42, -0.62], [0.52, -0.62], [0.64, 0], [0.74, 0.5], [0.84, 0.5], [0.98, 0]];
export const LASTS = SHAPE.at(-1)[0];
export function shape(t) {
  if (t <= 0 || t >= LASTS) return 0;
  const i = SHAPE.findIndex(([at]) => at > t);
  const [[a, x], [b, y]] = [SHAPE[i - 1], SHAPE[i]];
  return x + ((y - x) * (t - a)) / (b - a);
}

/** The shortest way from tile k to each tile, from middle to middle. */
export function ways(tiles, k) {
  const far = new Float64Array(tiles.length).fill(Infinity);
  far[k] = 0;
  for (let now = [k]; now.length; ) {
    const next = [];
    for (const i of now) {
      const [x, y] = tiles[i].mid;
      for (const j of tiles[i].adj) {
        const d = far[i] + Math.hypot(tiles[j].mid[0] - x, tiles[j].mid[1] - y);
        if (d < far[j]) {
          far[j] = d;
          next.push(j);
        }
      }
    }
    now = next;
  }
  return far;
}

/** 1 for each tile of the clearing. They lie below the words, and nothing shows them before the first pulse (F.FOUND). */
export const below = ({ tiles, down, rows }) => Uint8Array.from(tiles, ({ poly }, k) => (!down[k] && poly.every(([, y]) => y > 1 && y < rows) ? 1 : 0));

/** The step of a tile with this height, from -1 (low) to 2 (high). It needs less height to keep a step than to get it. */
export function level(z, was) {
  const { steps: [low, up, high], stay } = PULSE;
  const need = (limit, kept) => (kept ? stay * limit : limit);
  if (z < 0) return -z >= need(low, was < 0) ? -1 : 0;
  return z >= need(high, was > 1) ? 2 : z >= need(up, was > 0) ? 1 : 0;
}

/** A number from 0 to 1 that is always the same for a tile. */
const chance = (k) => (Math.imul(k + 1, 0x9e3779b1) >>> 0) / 2 ** 32;
const ease = (x) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};
const BARE = new Set([F.SLAB, F.SPECK, F.LIT, F.ACCENT + F.PALE]);

/** The pulses of a live floor. */
export class Pulses {
  /** view = { ids, cols, rows, down, under, tiles }: the window of the floor. */
  constructor(view) {
    const { ids, cols, rows, down, under, tiles } = view;
    this.view = view;
    this.runs = []; // for each fruit: when it fell, and the time and the height for each tile
    this.step = new Int8Array(tiles.length); // -1 low, 0, 1 raised, 2 high
    this.since = new Float64Array(tiles.length).fill(-Infinity); // the last change of a tile
    this.moved = []; // the tiles that changed in the last flow()
    this.raised = 0; // how many tiles are out of their place
    this.shown = [...new Set(ids)].filter((k) => k >= 0 && (down[k] || under[k])); // the tiles that the window shows
    // No hard end: the pulse is lower near the top bar and near the lower end of the floor.
    this.much = Float64Array.from(tiles, ({ poly }) => {
      const ys = poly.map((p) => p[1]);
      const [top, end] = [Math.min(...ys), Math.max(...ys)];
      return ease((rows - end) / PULSE.shore) * ease((top - F.EAVES + 10) / PULSE.bar);
    });
    // The cells of a face, without the lines between the tiles.
    this.face = Uint8Array.from(ids, (k, i) => (k >= 0 && ((i + 1) % cols === 0 || ids[i + 1] === k) && (i + cols >= ids.length || ids[i + cols] === k) ? 1 : 0));
  }

  get moving() {
    return this.runs.length > 0 || this.raised > 0;
  }

  /** A fruit falls on tile k. part: a tap on the snake makes a lower pulse. */
  splash(k, look, now, part = 1) {
    const { speed, jitter, strength, near, close, reach } = PULSE;
    const far = ways(this.view.tiles, k);
    const at = far.map((d, i) => now + 1000 * (d / speed + (i === k ? 0 : jitter * chance(i))));
    const much = far.map((d, i) => part * this.much[i] * ease((1.25 * (reach - d)) / reach) * (strength * (0.8 + 0.2 * chance(i + 99)) + near * Math.exp(-d / close)));
    this.runs.push({ at, much, end: now + 1000 * (reach / speed + jitter + LASTS) });
    this.flow(look, now);
  }

  /** Moves the tiles to their steps for this time. It says if one changed: see this.moved. */
  flow(look, now) {
    const { step, since, moved, view } = this;
    moved.length = 0;
    if (!this.moving) return false;
    this.runs = this.runs.filter((r) => now < r.end);
    // The snake holds its tiles down, and the one that its head comes to.
    const head = look.order.indexOf(0);
    const next = head < 0 ? [] : view.tiles[head].adj;
    const set = (k, to) => {
      this.raised += (to !== 0) - (step[k] !== 0);
      step[k] = to;
      since[k] = now;
      moved.push(k);
    };
    for (const k of this.shown) {
      const was = step[k];
      if (look.order[k] >= 0 || look.tail?.tile === k) {
        if (was) set(k, 0);
        since[k] = now; // a tile that the snake leaves waits before it rises
        continue;
      }
      let z = 0;
      for (const r of this.runs) {
        const t = now - r.at[k];
        if (t > 0 && t < 1000 * LASTS) z += r.much[k] * shape(t / 1000);
      }
      if (z === 0 && !was) continue;
      if ((look.route[k] || look.food[k]) && next.includes(k)) z = 0;
      const to = level(z, was);
      // One step after the other, and a tile never goes back at once.
      if (to !== was && now - since[k] >= 1000 * PULSE.hold) set(k, was + Math.sign(to - was));
    }
    return moved.length > 0;
  }

  /** All tiles go back to their place. */
  rest() {
    this.moved = this.shown.filter((k) => this.step[k]);
    this.step.fill(0);
    this.raised = 0;
    this.runs = [];
  }

  /**
   * The code of cell c. base: the codes of the floor without a pulse. A raised tile stands one or two
   * cells higher, so it covers the line behind it, and its front side shows below it. A tile below
   * the words only gets lighter, so that each line around it stays.
   */
  code(c, base) {
    const { view, step, face } = this;
    const { ids, cols, down } = view;
    for (let up = 2; up >= 0; up--) {
      const i = c + up * cols;
      if (!face[i]) continue; // also past the end
      const k = ids[i];
      const to = step[k];
      if ((down[k] ? Math.max(0, to) : 0) !== up) continue;
      if (!to) return base[i];
      if (!down[k]) return to > 1 ? F.UNDER_HIGH : to > 0 ? F.UNDER_UP : 0;
      return BARE.has(base[i]) ? (to > 1 ? F.HIGH : to > 0 ? F.UP : F.LOW) : base[i];
    }
    // No face is here: a line, or the front side of a tile that stands higher.
    if (!face[c]) return base[c];
    return step[ids[c]] > 1 ? F.RAY : F.SIDE;
  }
}
