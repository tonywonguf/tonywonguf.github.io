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
  it("gives one mask for each tone, one below the other, and together they are the picture", () => {
    const { tones, cells } = layers(g), n = g.a.length;
    expect(cells).toHaveLength(tones.length * n);
    expect(tones).toEqual(Object.keys(T).filter((t) => g.a.includes(T[t])));
    g.a.forEach((v, i) => {
      const on = tones.filter((_, k) => cells[k * n + i] === 255);
      expect(on).toEqual(v ? [tones.find((t) => T[t] === v)] : []);
    });
    expect(new Set(cells)).toEqual(new Set([0, 255]));
  });
  // After a wanted change: look at the page first, then run this file with -u.
  it("the picture", () => { expect(crc32(g.a).toString(16)).toMatchSnapshot(); });
});
