// Layout and shading rules of the field, shared by the WebGL renderer (live) and the CPU
// still frame (reduced motion, software GL). The GLSL in field.js mirrors shade().

import { threshold } from "./dither.js";

export const CELL = 3; // CSS px per dither pixel
export const FAINT = 0.08; // field strength below the hero (behind the work and the text)

/**
 * @param W, H viewport size in CSS px
 * @param heroBottom bottom of the hero in page px
 * @param band top of the phone snake band in page px (below the hero actions)
 * @param o.bandEnd bottom of the phone snake band in page px (default: hero bottom - 12)
 * @param o.navBottom bottom of the top bar in page px; the field fades out above it
 */
export function fieldLayout(W, H, heroBottom, band, o = {}) {
  const phone = W < 720;
  const e = phone ? 13 : Math.max(14, Math.min(24, W / 80)); // CSS px per edge unit
  const cw = Math.ceil(W / CELL);
  const ch = Math.ceil(H / CELL);
  // Screen point (0, 0) at scroll 0 maps to these units; the patch centre sits right of
  // the middle on desktops.
  const originScreen = [
    -(phone ? 0.5 : 0.64) * (W / e),
    -(phone ? 0.3 : 0.42) * (H / e),
  ];
  // The snake plays on tiles whose centre is in this box (CSS px at scroll 0).
  const box = phone
    ? [12, band, W - 12, o.bandEnd ?? heroBottom - 12]
    : [W * 0.52, 70, W - 32, Math.min(heroBottom, H) - 30];
  return { W, H, phone, cell: CELL, e, cw, ch, originScreen, box, heroBottom, navBottom: o.navBottom ?? 0 };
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

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Field strength at a canvas pixel (sx, sy), with the hero bottom and the top bar bottom
 * in canvas px. The field fades out behind the top bar, so the links stay clear.
 */
export function strength(L, sx, sy, heroCanvas, topCanvas = L.navBottom / L.cell) {
  const x = sx / L.cw;
  const inHero = 1 - smooth(heroCanvas * 0.72, heroCanvas * 1.06, sy);
  const horiz = L.phone ? 0.28 : 0.06 + (0.8 - 0.06) * smooth(0.38, 0.9, x);
  const top = smooth(topCanvas - 10, topCanvas + 4, sy);
  return (FAINT + (horiz - FAINT) * inHero) * top;
}

/**
 * The dither decision for one pixel. lit = max(body, glow * 0.75), sig = head or food.
 * Returns 0 (off), 1 (dim outline dot), 2 (accent), 3 (signal).
 */
export function shade(sx, sy, edge, lit, sig, s) {
  const t = threshold(sx, sy);
  if (edge) return lit < 0.04 && sig < 0.04 && s * 0.62 > t ? 1 : 0;
  const boost = 0.07 + 0.93 * smooth(0.08, 0.5, s);
  if (sig * boost > t) return 3;
  if (lit * boost > t) return 2;
  return 0;
}
