// Component tests of the Spectre generator, the morph and the dither map.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as S from "../src/spectre/spectre.mjs";
import { area, cover, crossings, inside } from "./spectre-geom.mjs";

const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
const key = (p) => `${Math.round(p[0] * 1e5)},${Math.round(p[1] * 1e5)}`;

test("Tile(1,1) has 14 unit edges and the area of the reference shape", () => {
  assert.equal(S.SPECTRE.length, 14);
  for (let i = 0; i < 14; i++) {
    const a = S.SPECTRE[i];
    const b = S.SPECTRE[(i + 1) % 14];
    assert.ok(
      near(Math.hypot(b[0] - a[0], b[1] - a[1]), 1, 1e-12),
      `edge ${i}`,
    );
  }
  // The area of Tile(1,1) with unit edges is 3 + 3 sqrt(3).
  assert.ok(near(area(S.SPECTRE), 3 + 3 * Math.sqrt(3), 1e-12));
});

test("tile counts follow the substitution: 1, 9, 71, 559, 4401 and grow by 4 + sqrt(15)", () => {
  const counts = [0, 1, 2, 3, 4].map((l) => S.tiles(l).length);
  assert.deepEqual(counts, [1, 9, 71, 559, 4401]);
  // The Perron eigenvalue of the Spectre substitution is 4 + sqrt(15) (Smith et al. 2023).
  assert.ok(near(counts[4] / counts[3], 4 + Math.sqrt(15), 2e-3));
});

test("the Gamma (Mystic) supertile at level 0 is two Spectres; other types are one", () => {
  assert.equal(S.tiles(0, "Gamma").length, 2);
  for (const l of S.LABELS.filter((x) => x !== "Gamma"))
    assert.equal(S.tiles(0, l).length, 1);
  assert.equal(S.tiles(1, "Gamma").length, 8);
});

test("every tile has the same hand (det +1) at every level, and rotations are multiples of 30 deg", () => {
  for (const l of [1, 2, 3, 4]) {
    for (const { M } of S.tiles(l)) {
      assert.ok(near(S.det(M), 1, 1e-6), `level ${l} det ${S.det(M)}`);
      const a = (Math.atan2(M[3], M[0]) * 6) / Math.PI;
      assert.ok(near(a, Math.round(a), 1e-6), `angle ${a}`);
    }
  }
});

test("without the normalising mirror, odd levels are the mirror image (the raw maps)", () => {
  // tiles() flips odd levels; undo it and every det is -1.
  for (const { M } of S.tiles(3))
    assert.ok(near(S.det(S.mul([-1, 0, 0, 0, 1, 0], M)), -1, 1e-6));
});

test("level 3 patch: edge to edge, each edge shared by at most two tiles in opposite directions", () => {
  const T = S.tiles(3).map(({ M }) => S.corners(M));
  const edges = new Map();
  for (const P of T) {
    assert.ok(area(P) > 0, "all tiles wind the same way");
    for (let i = 0; i < 14; i++) {
      const k = key(P[i]) + ">" + key(P[(i + 1) % 14]);
      assert.ok(
        !edges.has(k),
        "no edge twice in the same direction (no overlap)",
      );
      edges.set(k, 1);
    }
  }
  let shared = 0;
  for (const k of edges.keys()) {
    const [a, b] = k.split(">");
    if (edges.has(b + ">" + a)) shared++;
  }
  // Most edges are inner edges; the rest are the patch boundary.
  assert.ok(shared / edges.size > 0.8, `shared ${shared} of ${edges.size}`);
});

test("level 4 patch: no gaps and no overlaps (every sample point inside exactly one tile)", () => {
  const T = S.tiles(4).map(({ M }) => S.corners(M));
  let cx = 0;
  let cy = 0;
  for (const P of T) {
    cx += P[0][0] / T.length;
    cy += P[0][1] / T.length;
  }
  const hist = cover(T, [cx - 20, cy - 20, cx + 20, cy + 20], 0.193);
  assert.deepEqual(Object.keys(hist), ["1"]);
  assert.equal(crossings(T), 0);
});

test("curved tiles: no gaps, no overlaps and no crossing edges along the whole morph cycle", () => {
  const M3 = S.tiles(2).map((t) => t.M);
  for (let p = 0; p < 1; p += 1 / 32) {
    const w = S.morph(p);
    const P = M3.map((M) => S.outline(M, w, 16));
    assert.equal(crossings(P), 0, `phase ${p}`);
  }
  const P = S.tiles(3).map(({ M }) => S.outline(M, S.morph(0.3), 12));
  let cx = 0;
  let cy = 0;
  for (const Q of P) {
    cx += Q[0][0] / P.length;
    cy += Q[0][1] / P.length;
  }
  assert.deepEqual(
    Object.keys(cover(P, [cx - 6, cy - 6, cx + 6, cy + 6], 0.09)),
    ["1"],
  );
});

test("every variant keeps a margin of 2x to the first edge crossing", () => {
  const M2 = S.tiles(2).map((t) => t.M);
  for (const v of S.VARIANTS) {
    const w = v.map((x) => x * 2);
    assert.equal(
      crossings(M2.map((M) => S.outline(M, w, 24))),
      0,
      `variant ${v}`,
    );
  }
});

test("a mirror tile does not fit: its edges miss the neighbour's curve", () => {
  const w = S.VARIANTS[0];
  const [A] = S.tiles(1).map((t) => t.M);
  const a = S.outline(A, w, 8);
  const mirror = S.mul(A, [1, 0, 0, 0, -1, 1]);
  const m = S.outline(mirror, w, 8);
  // Both outlines share the corners of edge 13 (from corner 13 to corner 0)... check a mid
  // sample instead: the straight shapes have the same corner set but the curve flips.
  const sa = new Set(a.map(key));
  const shared = m.filter((p) => sa.has(key(p))).length;
  assert.ok(shared < 14 + 1, `mirror shares only corners, got ${shared}`);
  // With a straight edge (Tile(1,1)) the mirror would share whole edges.
  const s0 = new Set(S.outline(A, [0, 0, 0], 8).map(key));
  assert.ok(
    S.outline(mirror, [0, 0, 0], 8).filter((p) => s0.has(key(p))).length >
      shared,
  );
});

test("curve is odd about the edge midpoint and zero at the corners", () => {
  for (const w of [...S.VARIANTS, [0.3, -0.1, 0.05]])
    for (let t = 0; t <= 1; t += 0.05) {
      assert.ok(near(S.curve(t, w), -S.curve(1 - t, w), 1e-12));
      assert.ok(near(S.curve(0, w), 0, 1e-12) && near(S.curve(1, w), 0, 1e-12));
    }
  assert.ok(near(S.curve(0.25, [0.2, 0, 0]), 0.2));
  assert.ok(near(S.curve(0.125, [0, 0.2, 0]), 0.2));
  assert.ok(near(S.curve(1 / 12, [0, 0, 0.2]), 0.2));
});

test("morph visits every variant, is periodic and continuous, and never goes straight", () => {
  const n = S.VARIANTS.length;
  S.VARIANTS.forEach((v, i) =>
    assert.deepEqual(
      S.morph(i / n).map((x) => +x.toFixed(12)),
      v,
    ),
  );
  assert.deepEqual(S.morph(0.37), S.morph(1.37));
  assert.deepEqual(
    S.morph(-0.63).map((x) => +x.toFixed(9)),
    S.morph(0.37).map((x) => +x.toFixed(9)),
  );
  let prev = S.morph(0);
  for (let p = 0.001; p <= 1; p += 0.001) {
    const w = S.morph(p);
    for (let q = 0; q < 3; q++)
      assert.ok(Math.abs(w[q] - prev[q]) < 0.002, `jump at ${p}`);
    // The curve height at its peak stays well above zero: never Tile(1,1).
    let peak = 0;
    for (let t = 0; t < 0.5; t += 0.01)
      peak = Math.max(peak, Math.abs(S.curve(t, w)));
    assert.ok(peak > 0.08, `peak ${peak} at ${p}`);
    prev = w;
  }
});

test("morph halfway between two variants is their mean (smooth step is symmetric)", () => {
  const n = S.VARIANTS.length;
  const w = S.morph(0.5 / n);
  w.forEach((x, q) =>
    assert.ok(near(x, (S.VARIANTS[0][q] + S.VARIANTS[1][q]) / 2, 1e-12)),
  );
  // A quarter of the way: the smoother step gives 0.103515625.
  const u = S.morph(0.25 / n);
  assert.ok(
    near(
      u[0],
      S.VARIANTS[0][0] + (S.VARIANTS[1][0] - S.VARIANTS[0][0]) * 0.103515625,
      1e-12,
    ),
  );
});

test("progress rests at each variant: almost no change in the first 5 s of a 300 s cycle", () => {
  assert.equal(S.progress(0), 0);
  assert.ok(S.progress(5 / 300) < 0.004);
  assert.ok(near(S.progress(0.125), 0.5));
  assert.ok(near(S.progress(0.25), 1));
  assert.ok(near(S.progress(-0.75), 1));
});

test("pan is a closed loop that starts at the origin and stays small", () => {
  assert.deepEqual(
    S.pan(0).map((x) => +x.toFixed(12)),
    [0, 0],
  );
  const e = S.pan(1);
  assert.ok(near(e[0], 0) && near(e[1], 0));
  for (let p = 0; p < 1; p += 0.01) {
    const [x, y] = S.pan(p);
    assert.ok(x <= 1e-12 && x >= -3.2 - 1e-9 && Math.abs(y) <= 1 + 1e-9);
  }
  const h = S.pan(0.5);
  assert.ok(near(h[0], -3.2) && near(h[1], 0, 1e-9));
  const q = S.pan(0.25);
  assert.ok(near(q[0], -1.6) && near(q[1], 1));
});

test("patch: centred, box culled, rotation index and groups", () => {
  const all = S.patch(3);
  assert.equal(all.length, 559);
  const box = [-6, -4, 6, 4];
  const some = S.patch(3, box);
  assert.ok(some.length > 5 && some.length < all.length);
  for (const t of some) {
    assert.ok(Number.isInteger(t.k) && t.k >= 0 && t.k < 12);
    assert.ok(near(Math.hypot(t.c, t.s), 1, 1e-9));
    const cx = t.c * S.CENTER[0] - t.s * S.CENTER[1] + t.x;
    const cy = t.s * S.CENTER[0] + t.c * S.CENTER[1] + t.y;
    assert.ok(cx >= box[0] && cx <= box[2] && cy >= box[1] && cy <= box[3]);
    assert.ok(near(Math.cos(Math.atan2(t.s, t.c) - (t.k * Math.PI) / 6), 1, 1e-9));
  }
  // The mean tile middle of the full patch is the origin.
  let mx = 0;
  for (const t of all)
    mx += (t.c * S.CENTER[0] - t.s * S.CENTER[1] + t.x) / all.length;
  assert.ok(near(mx, 0, 1e-9));
  // Groups: level-1 supertiles hold 8 or 9 Spectres (7 or 8 slots, the Mystic counts 2).
  const g1 = new Map();
  for (const t of all) g1.set(t.g1, (g1.get(t.g1) || 0) + 1);
  for (const n of g1.values()) assert.ok(n >= 8 && n <= 9, `group size ${n}`);
  assert.equal(new Set(all.map((t) => t.g2)).size, 8);
});

test("inside() helper agrees with the shader rule on a unit square", () => {
  const sq = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  assert.ok(inside([0.5, 0.5], sq));
  assert.ok(!inside([1.5, 0.5], sq));
});

test("CENTER is the mean of the 14 corners and is inside Tile(1,1)", () => {
  const m = S.SPECTRE.reduce((a, p) => [a[0] + p[0] / 14, a[1] + p[1] / 14], [0, 0]);
  assert.ok(near(S.CENTER[0], m[0], 1e-12) && near(S.CENTER[1], m[1], 1e-12));
  assert.ok(S.CENTER[0] > 1 && S.CENTER[1] > 0.5);
  assert.ok(inside(S.CENTER, S.SPECTRE));
});

test("outline: n samples per edge, the corner first, 14 n points", () => {
  for (const n of [1, 4, 12]) {
    const o = S.outline(S.IDENT, S.VARIANTS[0], n);
    assert.equal(o.length, 14 * n);
    for (let i = 0; i < 14; i++) assert.deepEqual(o[i * n].map((x) => +x.toFixed(12)), S.SPECTRE[i].map((x) => +x.toFixed(12)));
  }
});
