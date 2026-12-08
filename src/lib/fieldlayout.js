// Layout and shading rules of the field, shared by the WebGL renderer (live) and the CPU
// still frame (reduced motion, software GL). The GLSL in field.js mirrors zoneStrength(),
// quilt() and shade() line by line.
//
// The look: each Spectre tile has a crisp outline, one dither pixel wide. The fills use the
// 8x8 Bayer matrix, so each fill level is a regular, ordered pattern. Empty tiles in the
// strong zone get one of four quiet fill levels (a quilt). The snake body is a chain of
// dense tiles with dark gaps between them, the head is a solid signal tile, and the food is a signal
// outline with a half fill. No pattern is drawn behind text: the zones keep it calm.

import { threshold } from "./dither.js";

export const CELL = 3; // CSS px per dither pixel
export const MIN_REGION = 14; // fewest tiles in the snake region for a game
export const SIGNAL = 101; // shade() code for a signal pixel; 1..100 = accent alpha in percent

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
  // Big tiles, so each Spectre silhouette reads at a glance.
  const e = phone ? 15 : Math.max(26, Math.min(38, W / 40)); // CSS px per edge unit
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
        Math.max(W * 0.5, textRight + 3 * e),
        (o.navBottom ?? 0) + 2 * e,
        W - 32 - e,
        Math.min(heroBottom, H, o.note ? o.note[1] - e : Infinity) - 30,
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
    textR: (L.textRight + 28) / c,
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
    const hero = (1 - below) * smooth(Z.textR, Z.textR + 60, sx);
    // Only the right margin: it continues the hero field. A left patch would stand alone.
    const side = smooth(Z.colR + 6, Z.colR + 16, sx);
    z = Math.max(hero, below * side * 0.5);
  }
  const inNote =
    sx > Z.note[0] && sx < Z.note[2] && sy > Z.note[1] && sy < Z.note[3];
  return inNote ? 0 : z * smooth(Z.top - 4, Z.top + 24, sy);
}

/** The quiet fill level of an empty tile: one of four ordered patterns (or none). */
export function quilt(k) {
  const i = (k * 73 + 41) % 5;
  return i === 2 ? 4 / 64 : i === 3 ? 8 / 64 : i === 4 ? 16 / 64 : 0;
}

/**
 * The colour code of one pixel.
 * st = { b: body 0..1, h: head 0..1, g: pointer glow 0..1, f: food 0..1 } of the tile (for an
 * outline pixel: the largest value of the tiles that meet there). q = quilt level, z = zone.
 * gap = the pixel touches another tile on any of its four sides.
 * Returns 0 (off), 1..100 (accent with that alpha in percent) or SIGNAL.
 */
export function shade(sx, sy, edge, st, q, z, gap = edge) {
  const t = threshold(sx, sy);
  // A snake tile clears the pixels toward each neighbour: a dark gap of two dither pixels
  // between the tiles, so the body reads as a chain of separate tiles.
  if (gap && (st.h > 0.04 || st.b > 0.04)) return 0;
  // The snake dissolves in Bayer order where the zone is calm (behind text, below the hero).
  const v = smooth(0.15, 0.6, z);
  if (edge) {
    if (st.f > 0.04 && v > 0.5) return SIGNAL;
    // Where the zone fades, outlines dissolve in Bayer order: no straight seam.
    if (t >= smooth(0.02, 0.5, z)) return 0;
    const a = Math.max(0.5 * z, Math.min(1, st.g * 1.6) * z);
    return a < 0.01 ? 0 : Math.max(1, Math.round(a * 100));
  }
  if (st.h > 0.04) return t < v ? SIGNAL : 0;
  if (st.f > 0.04) return t < (0.25 + 0.3 * st.f) * v ? SIGNAL : 0;
  if (st.b > 0.04) return t < (0.25 + 0.6 * st.b) * v ? 100 : 0;
  if (st.g > 0.04 && t < st.g * 0.35 * z) return 70;
  return t < q * z ? 40 : 0;
}
