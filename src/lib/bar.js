// The top bar: a branch of the place that comes in from the right, with a sign for each section.
// This file draws the branch at build time. The signs are links (src/components/Bar.astro). No DOM.
import { cap, grid, limb, outline, shineOn, stamp, T, TONES } from "./animals/pixel.js";
import { bark, leaves } from "./animals/land.js";

export const SECTIONS = [["work", "Work"], ["about", "About"], ["contact", "Contact"]];

// In cells. x = 0 is the right edge of the last sign. left and right: how far the picture goes. The
// branch ends at tip, and at the right it goes on past the edge of a very wide screen.
export const BRANCH = { left: 170, right: 300, h: 18, tip: -158 };
// Bunches of leaves [x, y, radius]: at the tip, and in the part that only a wide screen shows.
const BUNCHES = [[-157, 3, 8], [-146, 0, 6], [7, 0, 7], [60, 2, 9], [71, 0, 6], [131, 1, 8], [196, 2, 9], [208, 0, 7], [268, 1, 8]];

/** The branch as a picture. The order of the parts: wood, snow, outline, leaves. */
export function paintBranch({ left, right, h, tip } = BRANCH) {
  const g = grid(left + right, h), wood = grid(g.w, h), ramp = [T.g2, T.g3, T.g4];
  const at = (x) => x + left;
  // Thick at the right, thin at the tip, with two bends.
  const line = [[right + 8, 0, 5], [90, 1, 4], [10, 2, 3.4], [-70, 1, 2.8], [-120, 3, 2.2], [tip, 2, 1.2]];
  line.slice(1).forEach(([x, y, r], i) => { const [a, b, c] = line[i]; limb(wood, at(a), b, c, at(x), y, r, ramp); });
  // Twigs go down where no sign hangs.
  for (const [x, y, dx, dy] of [[-134, 4, -7, 7], [30, 4, -8, 8], [100, 5, 7, 8], [165, 5, -9, 7], [240, 5, 6, 8]]) limb(wood, at(x), y, 1.2, at(x + dx), y + dy, 0.6, ramp);
  bark(wood, 8);
  cap(wood, 1);
  outline(shineOn(wood));
  stamp(g, wood, 0, 0);
  leaves(g, BUNCHES.map(([x, y, r]) => [at(x), y, r]), 21);
  return g;
}

/** One mask for each tone of a picture, one below the other in a single picture: { tones, cells },
    with the strength 0 or 255 of each cell. One file is much smaller than a file for each tone. */
export function layers(g) {
  const tones = TONES.filter((_, i) => g.a.includes(i + 1));
  return { tones, cells: Uint8Array.from(tones.flatMap((t) => Array.from(g.a, (v) => (v === T[t] ? 255 : 0)))) };
}
