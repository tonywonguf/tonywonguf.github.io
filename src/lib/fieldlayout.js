// Layout and shading rules of the field, shared by the WebGL renderer (live) and the CPU
// still frame (reduced motion, software GL). The GLSL in field.js mirrors zoneStrength(),
// quilt() and shade() line by line.
//
// The look: each Spectre tile has a crisp outline, one dither pixel wide. The fills use the
// 8x8 Bayer matrix, so each fill level is a regular, ordered pattern. Empty tiles in the
// strong zone get one of four quiet fill levels (a quilt). The snake body is a chain of
// dense tiles with dark gaps between them that get thinner toward the tail. The head is a
// signal tile with a round cap, two eyes that blink and a tongue that flicks. The food is a
// small seasonal fruit in pixel art inside a signal outline. The planned route from the head
// to the food is lit faintly. No pattern is drawn behind text: the zones keep it calm.

import { threshold } from "./dither.js";

export const CELL = 3; // CSS px per dither pixel
export const MIN_REGION = 14; // fewest tiles in the snake region for a game
export const SIGNAL = 101; // shade() code for a signal pixel; 1..100 = accent alpha in percent
export const INK = 102; // the darker of surface and content (eyes, seeds)
export const SHINE = 103; // the lighter of surface and content (eye shine, fruit shine)

/**
 * @param W, H viewport size in CSS px
 * @param heroBottom bottom of the hero in page px
 * @param band top of the phone snake band in page px (below the hero actions)
 * @param o.bandEnd bottom of the phone snake band in page px (default: hero bottom - 12)
 * @param o.navBottom bottom of the top bar in page px; the field fades out above it
 * @param o.textRight right edge of the hero text in CSS px (desktop calm zone)
 * @param o.colLeft, o.colRight the text column below the hero in CSS px
 * @param o.note the field note box [x0, y0, x1, y1] in page px (calm)
 */
export function fieldLayout(W, H, heroBottom, band, o = {}) {
  const phone = W < 720;
  // Small tiles, so many of them are in view and the route search reads as a search. The
  // smallest size keeps the snake face legible (see overlay()).
  const e = phone ? 8 : Math.max(11, Math.min(16, W / 107)); // CSS px per edge unit
  const cw = Math.ceil(W / CELL);
  const ch = Math.ceil(H / CELL);
  // Screen point (0, 0) at scroll 0 maps to these units.
  const originScreen = [
    -(phone ? 0.5 : 0.64) * (W / e),
    -(phone ? 0.3 : 0.42) * (H / e),
  ];
  const textRight = o.textRight ?? W * 0.5;
  // The snake plays on tiles whose centre is in this box (CSS px at scroll 0).
  const box = phone
    ? [12, band, W - 12, o.bandEnd ?? heroBottom - 12]
    : [
        Math.max(W * 0.44, textRight + 2 * e),
        (o.navBottom ?? 0) + 4 * e, // below the top fade, so the fruit is never cut
        W - 16,
        Math.min(heroBottom, H, o.note ? o.note[1] - e : Infinity) - 16,
      ];
  return {
    W,
    H,
    phone,
    cell: CELL,
    e,
    cw,
    ch,
    originScreen,
    box,
    heroBottom,
    navBottom: o.navBottom ?? 0,
    textRight,
    colLeft: o.colLeft ?? 0,
    colRight: o.colRight ?? W,
    band: band ?? 0,
    bandEnd: o.bandEnd ?? heroBottom - 12,
    note: o.note ?? null,
  };
}

/** Tile units to screen CSS px (scroll 0). */
export const toScreen = (L, [x, y]) => [
  (x - L.originScreen[0]) * L.e,
  (y - L.originScreen[1]) * L.e,
];

/** Screen CSS px (scroll 0) to tile units. */
export const toUnits = (L, [sx, sy]) => [
  L.originScreen[0] + sx / L.e,
  L.originScreen[1] + sy / L.e,
];

/** True when a tile centre (units) is in the snake box. */
export function inBox(L, c) {
  const [sx, sy] = toScreen(L, c);
  return sx > L.box[0] && sx < L.box[2] && sy > L.box[1] && sy < L.box[3];
}

export const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * The zones in canvas px for a scroll position: what the shader gets as uniforms.
 * Page px (y) minus the scroll, divided by the cell.
 */
export function zones(L, scroll = 0) {
  const c = L.cell;
  const n = L.note;
  return {
    phone: L.phone ? 1 : 0,
    hero: (L.heroBottom - scroll) / c,
    top: (L.navBottom - scroll) / c,
    textR: (L.textRight + 20) / c,
    colL: L.colLeft / c,
    colR: L.colRight / c,
    band0: (L.band - scroll) / c,
    band1: (L.bandEnd - scroll) / c,
    // The note box with 10 px of air; off screen when there is no note.
    note: n
      ? [
          (n[0] - 10) / c,
          (n[1] - 10 - scroll) / c,
          (n[2] + 10) / c,
          (n[3] + 10 - scroll) / c,
        ]
      : [-9, -9, -8, -8],
  };
}

/**
 * Field strength in [0, 1] at canvas pixel (sx, sy).
 * Desktop: full in the hero right of the text, zero behind the text; below the hero only in
 * the right margin, and at most 0.5. Phone: only in the snake band of the hero.
 * Always zero behind the top bar and the field note.
 */
export function zoneStrength(Z, sx, sy) {
  const below = smooth(Z.hero - 30, Z.hero + 2, sy);
  let z;
  if (Z.phone > 0.5) {
    z =
      smooth(Z.band0 - 2, Z.band0 + 16, sy) *
      (1 - smooth(Z.band1 + 2, Z.band1 + 22, sy)) *
      0.85;
  } else {
    const hero = (1 - below) * smooth(Z.textR, Z.textR + 45, sx);
    // Only the right margin: it continues the hero field. A left patch would stand alone.
    const side = smooth(Z.colR + 6, Z.colR + 16, sx);
    z = Math.max(hero, below * side * 0.5);
  }
  // Zero inside the note box; outside it, the field comes back over 8 px, so the box has no
  // hard straight edge (the outlines dissolve in Bayer order).
  const [n0, n1, n2, n3] = Z.note;
  const note =
    smooth(n0 - 8, n0, sx) *
    (1 - smooth(n2, n2 + 8, sx)) *
    smooth(n1 - 8, n1, sy) *
    (1 - smooth(n3, n3 + 8, sy));
  return z * (1 - note) * smooth(Z.top - 4, Z.top + 24, sy);
}

/** The quiet fill level of an empty tile: one of four ordered patterns (or none). */
export function quilt(k) {
  const i = (k * 73 + 41) % 5;
  return i === 2 ? 4 / 64 : i === 3 ? 8 / 64 : i === 4 ? 16 / 64 : 0;
}

/**
 * The colour code of one pixel.
 * st = { b: body 0..1, h: head 0..1, g: pointer glow 0..1, f: food (1) or planned route (0.3) } of the tile (for an
 * outline pixel: the largest value of the tiles that meet there). q = quilt level, z = zone.
 * gap = the pixel touches another tile on any of its four sides. r = the L1 distance
 * (|dx| + |dy|) of the pixel from the tile centre, in tile radii (see TILE_R).
 * Returns 0 (off), 1..100 (accent with that alpha in percent) or SIGNAL. Every snake tile
 * fills its whole Spectre tile: there are no round shapes in the snake.
 */
export function shade(sx, sy, edge, st, q, z, gap = edge, r = 0) {
  const t = threshold(sx, sy);
  // A snake tile clears the pixels toward each neighbour: a dark gap of two dither pixels
  // between the tiles, so the body reads as a chain of separate tiles.
  if (gap && (st.h > 0.04 || st.b > 0.04)) return 0;
  // The snake dissolves in Bayer order where the zone is calm (behind text, below the hero).
  const v = smooth(0.15, 0.6, z);
  if (edge) {
    if (st.f > 0.6 && v > 0.5) return SIGNAL;
    // A tile on the planned route: a bright outline, so the search path reads tile by tile.
    if (st.f > 0.04 && v > 0.5) return 85;
    // Where the zone fades, outlines dissolve in Bayer order: no straight seam.
    if (t >= smooth(0.02, 0.5, z)) return 0;
    const a = Math.max(0.5 * z, Math.min(1, st.g * 1.6) * z);
    return a < 0.01 ? 0 : Math.max(1, Math.round(a * 100));
  }
  // The head fills its whole tile, solid, in the body colour (a little brighter than the
  // dithered body), so the eyes read and head and body are one snake.
  if (st.h > 0.04) return t < v ? 100 : 0;
  if (st.f > 0.6) return 0; // clear ground for the fruit (overlay)
  // Each body tile fills its whole tile. Toward the tail the dither is a little less dense
  // (0.85 next to the head, 0.6 at the tail): a tone step, never a smaller shape.
  if (st.b > 0.04) return t < (0.35 + 0.5 * st.b) * v ? 100 : 0;
  // A tile on the planned route (f 0.04 .. 0.6): a small diamond at its centre (r is the
  // L1 distance from the centre, in tile radii).
  if (st.f > 0.04 && r < 0.22 && v > 0.5) return 100;
  if (st.g > 0.04 && t < st.g * 0.35 * z) return 70;
  return t < q * z ? 40 : 0;
}

/** Tile radius in edge units: r = 1 is this far from the tile centre. */
export const TILE_R = 1.35;

/**
 * Fruit sprites, 9 x 9, one per season. f fruit (signal), l leaf (accent), k ink, s shine.
 * Spring strawberry, summer watermelon slice, autumn persimmon, winter snowflake.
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
    "....f....",
    ".f..f..f.",
    "..f.f.f..",
    "...fff...",
    "ffffsffff",
    "...fff...",
    "..f.f.f..",
    ".f..f..f.",
    "....f....",
  ],
};
/** Small fruit sprites, 5 x 5, for small tiles (see fruitRows). Same codes. */
export const FRUITS_MINI = {
  spring: [".lll.", "fsfff", "ffkff", ".fff.", "..f.."],
  summer: ["sffff", "fkfkf", "lfffl", ".lll.", "....."],
  autumn: ["..k..", ".lll.", "fsfff", "fffff", ".fff."],
  winter: ["f.f.f", ".fff.", "ffsff", ".fff.", "f.f.f"],
};
/** Below this many canvas px per edge unit, the 9 x 9 fruit is wider than most tiles. */
export const MINI_FRUIT_S = 6.5;
const FRUIT_CODE = { ".": 0, f: SIGNAL, l: 100, k: INK, s: SHINE };

/**
 * The fruit sprite for a season and a scale s (canvas px per edge unit), always as 9 rows of
 * 9 cells: the small sprite sits in the middle of a 9 x 9 grid when the tiles are small.
 */
export function fruitRows(season, s = Infinity) {
  if (s >= MINI_FRUIT_S) return FRUITS[season] ?? FRUITS.winter;
  const m = FRUITS_MINI[season] ?? FRUITS_MINI.winter;
  return ["", "", ...m, "", ""].map((r) => (r ? `..${r}..` : "........."));
}

/** The code of sprite cell (dx, dy), each -4..4 from the centre; 0 outside the sprite. */
export function fruitCode(season, dx, dy, s = Infinity) {
  if (Math.abs(dx) > 4 || Math.abs(dy) > 4) return 0;
  return FRUIT_CODE[fruitRows(season, s)[dy + 4][dx + 4]];
}

/**
 * True when food on a tile with its centre at c (canvas px at scroll 0) is drawn whole: every
 * pixel of the sprite box (half size h) is on the canvas and in the strong part of the zone,
 * where the overlay is drawn. Food goes only to such tiles, so it is never hidden in the fade.
 */
export function foodVisible(L, Z, c, s = Infinity) {
  const h = s >= MINI_FRUIT_S ? 4 : 2;
  const x0 = Math.floor(c[0]);
  const y0 = Math.floor(c[1]) - 1; // the fruit bobs one pixel up
  for (let dy = -h; dy <= h + 1; dy++)
    for (let dx = -h; dx <= h; dx++) {
      const x = x0 + dx;
      const y = y0 + dy;
      if (x < 0 || y < 0 || x >= L.cw || y >= L.ch) return false;
      if (smooth(0.15, 0.6, zoneStrength(Z, x, y)) <= 0.5) return false;
    }
  return true;
}

/**
 * The spawn weight of food on a tile with its centre at c (CSS px at scroll 0): 0 where the
 * fruit would not be drawn whole (see foodVisible); else more toward the right of the snake
 * box, where the field is strongest. The live field and the still frame use this.
 */
export function foodWeight(L, Z, c) {
  const s = L.e / L.cell;
  if (!foodVisible(L, Z, [c[0] / L.cell, c[1] / L.cell], s)) return 0;
  return 0.3 + Math.max(0, (c[0] - L.box[0]) / (L.box[2] - L.box[0]));
}

/**
 * The snake head, the fruit and the eat sparkle, drawn over the tiles. Pixel (px, py) and all
 * positions are in the same pixel frame. O = {
 *   face: { c: [x, y] centre, d: [x, y] unit direction, look: [-1..1, -1..1], s: px per edge
 *     unit, blink: 0 or 1, tongue: 0 (in) .. 1 (one flick) } or null,
 *   fruit: { c: [x, y], season, s: px per edge unit, tile: its tile id (pixels of other
 *     tiles show no fruit) } or null,
 *   eat: { c: [x, y], age: 0..1 } or null }
 * id = the tile of pixel (px, py). Returns -1 (no overlay here) or a colour code.
 */
export function overlay(px, py, O, id = -1) {
  const t = threshold(px, py);
  const x = px + 0.5;
  const y = py + 0.5;
  if (O.eat && O.eat.age < 1) {
    // Eight short rays that move out and dissolve in Bayer order.
    // The centre snaps to a pixel centre, so the axis rays are one pixel wide.
    const qx = x - (Math.floor(O.eat.c[0]) + 0.5);
    const qy = y - (Math.floor(O.eat.c[1]) + 0.5);
    const rr = 3 + 7 * O.eat.age;
    const ax = Math.abs(qx);
    const ay = Math.abs(qy);
    const onRay = ax < 0.5 || ay < 0.5 || Math.abs(ax - ay) < 0.6;
    if (onRay && Math.abs(Math.hypot(qx, qy) - rr) < 0.75 && t < 1 - O.eat.age)
      return ax < 0.5 || ay < 0.5 ? SIGNAL : 100;
  }
  const F = O.face;
  if (F) {
    const [dx, dy] = F.d;
    const nx = -dy;
    const ny = dx;
    // Snap the centre to a pixel centre, so a line along an axis is one pixel wide.
    const cx = Math.floor(F.c[0]) + 0.5;
    const cy = Math.floor(F.c[1]) + 0.5;
    // Tongue: a short line from the front of the head, with a fork when it is out far.
    if (F.tongue > 0) {
      const len = Math.round(1 + 3 * Math.sin(Math.PI * Math.min(1, F.tongue)));
      const sx0 = cx + dx * F.s * 1.05;
      const sy0 = cy + dy * F.s * 1.05;
      const a = (x - sx0) * dx + (y - sy0) * dy;
      const c = (x - sx0) * nx + (y - sy0) * ny;
      if (a >= 0 && a <= len && Math.abs(c) < 0.5) return SIGNAL;
      if (len >= 3 && a > len && a <= len + 1.5 && Math.abs(Math.abs(c) - (a - len)) < 0.6)
        return SIGNAL;
    }
    // Eyes: two 2 x 2 blocks, up to 2 px ahead of the centre, 2 px to each side; they look at
    // the food. A blink keeps only the lower row.
    for (const side of [-1, 1]) {
      const ex = Math.round(cx + dx * Math.min(2, F.s * 0.15) + nx * 2 * side + F.look[0]);
      const ey = Math.round(cy + dy * Math.min(2, F.s * 0.15) + ny * 2 * side + F.look[1]);
      if (px >= ex - 1 && px <= ex && py >= ey - 1 && py <= ey) {
        if (py === ey) return INK;
        if (F.blink) return 100;
        return px === ex - 1 ? SHINE : INK;
      }
    }
  }
  // The fruit is clipped to its own tile (id = the tile of this pixel), so no fruit pixel
  // is ever drawn on a tile the snake does not go to for it.
  if (O.fruit && (O.fruit.tile === undefined || id === O.fruit.tile)) {
    const code = fruitCode(
      O.fruit.season,
      px - Math.round(O.fruit.c[0] - 0.5),
      py - Math.round(O.fruit.c[1] - 0.5),
      O.fruit.s,
    );
    if (code) return code;
  }
  return -1;
}
