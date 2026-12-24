// The burrow of the guest book. The plan follows only from the ids of the marks: each level
// has a fixed number of rooms, and a hash gives each level its own shape. So each visitor
// with the same number of columns sees the same house, and a room never moves in it.
// Everything here gives numbers: a pixel is a tone index, and the page gives the tones colors.
import { rand } from "./fx.js";
import { threshold } from "./dither.js";
import { COLS, ROWS } from "./mark.js";

export const CELL = 3; // world pixels for one cell of a painting
export const LEVEL_H = 48;
export const TOP = 34; // sky, grass and the first earth above the newest level
export const GROUND = 26;
export const ROOM_W = 48;
export const ROOM_H = 34;
const SEED = 58;

export const TONES = [
  "none", "earth", "earthl", "earthd", "rock", "hollow", "lit", "edge", "tunnel",
  "ink1", "ink2", "ink3",
  "grass", "grassd", "stone", "stonel", "bone", "root", "lamp", "water", "waterl",
  "fur", "furd", "furl", "ol", "tooth", "bloom",
];
export const T = Object.fromEntries(TONES.map((n, i) => [n, i]));

const h = (a, b) => rand(SEED, a, b);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* The plan */

/** The gap (0 = between slot 0 and slot 1) where the shaft of a level goes up. */
export function gapOf(level, cols) {
  const n = cols - 1;
  const g = Math.floor(h(level, 1) * n);
  // Two shafts in one line look like a pipe, so the level below decides which gap is taken.
  return g === Math.floor(h(level - 1, 1) * n) ? (g + 1) % n : g;
}

/** The slots of a level in the order of digging: from the shaft to the outer sides. */
export function orderOf(level, cols) {
  let a = gapOf(level, cols);
  let b = a + 1;
  const out = [];
  while (out.length < cols) out.push(a < 0 || (b < cols && h(level, 2 + out.length) < 0.5) ? b++ : a--);
  return out;
}

/** The place of a mark: ids start at 1. */
export function spot(id, cols) {
  const level = Math.floor((id - 1) / cols);
  return { level, slot: orderOf(level, cols)[(id - 1) % cols] };
}

/** The ids of a level, by slot. */
export function idsOf(level, cols) {
  const ids = Array(cols);
  orderOf(level, cols).forEach((s, i) => (ids[s] = level * cols + i + 1));
  return ids;
}

const bump = (level, slot) => Math.round((h(level * 37 + slot, 3) - 0.5) * 7);

/** The middle of a room in its level band. */
export const roomAt = (level, slot, pitch) => ({ x: Math.round((slot + 0.5) * pitch), y: 23 + bump(level, slot) });

/** The y of the floor in the band of a level, at the house position x. */
export function floorAt(level, x, cols, pitch) {
  const s = clamp(x / pitch - 0.5, 0, cols - 1);
  const i = Math.floor(s);
  const a = bump(level, i);
  const b = bump(level, Math.min(cols - 1, i + 1));
  const f = clamp((s - i - 0.36) / 0.28, 0, 1);
  return Math.round(23 + 14 + a + (b - a) * f);
}

export const shaftX = (level, cols, pitch) => (gapOf(level, cols) + 1) * pitch;

/** Where the marmot stands to show a room: in the passage on the side of the shaft, so it hides no painting. */
export const doorX = (level, slot, cols, pitch) =>
  roomAt(level, slot, pitch).x + (slot <= gapOf(level, cols) ? 1 : -1) * Math.round(pitch / 2);

/** The way of the marmot: points { level, x } or { level: null } for the grass. */
export function route(from, to, top, cols, pitch) {
  const out = [{ ...from }];
  const at = { ...from };
  const go = (level, x) => {
    Object.assign(at, { level, x });
    out.push({ level, x });
  };
  if (at.level === to.level) {
    go(to.level, to.x);
    return out;
  }
  const rank = (l) => (l === null ? top + 1 : l);
  while (rank(at.level) !== rank(to.level)) {
    const down = rank(at.level) > rank(to.level);
    const upper = down ? rank(at.level) : rank(at.level) + 1;
    const x = shaftX(upper - 1, cols, pitch);
    go(at.level, x);
    const next = down ? upper - 1 : upper;
    go(next > top ? null : next, x);
  }
  go(to.level, to.x);
  return out;
}

/* Small pictures */

const KEYS = { o: "ol", f: "fur", d: "furd", l: "furl", e: "ol", n: "ol", w: "tooth", b: "bone", s: "stone", S: "stonel", r: "root", a: "bloom", g: "grass", y: "lamp", E: "earthd" };
const pic = (...rows) => ({ w: Math.max(...rows.map((r) => r.length)), h: rows.length, rows: rows.map((r) => [...r].map((c) => (c === "." || c === " " ? 0 : T[KEYS[c]]))) });

const SIT = [
  "....oo.........oo....",
  "...oddoooooooooddo...",
  "...odfffffffffffdo...",
  "...offfffffffffffo...",
  "..offfffffffffffffo..",
  "..offfwefffffwefffo..",
  "..offfeefffffeefffo..",
  "..offflllnnnlllfffo..",
  "..offllllnnnllllffo..",
  "..offlllllolllllffo..",
  "...offlllwwwlllffo...",
  "...ooffllwowllffoo...",
  "..offffflllllfffffo..",
  ".offfofflllllffofffo.",
  ".offfoflllllllfofffo.",
  ".offddollllllloddffo.",
  ".offfflllllllllffffo.",
  ".offfflllllllllffffo.",
  ".odffflllllllllfffdo.",
  "..oddddoooooooddddo..",
];
const swap = (rows, at, ...lines) => rows.map((r, i) => lines[i - at] ?? r);
const RUN = [
  "..................oo......",
  "......oooooooo...oddoo....",
  "....ooffffffffoooffffffo..",
  "...offffffffffffffffwefffo",
  ".oooffffffffffffffffeefffn",
  "oddoffffffffffffffffffllln",
  "oddddffffffffffffffflllllo",
  ".oddfffffllllllfffffllwwo.",
  "..ooffffllllllllffffoooo..",
  "...offfflllllllllfffo.....",
];
export const MARMOT = {
  sit: pic(...SIT),
  blink: pic(...swap(SIT, 5, "..offfffffffffffffo..", "..offfoofffffoofffo..")),
  left: pic(...swap(SIT, 5, "..offwefffffweffffo..", "..offeefffffeeffffo..")),
  right: pic(...swap(SIT, 5, "..offffwefffffweffo..", "..offffeefffffeeffo..")),
  // Arms up: the new room is good.
  cheer: pic(
    ...swap(SIT, 13, ".offfffflllllfffffFo.".replace("F", "f"), "..offflllllllllfffo..", "..offflllllllllfffo..").map((r, i) =>
      i === 3 ? `oo.${r.slice(3, 18)}.oo` : i === 4 ? `ddo${r.slice(3, 18)}odd` : i > 4 && i < 12 ? `ofo${r.slice(3, 18)}ofo` : i === 12 ? `off${r.slice(3, 18)}ffo` : r,
    ),
  ),
  run: [pic(...RUN, "..oddo..........oddo......", "..oo.............oo......."), pic(...RUN, "....oddo......oddo........", ".....oo........oo.........")],
};
export const SHOVEL = {
  down: pic("fff", ".f.", ".f.", ".f.", ".f.", ".f.", ".f.", ".f.", ".f.", ".f.", "SSS", "SSS", "SSS", ".S."),
  up: pic(".........rr", "ff......SSr", ".ff....SSS.", "...ff.SSS..", ".....ffS...", "......f...."),
};
const BONES = {
  fish: pic("..............bbb...", "b....b.b.b.b.bbbbb..", "bb...b.b.b.b.bb.bbb.", ".bbbbbbbbbbbbbbbbbbb", "bb...b.b.b.b.bbbbb..", "b....b.b.b.b..bbb..."),
  shell: pic("...bbbbb...", "..b.....b..", ".b..bbb..b.", "b..b...b..b", "b..b.b.b..b", "b..b.bb...b", ".b..b....b.", "..b..bbbb..", "...b.......", "....bbb...."),
  koi: pic(
    "....................bbbb..........",
    "b.................b..b..b.........",
    "bb.......b..b..b..b..b..bbbbbbb...",
    ".bb...b..b..b..b..b..b.bbb....bbb.",
    "..bbb.b..b..b..b..b..b.bb..bb...bb",
    "...bbbbbbbbbbbbbbbbbbbbbb..bb....b",
    "..bbb.b..b..b..b..b..b.bb......bbb",
    ".bb...b..b..b..b..b..b..bbb..bbb..",
    "bb.......b..b..b..b..b...bbbbb....",
    "b...............b..b..b...........",
  ),
  bone: pic("bb.......bb", "bbbbbbbbbbb", ".bbbbbbbbb.", "bbbbbbbbbbb", "bb.......bb"),
  key: pic(".bbb.......", "b...bbbbbbb", "b...b...b.b", ".bbb....b.b"),
  cup: pic("bbbbbb..", "bbbbbbb.", "bbbbbb.b", "bbbbbbb.", ".bbbb..."),
  rock: pic("...ssss....", ".ssSSssss..", "sSSssssssss", "sSsssssssss", ".sssssssss."),
};
// Below the first rooms: a marmot that sleeps, and large stones.
const SLEEPER = pic(
  "......oooooooo..........",
  "....ooffffffffoo..oo....",
  "...offffffffffffooddoo..",
  "..offfffffffffffffffffo.",
  ".offfffffffffffffoooffo.",
  ".offffffffffffdfffffflno",
  "odffffffffffffdfffllllno",
  "oddffffffffffffdlllllloo",
  "odddfffffffffffoooooool.",
  ".oodddddddddddddddollo..",
  "...ooooooooooooooooooo..",
);
const STRAW = pic("..r...r...r..r....r...r...", "r.rr.r.rr.r.rr.rr.r.rr.r.r", "rrrrrrrrrrrrrrrrrrrrrrrrrr");
const BOULDERS = [
  pic("....SSSSSS......", "..SSssssssSs....", ".SSsssssssssss..", "SSssssssssssssE.", "SssssssssEssssEE", "ssssssssEEsssEEE", ".EsssssEEEEEEEE.", "...EEEEEEEEE...."),
  pic("...SSSS...", ".SSsssss..", "SSssssssE.", "SssssssEEE", ".EssEEEEE."),
];
const PEBBLES = [pic(".ss.", "sSss", "ssss"), pic("sS", "ss"), pic(".sSs.", "sSsss", ".sss."), pic("s"), pic("ss")];
// Things on the floor of a room, near the left wall.
const THINGS = [pic(".aaa.", "aaaaa", "..w..", "..w.."), pic("bbb.", "bbbb", "bbb."), pic("aaa", "www", "aaa"), pic(".g.g", "..g.", ".rrr", ".rrr"), null];
const LAMP = pic(".ss.", "syys", "syys", "syys", "ssss");
const LAMP_OFF = pic(".ss.", "sEEs", "sEEs", "sEEs", "ssss");
const FLAG = pic("raaaa", "raaaaa", "raaaa", "raa..", "r....", "r....", "r....", "r....");

/** Draws a small picture into a tone buffer. */
export function stamp(buf, w, p, x, y, flip = false, tone = 0) {
  const H = buf.length / w;
  p.rows.forEach((row, j) => {
    const Y = y + j;
    if (Y < 0 || Y >= H) return;
    row.forEach((t, i) => {
      const X = x + (flip ? p.w - 1 - i : i);
      if (t && X >= 0 && X < w) buf[Y * w + X] = tone || t;
    });
  });
}

const FONT = {
  0: "### #.# #.# #.# ###", 1: ".# ## .# .# .#", 2: "### ..# ### #.. ###", 3: "### ..# .## ..# ###", 4: "#.# #.# ### ..# ..#",
  5: "### #.. ### ..# ###", 6: "### #.. ### #.# ###", 7: "### ..# ..# .#. .#.", 8: "### #.# ### #.# ###", 9: "### #.# ### ..# ###",
  ",": ".. .. .. .# .# #.", r: "... ### #.. #.. #..", o: "... ### #.# #.# ###", m: "..... ##### #.#.# #.#.# #.#.#",
  s: "... .## #.. .## ##.", g: "... ### #.# ### ..# ##.", e: "... ### #.# ### ##.", u: "... #.# #.# #.# ###", t: ".#. ### .#. .#. .##", b: "#.. ### #.# #.# ###", k: "#.. #.# ##. ##. #.#",
};
const glyphs = Object.fromEntries(Object.entries(FONT).map(([k, v]) => [k, v.split(" ")]));
export const textWidth = (s) => [...s].reduce((n, c) => n + (glyphs[c]?.[0].length ?? 0) + 1, -1);
export function pixelText(buf, w, s, x, y, tone) {
  for (const c of s) {
    const g = glyphs[c];
    if (!g) continue;
    g.forEach((row, j) => [...row].forEach((k, i) => k === "#" && (buf[(y + j) * w + x + i] = tone)));
    x += g[0].length + 1;
  }
}

/* The earth */

const smooth = (t) => t * t * (3 - 2 * t);
function noise(x, y, sx, sy, k) {
  const gx = Math.floor(x / sx);
  const gy = Math.floor(y / sy);
  const fx = smooth(x / sx - gx);
  const fy = smooth(y / sy - gy);
  const v = (i, j) => rand(SEED + k, gx + i, gy + j);
  return (v(0, 0) * (1 - fx) + v(1, 0) * fx) * (1 - fy) + (v(0, 1) * (1 - fx) + v(1, 1) * fx) * fy;
}

/** How dark the earth is, 0 to 1, at a depth in world pixels below the newest level. */
export const darkness = (depth) => 1 - Math.exp(-Math.max(0, depth) / 230);

/** The half width of a room at the height dy from its middle, or -1. A flat floor, a round roof. */
export function roomHalf(dy, hw, hh, floor = 14 / 17) {
  const f = dy / hh;
  if (f <= -0.99 || f > floor) return -1;
  const n = f < 0 ? 2.7 : 4.5;
  return Math.round(hw * Math.pow(1 - Math.pow(Math.abs(f), n), 1 / n));
}

/** The room of a mark as a shape: dx and dy from its middle. */
const inRoom = (dx, dy) => dy >= -17 && dy < 14 && Math.abs(dx) <= roomHalf(dy, 24, 17);
/** The ring around a room with open words. Its middle is the middle of the room. */
export const RING = (() => {
  const near = [-2, -1, 0, 1, 2];
  const at = (dx, dy) => !inRoom(dx, dy) && near.some((i) => near.some((j) => Math.abs(i * j) < 4 && inRoom(dx + i, dy + j)));
  return { w: 53, h: 35, rows: Array.from({ length: 35 }, (_, y) => Array.from({ length: 53 }, (_, x) => (at(x - 26, y - 19) ? T.ink1 : 0))) };
})();

/** The water under the first rooms: the y of its surface in the band of level -1, and its depth. */
export const waterAt = (x) => ({ y: 33 + Math.round(1.8 * Math.sin(x * 0.031) + 1.2 * Math.sin(x * 0.083 + 1)), deep: 4 + Math.round(3 * Math.max(0, Math.sin(x * 0.021 + 2))) });

const wobble = (abs) => Math.round(1.6 * Math.sin(abs * 0.17) + 0.8 * Math.sin(abs * 0.41));

/**
 * The earth of one level with its rooms, still empty: { buf, hole }, w x LEVEL_H tones.
 * o: { w, ox, cols, pitch, level, top, rooms: [{ slot, id, cells, light, mine }], plot, plain }
 * ox is the left side of the house. A room with cells = null is not loaded: it stays dark.
 * plot is the slot of the next room, or null. light is 0 to 1 and is for drawRooms(). plain gives
 * no texture (the still picture in the HTML).
 */
export function earthBand(o) {
  const { w, ox, cols, pitch, level, top, rooms, plain } = o;
  const H = LEVEL_H;
  const buf = new Uint8Array(w * H).fill(T.earth);
  const hole = new Uint8Array(w * H);
  const depth0 = (top - level) * H;
  const abs0 = -level * H;
  const carve = (x, y, k) => {
    if (x >= 0 && x < w && y >= 0 && y < H && hole[y * w + x] < k) hole[y * w + x] = k;
  };

  if (level >= 0) {
    const up = shaftX(level, cols, pitch);
    const down = level > 0 ? shaftX(level - 1, cols, pitch) : up;
    const xs = rooms.map((r) => roomAt(level, r.slot, pitch).x).concat(up, down);
    const floor = (x) => floorAt(level, x, cols, pitch);
    for (let x = Math.min(...xs) - 4; x <= Math.max(...xs) + 4; x++) {
      const f = floor(x);
      const roof = 12 + Math.round(noise(x, abs0, 9, 9, 3) * 2);
      for (let y = f - roof; y < f; y++) carve(ox + x, y, 1);
    }
    const shaft = (cx, y0, y1) => {
      for (let y = y0; y < y1; y++) for (let d = -5; d <= 5; d++) carve(ox + cx + wobble(abs0 + y) + d, y, 1);
    };
    shaft(up, 0, floor(up));
    if (level > 0) shaft(down, floor(down) - 8, H);
    for (const r of rooms) {
      const c = roomAt(level, r.slot, pitch);
      for (let dy = -17; dy < 14; dy++) {
        const half = roomHalf(dy, 24, 17);
        const j = Math.round((h(r.id * 7 + ((dy + 17) >> 2), 9) - 0.5) * 2);
        for (let dx = -half + j; dx <= half + j; dx++) carve(ox + c.x + dx, c.y + dy, 2);
      }
    }
  }

  // Under the first rooms nobody digs. A marmot sleeps there, over the water.
  const den = level === -1 ? { x: ox + Math.round((cols === 3 ? 0.62 : 4.1) * pitch), y: 15 } : null;
  if (den) for (let dy = -10; dy < 9; dy++) for (let dx = -20; dx <= 20; dx++) if (Math.abs(dx) <= roomHalf(dy, 20, 10, 0.86)) carve(den.x + dx, den.y + dy, 2);

  const taken = [];
  const free = (x, y, pw, ph) => {
    if (taken.some((t) => x < t.x + t.w && t.x < x + pw && y < t.y + t.h && t.y < y + ph)) return false;
    for (let j = -2; j < ph + 2; j++)
      for (let i = -2; i < pw + 2; i++) if (x + i >= 0 && x + i < w && y + j >= 0 && y + j < H && hole[(y + j) * w + x + i]) return false;
    return y >= 0 && y + ph <= H;
  };

  let n = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      // The noise is smooth, so one value for three pixels is enough.
      if (!plain && x % 3 === 0) n = noise(x - ox, abs0 + y, 26, 11, 1);
      if (hole[i]) {
        buf[i] = hole[i] === 1 ? T.tunnel : T.hollow;
        continue;
      }
      const near = (x > 0 && hole[i - 1]) || (x < w - 1 && hole[i + 1]) || (y > 0 && hole[i - w]) || (y < H - 1 && hole[i + w]);
      if (near) {
        buf[i] = T.edge;
        continue;
      }
      if (plain) continue;
      const X = x - ox;
      const Y = abs0 + y;
      const t = threshold(X & 1023, Y & 1023);
      const k = darkness(depth0 + y - 18);
      const seam = (Y + Math.round(5 * noise(X, 0, 40, 9, 4)) + 4096) % 24;
      if (t < k * 0.92 - (n - 0.5) * 0.5) buf[i] = T.earthd;
      else if (n > 0.6 && t < (n - 0.6) * 1.5) buf[i] = T.earthl;
      if (k > 0.55 && threshold((X + 4) & 1023, (Y + 2) & 1023) < (k - 0.55) * 1.5) buf[i] = T.rock;
      if (seam === 0 && noise(X, Y, 13, 9, 5) > 0.45) buf[i] = k > 0.4 ? T.earthd : T.earthl;
    }

  // Stones in the earth between the rooms, and old things in the places where nobody lives.
  if (!plain)
    for (let i = 0; i < Math.round(w / 15); i++) {
      const p = PEBBLES[Math.floor(h(level * 61 + i, 21) * PEBBLES.length)];
      const x = Math.floor(h(level * 61 + i, 22) * (w - 6));
      const y = Math.floor(h(level * 61 + i, 23) * (H - 6)) + 1;
      if (free(x, y, p.w, p.h)) stamp(buf, w, p, x, y);
    }
  if (!plain && level === top)
    for (let i = 0; i < Math.round(w / 34); i++) {
      let x = Math.floor(rand(SEED, i, 61) * w);
      for (let y = groundAt(x - ox, shaftX(level, cols, pitch)) + 2; y < TOP; y++) x = clamp(x + Math.floor(rand(SEED, i * 40 + y, 62) * 3) - 1, 0, w - 1);
      const long = Math.floor(rand(SEED, i, 63) * 30);
      const twig = Math.floor(long * 0.45);
      for (let y = 0; y < long && !hole[y * w + x] && buf[y * w + x] !== T.edge; y++) {
        buf[y * w + x] = T.root;
        if (y > twig && x + y - twig < w && y - twig < 6 && !hole[y * w + x + y - twig]) buf[y * w + x + y - twig] = T.root;
        x = clamp(x + Math.floor(rand(SEED, i * 40 + y, 64) * 3) - 1, 0, w - 1);
      }
    }
  // Large stones where nobody digs. They are first, so a bone never lies under one.
  if (!plain && level < 0)
    for (let i = 0; i < Math.round(w / 90); i++) {
      const p = BOULDERS[i % 2];
      const x = Math.floor(h(level * 71 + i, 24) * (w - p.w));
      const y = (level === -1 ? 1 : 8) + Math.floor(h(level * 71 + i, 25) * 18);
      if (!free(x, y, p.w, p.h)) continue;
      taken.push({ x, y, w: p.w, h: p.h });
      stamp(buf, w, p, x, y);
    }
  const names = Object.keys(BONES);
  for (let s = -3; s < cols + 3; s++) {
    if (h(level * 53 + s, 31) < (level < 0 ? 0.12 : 0.3)) continue;
    const p = BONES[names[Math.floor(h(level * 53 + s, 32) * names.length)]];
    const x = ox + Math.round((s + 0.5) * pitch - p.w / 2 + (h(level * 53 + s, 33) - 0.5) * 20);
    const y = level === -1 ? 3 + Math.floor(h(level * 53 + s, 34) * 16) : 14 + Math.floor(h(level * 53 + s, 34) * 18); // over the water
    if (!plain && s !== o.plot && free(x, y, p.w, p.h)) stamp(buf, w, p, x, y, h(level * 53 + s, 35) < 0.5);
  }
  if (den) {
    stamp(buf, w, STRAW, den.x - 14, den.y + 6);
    stamp(buf, w, SLEEPER, den.x - 12, den.y - 3);
    for (let x = 0; x < w; x++) {
      const { y, deep } = waterAt(x - ox);
      for (let k = -1; k <= deep; k++) buf[(y + k) * w + x] = k < 0 || k === deep ? T.edge : k === 0 ? T.waterl : T.water;
    }
  }
  if (level >= 0 && typeof o.plot === "number") {
    // The next room is only marked on the earth, with a line of small cuts.
    const c = roomAt(level, o.plot, pitch);
    for (let dy = -17; dy < 14; dy++)
      for (let dx = -25; dx <= 25; dx++) {
        const i = (c.y + dy) * w + ox + c.x + dx;
        if (!inRoom(dx, dy) || hole[i]) continue;
        const rim = !inRoom(dx - 1, dy) || !inRoom(dx + 1, dy) || !inRoom(dx, dy - 1) || !inRoom(dx, dy + 1);
        buf[i] = rim && (dx + dy + 64) % 5 < 3 ? T.edge : T.earthd;
      }
  }

  return { buf, hole };
}

/** The paintings, the lamps and the things in the rooms, on a copy of the earth. */
export function drawRooms({ buf, hole }, { w, ox, level, pitch, rooms }) {
  const out = buf.slice();
  for (const r of rooms) drawRoom(out, w, ox, level, pitch, r, hole);
  return out;
}

function drawRoom(buf, w, ox, level, pitch, r, hole) {
  const c = roomAt(level, r.slot, pitch);
  const X = ox + c.x;
  const light = r.light ?? 0;
  const lampX = X + 20;
  const lampY = c.y + 11;
  for (let dy = -17; light > 0 && dy < 14; dy++)
    for (let dx = -26; dx <= 26; dx++) {
      const x = X + dx;
      const y = c.y + dy;
      if (x < 0 || x >= w || y < 0 || hole[y * w + x] !== 2) continue;
      const d = Math.hypot(x - lampX, (y - lampY) * 1.2);
      if (threshold(x & 7, y & 7) < 1.25 * light - (d / 52) * 0.95) buf[y * w + x] = T.lit;
    }
  if (!r.cells) {
    // Somebody is home, but the light is off.
    for (const dx of [-3, -2, 2, 3]) buf[(c.y - 2) * w + X + dx] = T.stonel;
    return;
  }
  r.cells.forEach((ink, i) => {
    if (!ink) return;
    const x = X - (COLS * CELL) / 2 + (i % COLS) * CELL;
    const y = c.y - 14 + Math.floor(i / COLS) * CELL;
    for (let j = 0; j < CELL; j++) for (let k = 0; k < CELL; k++) if (x + k >= 0 && x + k < w) buf[(y + j) * w + x + k] = T.ink1 + ink - 1;
  });
  const thing = THINGS[Math.floor(h(r.id, 41) * THINGS.length)];
  if (thing) stamp(buf, w, thing, X - 23, c.y + 14 - thing.h);
  stamp(buf, w, light < 0.3 ? LAMP_OFF : LAMP, X + 18, c.y + 9);
  if (r.mine) stamp(buf, w, FLAG, X - 2, Math.max(0, c.y - 17 - 7));
}

/** The place where the painting of a room is, in its band. */
export const wallAt = (level, slot, pitch) => {
  const c = roomAt(level, slot, pitch);
  return { x: c.x - (COLS * CELL) / 2, y: c.y - 14, w: COLS * CELL, h: ROWS * CELL };
};

export const signText = (total) => (total === 0 ? ["guest", "book"] : [total.toLocaleString("en-US"), total === 1 ? "room" : "rooms"]);

/** The y of the grass at the house position x. */
export const groundAt = (x, shaft) => {
  const d = Math.abs(x - shaft);
  const pile = d > 5 && d < 16 ? 3 - Math.floor(Math.abs(d - 9) / 2.4) : 0;
  return GROUND + Math.round(1.7 * Math.sin(x * 0.045) + 1.1 * Math.sin(x * 0.11 + 2)) - Math.max(0, pile);
};

/** The sky, the grass, the way in and the sign, w x TOP tones. */
export function surfaceBand({ w, ox, cols, pitch, top, total, season, plain, side = 1 }) {
  const buf = new Uint8Array(w * TOP);
  const sx = shaftX(Math.max(0, top), cols, pitch);
  const abs0 = -(Math.max(0, top) + 1) * LEVEL_H + LEVEL_H - TOP;
  const inShaft = (x, y) => Math.abs(x - sx - wobble(abs0 + y)) <= 5;
  for (let x = 0; x < w; x++) {
    const X = x - ox;
    const g = groundAt(X, sx);
    const pile = Math.abs(X - sx) < 16;
    for (let y = g; y < TOP; y++) {
      const i = y * w + x;
      if (inShaft(X, y)) {
        buf[i] = T.tunnel;
        continue;
      }
      const rim = inShaft(X - 1, y) || inShaft(X + 1, y);
      const t = threshold(X & 1023, y);
      buf[i] = rim ? T.edge : y === g && !pile ? T.grass : y <= g + 1 && !pile ? T.grassd : !plain && t < 0.4 - (y - g) * 0.06 ? T.earthd : T.earth;
    }
    if (pile && Math.abs(X - sx) > 5) buf[g * w + x] = T.earthl;
    // Blades of grass in groups.
    const tuft = noise(X, 0, 11, 9, 6);
    if (!pile && !inShaft(X, g)) {
      const tall = Math.floor(rand(SEED, X + 5000, 51) * (tuft > 0.5 ? 5.6 : 2.4));
      for (let k = 1; k <= tall; k++) buf[(g - k) * w + x] = k === tall && tall > 2 && season === "winter" ? T.tooth : T.grass;
      if (season === "winter" && tall < 2) buf[g * w + x] = T.tooth;
    }
    const f = rand(SEED, X + 5000, 52);
    if (!pile && !plain && f < (season === "winter" ? 0 : season === "autumn" ? 0.05 : 0.045)) {
      const at = season === "autumn" ? g - 1 : g - 5 - Math.floor(f * 60);
      if (season !== "autumn") for (let y = at + 2; y < g; y++) buf[y * w + x] = T.grassd;
      for (const [dx, dy] of season === "autumn" ? [[0, 0], [1, 0], [1, -1]] : [[-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]])
        if (x + dx >= 0 && x + dx < w) buf[(at + dy) * w + x + dx] = T.bloom;
    }
  }
  // Roots go down from the grass.
  if (!plain)
    for (let i = 0; i < Math.round(w / 34); i++) {
      let x = Math.floor(rand(SEED, i, 61) * w);
      for (let y = groundAt(x - ox, sx) + 2; y < TOP; y++) {
        const at = y * w + x;
        if (Math.abs(x - ox - sx) > 14) buf[at] = T.root;
        x = clamp(x + Math.floor(rand(SEED, i * 40 + y, 62) * 3) - 1, 0, w - 1);
      }
    }
  // The sign stands on the pile of earth at the way in.
  const [a, b] = signText(total);
  const sw = Math.max(textWidth(a), textWidth(b)) + 8;
  const px = ox + sx + side * (Math.round(sw / 2) + 13);
  const x0 = px - Math.round(sw / 2);
  for (let y = 18; y < GROUND + 2; y++) buf[y * w + px] = buf[y * w + px + 1] = T.root;
  for (let y = 2; y < 19; y++)
    for (let x = 0; x < sw; x++) {
      const corner = (x === 0 || x === sw - 1) && (y === 2 || y === 18);
      if (!corner) buf[y * w + x0 + x] = x === 0 || x === sw - 1 || y === 2 || y === 18 ? T.ol : y === 17 ? T.furd : T.furl;
    }
  pixelText(buf, w, a, x0 + Math.round((sw - textWidth(a)) / 2), 4, T.ol);
  pixelText(buf, w, b, x0 + Math.round((sw - textWidth(b)) / 2), 11, T.ol);
  return buf;
}

/** Where the marmot sits on the grass. */
export const seat = (top, cols, pitch, side = 1) => shaftX(Math.max(0, top), cols, pitch) - side * 27;

/** The height at rest: three levels on a phone, two on a desktop, then the rock with the buttons. */
export const REST = { 3: 214, 6: 166 };

/** The measures of the scene for a width in CSS pixels. */
export function measure(width, wrap) {
  const px = width >= 1000 ? 3 : 2;
  const cols = width >= 640 ? 6 : 3;
  const w = Math.ceil(width / px);
  const pitch = clamp(Math.floor((Math.min(wrap, width) / px - (cols === 3 ? 2 : 0)) / cols), 52, 70);
  return { px, cols, w, pitch, ox: Math.round((w - cols * pitch) / 2), solid: Math.ceil(52 / px), H: REST[cols] };
}

/** The bottom of the section: the earth goes into the rock. 1 = rock. */
export const intoRock = (x, y, H, solid) => {
  const d = H - solid - y;
  return d <= 0 || (d < 18 && threshold(x & 7, y & 7) > d / 18);
};

/** One path of 1 px rows for each tone, but not for tone 0: the still picture in the HTML. */
export function paths(buf, w) {
  const out = {};
  for (let i = 0; i < buf.length; ) {
    const t = buf[i];
    const x = i % w;
    let n = 1;
    while (x + n < w && buf[i + n] === t) n++;
    if (t) (out[TONES[t]] ??= []).push(`M${x} ${Math.floor(i / w)}h${n}`);
    i += n;
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.join("")]));
}

/**
 * A complete scene with no rooms, for the HTML. It has no bones, no flowers and no snow, and under
 * TOP the plain earth is empty (tone 0), because the page draws that as one box. So it is small.
 */
export function stillScene({ w, H, cols, pitch, solid }) {
  const ox = Math.round((w - cols * pitch) / 2);
  const buf = new Uint8Array(w * H).fill(T.earth);
  const base = { w, ox, cols, pitch, top: 0, plain: true };
  buf.set(surfaceBand({ ...base, total: 0 }), 0);
  for (let l = 0, y = TOP; y < H; l--, y += LEVEL_H) buf.set(earthBand({ ...base, level: l, rooms: [], plot: spot(1, cols).slot }).buf.subarray(0, Math.min(LEVEL_H, H - y) * w), y * w);
  const s = seat(0, cols, pitch);
  const g = groundAt(s, shaftX(0, cols, pitch));
  stamp(buf, w, MARMOT.sit, ox + s - 10, g - 19);
  stamp(buf, w, SHOVEL.down, ox + s - 15, g - 12);
  for (let i = TOP * w; i < buf.length; i++) if (i >= (H - solid) * w || buf[i] === T.earth) buf[i] = T.none;
  return buf;
}
