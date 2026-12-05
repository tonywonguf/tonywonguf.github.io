// Component tests of the renderer helpers: dither, tones, calm field, triangulation, pan
// snap, the edge quad size and the tile size.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bayer8,
  bit,
  densityOf,
  DENSITY,
  EDGE,
  calmAt,
  triangulate,
  snap,
  reach,
  cull,
  patch4,
  SHADERS,
} from "../src/spectre/gl.mjs";
import { SPECTRE, VARIANTS, CENTER, curve, patch } from "../src/spectre/spectre.mjs";
import { area, inside } from "./spectre-geom.mjs";

const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

test("bayer8 is the classic 8x8 ordered dither matrix, also in the shader", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((x) => bayer8(x, 0)), [0, 32, 8, 40, 2, 34, 10, 42]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((x) => bayer8(x, 1)), [48, 16, 56, 24, 50, 18, 58, 26]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((x) => bayer8(x, 7)), [63, 31, 55, 23, 61, 29, 53, 21]);
  const all = new Set();
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) all.add(bayer8(x, y));
  assert.equal(all.size, 64);
  assert.equal(bayer8(9, 10), bayer8(1, 2));
  assert.equal(bayer8(-1, -1), bayer8(7, 7));
  assert.ok(SHADERS.FILL_FS.includes("((a & 1) << 5) | ((y & 1) << 4) | ((a & 2) << 2) | ((y & 2) << 1) | ((a & 4) >> 1) | ((y & 4) >> 2)"));
});

test("1-bit dither: the share of lit cells in an 8x8 block equals the tone in 64ths", () => {
  for (let n = 0; n <= 64; n++) {
    let on = 0;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) on += bit(n / 64, x, y);
    assert.equal(on, n);
  }
  assert.equal(bit(0.5 / 64, 0, 0), false);
  assert.equal(bit(0.51 / 64, 0, 0), true);
});

test("tones: one light fill for all tiles, a darker one only for the odd rotations", () => {
  assert.equal(densityOf({ k: 1 }), DENSITY.odd);
  assert.equal(densityOf({ k: 11 }), DENSITY.odd);
  for (const k of [0, 2, 4, 6, 8, 10]) assert.equal(densityOf({ k }), DENSITY.field);
  assert.ok(DENSITY.odd > DENSITY.field && DENSITY.field > 0);
  // Low contrast: at most 40 % of the cells of a tile are ink.
  assert.ok(DENSITY.odd <= 0.4);
  const t = patch(4);
  const odd = t.filter((x) => x.k % 2).length / t.length;
  assert.ok(odd > 0.09 && odd < 0.13, `odd share ${odd}`);
});

test("calm field: an ellipse through the box, full cut inside, none outside, smooth between", () => {
  const box = [100, 100, 300, 200]; // middle (200, 150), half sizes 100 and 50
  const k = [0.8, 1.6, 0.6];
  assert.ok(Math.abs(calmAt(200, 150, box, k) - 0.4) < 1e-9);
  assert.ok(Math.abs(calmAt(270, 150, box, k) - 0.4) < 1e-9); // d = 0.7
  assert.ok(Math.abs(calmAt(200, 190, box, k) - 0.4) < 1e-9); // d = 0.8
  assert.ok(Math.abs(calmAt(360, 150, box, k) - 1) < 1e-9); // d = 1.6
  assert.ok(Math.abs(calmAt(200, 250, box, k) - 1) < 1e-9); // d = 2
  assert.ok(Math.abs(calmAt(320, 150, box, k) - 0.7) < 1e-9); // d = 1.2, halfway
  assert.ok(Math.abs(calmAt(200, 90, box, k) - 0.7) < 1e-9); // d = 1.2 along y
  assert.equal(calmAt(0, 0, null, k), 1);
  let prev = 0;
  for (let x = 270; x <= 380; x += 2) {
    const c = calmAt(x, 150, box, k);
    assert.ok(c >= prev);
    prev = c;
  }
});

test("triangulate covers Tile(1,1) exactly with 12 counterclockwise triangles", () => {
  const tri = triangulate(SPECTRE);
  assert.equal(tri.length, 36);
  let sum = 0;
  for (let i = 0; i < tri.length; i += 3) {
    const a = area([SPECTRE[tri[i]], SPECTRE[tri[i + 1]], SPECTRE[tri[i + 2]]]);
    assert.ok(a > 0, "counterclockwise, not degenerate");
    sum += a;
  }
  assert.ok(near(sum, area(SPECTRE), 1e-9));
  // A point inside the tile is in exactly one triangle.
  for (let x = -0.8; x < 3.9; x += 0.137)
    for (let y = -0.8; y < 2.4; y += 0.131) {
      if (!inside([x, y], SPECTRE)) continue;
      let n = 0;
      for (let i = 0; i < tri.length; i += 3)
        if (
          inside(
            [x, y],
            [SPECTRE[tri[i]], SPECTRE[tri[i + 1]], SPECTRE[tri[i + 2]]],
          )
        )
          n++;
      assert.equal(n, 1, `point ${x},${y}`);
    }
  // A square needs two triangles.
  assert.equal(
    triangulate([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]).length,
    6,
  );
});

test("pan snap: whole cells", () => {
  const s = snap([0.1234, -0.0571], 40);
  assert.ok(near(s[0], 5 / 40) && near(s[1], -2 / 40));
  assert.deepEqual(snap([0.3, 0.3], 10), [3 / 10, 3 / 10]);
  assert.deepEqual(snap([0.26, -0.26], 10).map((x) => Math.round(x * 10)), [3, -3]);
});

test("edge quads hold the whole curve: reach is the peak offset", () => {
  assert.ok(near(reach([0.2, 0, 0]), 0.2));
  for (const w of VARIANTS) {
    const r = reach(w, 64);
    for (let t = 0; t <= 1; t += 0.001)
      assert.ok(Math.abs(curve(t, w)) <= r + 0.002);
  }
});

test("tile size: one edge length on all screens, the visible tiles cover the canvas", () => {
  assert.equal(EDGE, 30);
  for (const [w, h] of [[390, 844], [1280, 800], [1920, 1080], [2560, 1440]]) {
    const t = cull(w, h, EDGE);
    // The canvas spans w / EDGE by h / EDGE edge units; the tiles must reach past it.
    const hw = w / EDGE / 2;
    const hh = h / EDGE / 2;
    assert.ok(t.some((x) => x.mx < -hw) && t.some((x) => x.mx > hw), `x cover ${w}`);
    assert.ok(t.some((x) => x.my < -hh) && t.some((x) => x.my > hh), `y cover ${w}`);
    assert.ok(t.every((x) => Math.abs(x.mx) < hw + 7 && Math.abs(x.my) < hh + 6));
  }
});

test("patch4: centred on the mean tile middle, middles agree with the maps, rotation index 0..11", () => {
  const P = patch4();
  assert.equal(P.length, 4401);
  let mx = 0;
  let my = 0;
  for (const t of P) {
    mx += t.mx / P.length;
    my += t.my / P.length;
    // The middle of Tile(1,1) under the map (c, s, x, y) is the stored middle.
    assert.ok(near(t.c * CENTER[0] - t.s * CENTER[1] + t.x, t.mx, 1e-9));
    assert.ok(near(t.s * CENTER[0] + t.c * CENTER[1] + t.y, t.my, 1e-9));
    assert.ok(Number.isInteger(t.k) && t.k >= 0 && t.k < 12, `k ${t.k}`);
    assert.ok(near(Math.cos(Math.atan2(t.s, t.c) - (t.k * Math.PI) / 6), 1, 1e-9));
  }
  assert.ok(near(mx, 0, 1e-9) && near(my, 0, 1e-9));
  // Tiles at every rotation index that the substitution makes, odd ones too.
  assert.ok(P.some((t) => t.k % 2 === 1) && P.some((t) => t.k > 6));
});
