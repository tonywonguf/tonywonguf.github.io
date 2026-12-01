import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bayer,
  ditherTone,
  turkey,
  turkeyRows,
  TURKEY_PALETTE,
  TURKEY_W,
  TURKEY_H,
} from "../src/art.mjs";

test("each turkey pose fits a 76 by 64 grid and uses only the fixed palette", () => {
  assert.equal(TURKEY_W, 76);
  assert.equal(TURKEY_H, 64);
  assert.ok(TURKEY_PALETTE.length <= 16);
  for (let pose = 0; pose < 6; pose++) {
    const frame = turkey(pose);
    assert.ok(frame instanceof Uint8Array);
    assert.equal(frame.length, TURKEY_W * TURKEY_H);
    assert.equal(frame[0], 0);
    assert.ok(frame.every((color) => color < TURKEY_PALETTE.length));
    assert.ok(frame.filter(Boolean).length > 1800);
    assert.ok(new Set(frame).size >= 12);
  }
});

test("Bayer thresholds give an ordered 50 percent mix and keep whole tones", () => {
  const matrix = bayer(4);
  assert.deepEqual(
    matrix.map((v) => v * 16 - 0.5),
    [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5],
  );
  assert.deepEqual(
    matrix.map((t) => ditherTone(1.5, t)),
    [2, 1, 2, 1, 1, 2, 1, 2, 2, 1, 2, 1, 1, 2, 1, 2],
  );
  assert.ok(matrix.every((t) => ditherTone(2, t) === 2));
  assert.equal(new Set(bayer(8)).size, 64);
});

test("the left-facing pose mirrors every pixel, including the dither", () => {
  for (let pose = 0; pose < 6; pose++) {
    const right = turkey(pose);
    const left = turkey(pose, -1);
    for (let y = 0; y < TURKEY_H; y++) {
      const start = y * TURKEY_W;
      assert.deepEqual(
        left.subarray(start, start + TURKEY_W),
        right.slice(start, start + TURKEY_W).reverse(),
      );
    }
  }
});

test("the four walk poses have different foot positions and the beak lowers to peck", () => {
  const frames = Array.from({ length: 6 }, (_, pose) => turkey(pose));
  const feet = frames.slice(0, 4).map((f) => f.slice(TURKEY_W * 54).join(","));
  assert.equal(new Set(feet).size, 4);
  const beakHeight = (f) => {
    let right = -1;
    let row = -1;
    for (let y = 0; y < TURKEY_H; y++) {
      for (let x = right + 1; x < TURKEY_W; x++) {
        if (!f[y * TURKEY_W + x]) continue;
        right = x;
        row = y;
      }
    }
    return row;
  };
  const [up, bend, down] = [frames[0], frames[4], frames[5]].map(beakHeight);
  assert.ok(up < bend && bend < down && down >= TURKEY_H - 6);
});

// The six poses must match the copies that were reviewed in the browser.
// After a reviewed change to the drawing, write new hashes with:
//   UPDATE_SNAPSHOT=1 node --test test/art.test.mjs
test("each turkey pose matches the reviewed pixels", async () => {
  const { createHash } = await import("node:crypto");
  const { readFileSync, writeFileSync } = await import("node:fs");
  const path = new URL("./fixtures/turkey-pixels.json", import.meta.url);
  const hashes = Array.from({ length: 6 }, (_, pose) =>
    createHash("sha256").update(turkey(pose)).digest("hex"),
  );
  if (process.env.UPDATE_SNAPSHOT)
    writeFileSync(path, JSON.stringify(hashes, null, 2) + "\n");
  assert.deepEqual(hashes, JSON.parse(readFileSync(path, "utf8")));
});

test("one band fills only its own rows and matches the full frame", () => {
  const full = turkey(2);
  const band = new Uint8Array(TURKEY_W * TURKEY_H).fill(99);
  turkeyRows(2, bayer(4))(band, 20, 37);
  for (let y = 0; y < TURKEY_H; y++)
    for (let x = 0; x < TURKEY_W; x++) {
      const i = y * TURKEY_W + x;
      assert.equal(band[i], y >= 20 && y < 37 ? full[i] : 99, `cell ${x},${y}`);
    }
});
