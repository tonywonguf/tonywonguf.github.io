// The branch of the top bar.
import { crc32 } from "node:zlib";
import { describe, it, expect } from "vitest";
import { T, at } from "../../src/lib/animals/pixel.js";
import { BRANCH, SECTIONS, layers, paintBranch } from "../../src/lib/bar.js";

const g = paintBranch(), { left, right, h } = BRANCH;

describe("the branch", () => {
  it("has a sign for each section", () => {
    expect(SECTIONS).toEqual([["work", "Work"], ["about", "About"], ["contact", "Contact"]]);
  });
  it("goes from its tip to the far right with no hole, and keeps the words at the left free", () => {
    expect([g.w, g.h]).toEqual([left + right, h]);
    const column = (x) => Array.from({ length: h }, (_, y) => at(g, x + left, y)).some(Boolean);
    for (let x = -155; x < right; x++) expect(column(x), `column ${x}`).toBe(true);
    expect(column(-left)).toBe(false);
  });
  it("is quiet: over the signs the wood goes down 6 rows at most", () => {
    // The signs hang between the tip and the right edge of the last sign.
    for (let x = -130; x < 0; x++) for (let y = 7; y < h; y++) {
      if (x > -145 && x < -125) continue; // the twig between the tip and the first sign
      expect(at(g, x + left, y), `${x}, ${y}`).toBe(0);
    }
  });
  it("has the light of the season and the tones of the land", () => {
    for (const tone of [T.ray, T.g2, T.g3, T.g4]) expect([...g.a]).toContain(tone);
  });
  it("gives one mask for each tone, and together they are the picture", () => {
    const list = layers(g), names = Object.keys(T);
    const sum = Uint8Array.from(g.a, (_, i) => list.reduce((n, l) => n + (l.cells[i] === 255), 0));
    expect(sum.every((n, i) => n === (g.a[i] ? 1 : 0))).toBe(true);
    for (const { tone, cells } of list) {
      expect(cells.includes(255)).toBe(true);
      expect(g.a[cells.indexOf(255)], tone).toBe(T[tone] ?? names.indexOf(tone));
    }
  });
  // After a wanted change: look at the page first, then run this file with -u.
  it("the picture", () => { expect(crc32(g.a).toString(16)).toMatchSnapshot(); });
});
