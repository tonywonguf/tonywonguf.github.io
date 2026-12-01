import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  turkey,
  raster,
  ell,
  seg,
  slant,
} from "../src/art.mjs";

// The frames of the turkey from the old site (commit e99c3f8). Tony asked for the same turkey.
const old = JSON.parse(
  await readFile(
    new URL("fixtures/turkey-frames.json", import.meta.url),
    "utf8",
  ),
);

test("each turkey frame is the same as on the old site", () => {
  assert.equal(Object.keys(old).length, 12);
  for (const [key, want] of Object.entries(old)) {
    const [pose, dir] = key.split(",").map(Number);
    assert.deepEqual(turkey(pose, dir), want, key);
  }
});

const shape = (f, W, H) => {
  assert.equal(f.t.length, H);
  assert.equal(f.k.length, H);
  for (let r = 0; r < H; r++) {
    assert.equal(f.t[r].length, W);
    assert.equal(f.k[r].length, W);
    for (let c = 0; c < W; c++)
      // A blank cell has no color, and a glyph always has a color.
      assert.equal(f.t[r][c] === " ", f.k[r][c] === ".", `row ${r} col ${c}`);
  }
};

test("raster samples the cell centers and mirrors for dir -1", () => {
  const dot = ell(1.5, 1, 0.6, 0.6, () => ["x", "1"]);
  assert.deepEqual(raster([dot], 4, 1, 1), { t: [" x  "], k: [".1.."] });
  assert.deepEqual(raster([dot], 4, 1, -1), { t: ["  x "], k: ["..1."] });
  // The mirror swaps the slanted glyphs.
  const line = seg(0, 0, 4, 2, 0.6, "/", "2");
  assert.equal(raster([line], 4, 1, -1).t[0].includes("\\"), true);
  // A later shape is on top of an earlier one.
  const under = ell(1.5, 1, 1, 1, () => ["u", "1"]);
  assert.equal(raster([under, dot], 4, 1, 1).t[0][1], "x");
});

test("raster gives a corner glyph when only a corner of the cell is inside a shape", () => {
  // Shapes that cover only one corner of the cell (the corners are at 0.5 +- 0.3, 1 +- 0.6).
  const box = (x0, x1, y0, y1) => (x, y) =>
    x > x0 && x < x1 && y > y0 && y < y1 ? ["#", "4"] : null;
  const one = (s) => raster([s], 1, 1, 1);
  assert.deepEqual(one(box(0.1, 0.3, 0.3, 0.5)), { t: ["'"], k: ["4"] });
  assert.deepEqual(one(box(0.7, 0.9, 1.5, 1.7)), { t: ["."], k: ["4"] });
  // The two corners on the left give ")", the two on the right give "(".
  assert.equal(one(box(0.1, 0.3, 0.3, 1.7)).t[0], ")");
  assert.equal(one(box(0.7, 0.9, 0.3, 1.7)).t[0], "(");
  // Top left and bottom right give "\".
  const tlbr = (x, y) =>
    box(0.1, 0.3, 0.3, 0.5)(x, y) || box(0.7, 0.9, 1.5, 1.7)(x, y);
  assert.equal(one(tlbr).t[0], "\\");
  // All four corners, without the center, give "o".
  const ring = (x, y) =>
    Math.abs(x - 0.5) > 0.2 && Math.abs(y - 1) > 0.4 ? ["#", "4"] : null;
  assert.equal(one(ring).t[0], "o");
});

test("slant picks the glyph for the direction of a line", () => {
  assert.equal(slant(0, 1), "|");
  assert.equal(slant(1, 1), "\\");
  assert.equal(slant(1, -1), "/");
  assert.equal(slant(1, 0), "/");
});
