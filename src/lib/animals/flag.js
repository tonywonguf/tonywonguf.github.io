// The flag of the University of Florida: a cloth that waves, with its words in the cloth. Each
// column of cells has one height, for the cloth and for the letters on it. No DOM.
import { grid, outline, put, shine, stamp, T } from "./pixel.js";
import { threshold } from "../dither.js";
import { widthOf, write } from "../letters.js";

export const WORDS = ["University", "of Florida"];
const REACH = 1.4, LONG = 10; // the height of the wave, and its length (cells for one radian)
// A letter is 6 cells wide. The wave is so long that no letter breaks into more than two steps.
const angle = (i, phase) => i / LONG - phase;
/** How far the column i of the cloth is from its place. The pole holds the first columns. */
export const lift = (i, phase) => Math.round(Math.min(1, i / 16) * REACH * Math.sin(angle(i, phase)));
/** The light on the column i: 1 on the side of a fold that looks up, -1 on the other one. */
export const glow = (i, phase) => Math.min(1, i / 16) * Math.cos(angle(i, phase));

// On a dark page the cloth is bright and its words are ink. On a light page it is the other way.
const DARK = { base: T.body, fold: T.shade, lit: T.light, word: T.ink, wordLit: T.deep };
const LIGHT = { base: T.deep, fold: T.ink, lit: T.shade, word: T.light, wordLit: T.light };

/** The cloth on its own surface. pad: the free cells around it. */
export function cloth([, , w, h], phase, light) {
  const pad = 4, c = light ? LIGHT : DARK, g = grid(w + 2 * pad, h + 2 * pad);
  const notch = (j) => Math.max(0, 7 - Math.abs(j - (h >> 1)));
  for (let i = 0; i < w; i++)
    for (let j = 0; j < h; j++) {
      if (i >= w - notch(j)) continue;
      const k = glow(i, phase), t = threshold(i, j);
      const tone = k > 0.5 && (k - 0.5) * 0.5 > t ? c.lit : k < -0.15 && (-0.15 - k) * 0.62 > t ? c.fold : c.base;
      put(g, pad + i, pad + j + lift(i, phase), j === 0 ? c.lit : j === h - 1 || i < 2 ? c.fold : tone);
    }
  outline(shine(g, 1, 1));
  const room = w - 7;
  WORDS.forEach((text, n) => {
    const x = Math.round((room - widthOf(text)) / 2) + 1, y = ((h - 17) >> 1) + n * 10;
    write(text, x, y, (i, j) => put(g, pad + i, pad + j + lift(i, phase), glow(i, phase) > 0.975 ? c.wordLit : c.word));
  });
  return { g, pad };
}
export function paintFlag(g, place, phase, light = false) {
  const { g: s, pad } = cloth(place, phase, light);
  stamp(g, s, place[0] - 1 - pad, place[1] - pad);
}
