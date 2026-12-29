// Daybreak and nightfall: the change between the light and the dark mode. No DOM here.
//
// The window has the Spectre tiles of the first screen (src/lib/floor.js) from edge to edge, also below
// the words and below the first screen. Each tile changes as one piece at its own time. To light, the
// front starts at the sun and a glow runs ahead of it. To dark, the light goes back to the button, and
// the last tiles go out like embers. Then some sparks come on, one after the other.
//
// The page loads this file with the first touch of the button (src/scripts/daybreak.js).
import { CENTER, IDENT, apply, base, mul, rot, trans, up } from "./spectre.js";
import { outline } from "./template.js";
import { rand } from "./fx.js";

/**
 * Everything that gives the change its character. Times are in ms, lengths in cells.
 * The light goes through the joints first (joint), then the stones follow: each one takes solid tones
 * between the two modes, before (lead) and after (tail) the moment when it changes. In the middle a tone
 * has some of the accent of the season (tint), so it is never gray. At nightfall the stones around the
 * button keep the light of the season for longer (ember, warm).
 */
export const DAY = {
  light: { wait: 90, travel: 760, soft: 1.6, joint: 300, lead: 200, tail: 280, tint: 0.34, ember: 0, warm: 0 },
  dark: { wait: 0, travel: 740, soft: 1.6, joint: 240, lead: 200, tail: 260, tint: 0.34, ember: 380, warm: 0.5 },
  // The entrance: the light comes out from below the name, over a floor that is dim.
  first: { wait: 0, travel: 660, soft: 1.5, joint: 240, lead: 180, tail: 280, tint: 0.3, ember: 260, warm: 0.4 },
  lobe: 30, // how far the front leaves a circle, in lobes of this size and in single tiles
  lobes: 46,
  single: 12,
  cool: 130, // the joints of a stone go out in this time after it changed
  near: 0.34, // the part of the window around the button that has embers
  words: 0.3, // a tile below words takes only this part of its tones, so the words stay easy to read
};
export const STEPS = 10; // a tone changes in tenths
const SPARK_MS = 520;

// Where the patch of the floor is in a larger patch: patch(4) of spectre.js, whose middle is MID, is the
// child PATH of a patch of level 6. So the same tiles go on far below the end of the floor.
const MID = [74.0473223035439, -63.19991269763068];
const PATH = [4, 1];
const inverse = ([a, b, c, d, e, f]) => [e, -b, b * f - c * e, -d, a, d * c - a * f].map((v) => v / (a * e - b * d));

let top = null; // { node, at }: the patch of level 6 and its place
function grow() {
  let sys = base();
  for (let i = 0; i < 6; i++) sys = up(sys);
  let node = sys.Delta;
  let at = IDENT;
  for (const n of PATH) {
    at = mul(at, node.kids[n].T);
    node = node.kids[n].node;
  }
  return { node: sys.Delta, at: mul(trans(-MID[0], -MID[1]), inverse(at)) };
}
const sizes = new Map();
/** How far a tile of this patch can be from the zero point of the patch. */
function size(node) {
  if (!node.kids) return 0;
  if (!sizes.has(node)) sizes.set(node, Math.max(...node.kids.map(({ node: kid, T }) => Math.hypot(T[2], T[5]) + size(kid))));
  return sizes.get(node);
}

/** The tiles of the floor in the box [x0, y0, x1, y1] and around it, in cells: outline and middle. */
export function cover({ unit, part: [px, py] }, [x0, y0, x1, y1]) {
  top ??= grow();
  const shape = outline();
  const put = ([x, y]) => [(y - py) * unit, (px - x) * unit];
  const out = [];
  const walk = (node, M) => {
    const [x, y] = put([M[2], M[5]]);
    const far = (size(node) + 5) * unit;
    if (x + far < x0 || x - far > x1 || y + far < y0 || y - far > y1) return;
    if (node.kids) for (const { node: kid, T } of node.kids) walk(kid, mul(M, T));
    else out.push({ poly: shape.map((p) => put(apply(M, p))), mid: put(apply(M, CENTER)) });
  };
  walk(top.node, top.at);
  return out;
}

const ease = (x) => x * x * (3 - 2 * x);
/** A soft random field from 0 to 1, with lobes of the size 1. */
function lobes(x, y) {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [ease(x - i), ease(y - j)];
  const at = (a, b) => rand(5, i + a, j + b);
  return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
}

/**
 * When each tile changes, and how long it glows after that. from: the button. to: "light", "dark" or "first".
 * box: the window. A tile outside of it changes with the last one inside.
 */
export function plan(tiles, from, to, [x0, y0, x1, y1]) {
  const { wait, travel, soft, tail, ember } = DAY[to];
  const way = tiles.map(({ mid: [x, y] }, k) => {
    const [a, b] = [Math.max(x0, Math.min(x1, x)), Math.max(y0, Math.min(y1, y))];
    const d = Math.hypot(a - from[0], b - from[1]);
    // Near the button there is no room for a lobe.
    const much = Math.min(1, d / (2 * DAY.lobe));
    return Math.max(0, d + much * (DAY.lobe * (2 * lobes(a / DAY.lobes, b / DAY.lobes) - 1) + DAY.single * (2 * rand(9, k) - 1)));
  });
  const far = Math.max(...way);
  const at = Float64Array.from(way, (d) => {
    const x = to === "dark" ? 1 - d / far : d / far;
    return wait + travel * (1 - (1 - x) ** (1 / soft));
  });
  const near = Float64Array.from(way, (d) => Math.max(0, 1 - d / (DAY.near * far))); // 1 at the button
  const glow = near.map((n) => tail + ember * n);
  return { to, at, near, glow, end: at.reduce((m, t, k) => Math.max(m, t + glow[k]), 0) };
}

const NONE = { mix: 0, tint: 0, ray: 0, joint: 0 };
/** The front. Its clock can turn around at each moment, so a second press goes back from where it is. */
export class Front {
  constructor(plan) {
    this.plan = plan;
    this.time = 0;
    this.back = false;
    this.open = new Uint8Array(plan.at.length); // 1 for a tile that has the new mode
  }
  /** Moves the clock. It gives the tiles that changed. */
  move(ms) {
    const { at, end } = this.plan;
    this.time = Math.max(0, Math.min(end, this.time + (this.back ? -ms : ms)));
    const changed = [];
    for (let k = 0; k < at.length; k++) {
      const now = this.time >= at[k] && this.time > 0 ? 1 : 0;
      if (now === this.open[k]) continue;
      this.open[k] = now;
      changed.push(k);
    }
    return changed;
  }
  get done() {
    return this.time === (this.back ? 0 : this.plan.end);
  }
  /**
   * The tone of tile k now, each part from 0 to 1. mix: the other mode. tint: the accent. ray: the light of the
   * season. joint: that light in the joints. words: words are on this tile.
   */
  tone(k, words) {
    const { to, at, near, glow } = this.plan;
    const { joint, lead, tail, tint, warm } = DAY[to];
    const u = this.time - at[k];
    if (u <= -joint || u >= glow[k]) return NONE;
    const much = words ? DAY.words : 1;
    const step = (part) => (much * Math.round(STEPS * Math.max(0, part))) / STEPS;
    if (u < 0) return { mix: step(0.5 * (1 + u / lead)), tint: step(tint * (1 + u / lead)), ray: 0, joint: step(Math.max(0, 1 + u / joint) ** 2) };
    const left = warm * near[k] ** 0.7 * (1 - u / glow[k]);
    return { mix: step(0.5 * (1 - u / tail)), tint: step(tint * (1 - u / tail)), ray: step(left), joint: step(Math.max(1 - u / DAY.cool, left)) };
  }
}

/** One color on another: the part a of [r, g, b] on the color below. */
export const over = (below, color, a) => below.map((v, i) => v + (color[i] - v) * a);
/**
 * The color of a cell of the floor in a tone. mine: its color in the mode of its tile. other: its color in
 * the other mode. dyes: { accent, ray }.
 */
export const blend = (mine, other, { accent, ray }, tone) => over(over(over(mine, other, tone.mix), accent, tone.tint), ray, tone.ray);
/** The same for a cell of the page, which we cannot read, as a color with a strength: [r, g, b, a]. ground: the ground of the other mode. */
export function veil(ground, { accent, ray }, tone) {
  const a = 1 - (1 - tone.mix) * (1 - tone.tint) * (1 - tone.ray);
  const color = over(over(ground.map((v) => v * tone.mix), accent, tone.tint), ray, tone.ray);
  return a ? [...color.map((v) => v / a), a] : [0, 0, 0, 0];
}

/**
 * The open tiles as an SVG path of whole cells: runs of cells, joined with the same run in the rows below.
 * c: the size of a cell. (x, y): the place of the first cell.
 */
export function path(ids, cols, open, c, x, y) {
  let out = "";
  const rows = ids.length / cols;
  let runs = []; // the runs that go on, as [from, to, first row], from left to right
  for (let row = 0, i = 0; row <= rows; row++) {
    const next = [];
    let n = 0;
    const end = ([from, to, first]) => (out += `M${x + from * c} ${y + first * c}h${(to - from) * c}v${(row - first) * c}h${(from - to) * c}z`);
    for (let col = 0, from = -1; row < rows && col <= cols; col++) {
      const on = col < cols && open[ids[i++]] === 1;
      if (on === from >= 0) continue;
      if (on) from = col;
      else {
        while (n < runs.length && runs[n][0] < from) end(runs[n++]);
        const same = runs[n]?.[0] === from && runs[n][1] === col;
        next.push(same ? runs[n++] : [from, col, row]);
        from = -1;
      }
    }
    i = (row + 1) * cols;
    while (n < runs.length) end(runs[n++]);
    runs = next;
  }
  return out || "M0 0z";
}

/** The sparks of the night: n places on free tiles, each with its time. free(k): no words are there. */
export function sparks({ at, end }, tiles, free, [x0, y0, x1, y1], n) {
  const some = tiles.map((_, k) => k).filter((k) => {
    const [x, y] = tiles[k].mid;
    return x > x0 + 4 && x < x1 - 4 && y > y0 + 4 && y < y1 - 4 && free(k);
  });
  return some
    .sort((a, b) => rand(3, a) - rand(3, b))
    .slice(0, n)
    .map((k) => ({ x: Math.round(tiles[k].mid[0]), y: Math.round(tiles[k].mid[1]), at: at[k] + 120 + rand(4, k) * Math.max(0, end - SPARK_MS - 120 - at[k]) }))
    .sort((a, b) => a.at - b.at);
}
/** The cells of a spark at this time, as [dx, dy]: a point, a small star, a point. */
export function twinkle(spark, time) {
  const u = (time - spark.at) / SPARK_MS;
  if (u < 0 || u >= 1) return [];
  const r = u < 0.12 || u >= 0.8 ? 0 : u < 0.24 || u >= 0.62 ? 1 : u < 0.34 || u >= 0.48 ? 2 : 3;
  const out = [[0, 0]];
  for (let d = 1; d <= r; d++) out.push([d, 0], [-d, 0], [0, d], [0, -d]);
  return out;
}
