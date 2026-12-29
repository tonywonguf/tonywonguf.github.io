// The small drawing tools of the animal scenes: src/lib/animals/pixel.js, land.js and sprites.js.
import { describe, it, expect } from "vitest";
import { T, TONES, at, cap, curve, dither, grid, limb, line, outline, put, rect, rng, shine, shineOn, sprite, stamp } from "../../src/lib/animals/pixel.js";
import { bark, grass, leaves } from "../../src/lib/animals/land.js";
import * as sprites from "../../src/lib/animals/sprites.js";

/** The surface as rows of text: "." is clear, "#" is the tone t, "?" is a different tone. */
const rows = (g, t = 1) => Array.from({ length: g.h }, (_, y) => [...g.a.subarray(y * g.w, (y + 1) * g.w)].map((v) => (v === 0 ? "." : v === t ? "#" : "?")).join(""));
const count = (g, t) => g.a.reduce((n, v) => n + (t === undefined ? v > 0 : v === t), 0);
const full = (w, h, t = 1) => { const g = grid(w, h); g.a.fill(t); return g; };

describe("tones", () => {
  it("gives each tone its own number from 1, so 0 stays clear", () => {
    expect(TONES.map((n) => T[n])).toEqual(TONES.map((_, i) => i + 1));
  });
});

describe("put and at", () => {
  it("rounds to the nearest cell", () => {
    const g = grid(3, 3);
    put(g, 0.6, 1.4, 7);
    expect(at(g, 1, 1)).toBe(7);
    expect(count(g)).toBe(1);
  });
  it("draws in the corners and never outside, so no line goes around the edge", () => {
    const g = grid(3, 2);
    for (const [x, y] of [[-1, 1], [3, 0], [0, -1], [1, 2], [-1, 0]]) put(g, x, y, 1);
    expect(count(g)).toBe(0);
    for (const [x, y] of [[0, 0], [2, 0], [0, 1], [2, 1]]) put(g, x, y, 1);
    expect(rows(g)).toEqual(["#.#", "#.#"]);
  });
  it("reads clear for each place outside", () => {
    const g = full(3, 2);
    for (const [x, y] of [[-1, 1], [3, 0], [0, -1], [1, 2]]) expect(at(g, x, y)).toBe(0);
    for (const [x, y] of [[0, 0], [2, 0], [0, 1], [2, 1]]) expect(at(g, x, y)).toBe(1);
  });
});

describe("rect", () => {
  it("fills w by h cells", () => {
    const g = grid(5, 4);
    rect(g, 1, 1, 3, 2, 1);
    expect(rows(g)).toEqual([".....", ".###.", ".###.", "....."]);
  });
  it("cuts at each edge", () => {
    const g = grid(3, 3);
    rect(g, -2, -2, 3, 3, 1);
    rect(g, 2, 2, 9, 9, 1);
    expect(rows(g)).toEqual(["#..", "...", "..#"]);
  });
});

describe("shine", () => {
  const lit = (g) => rows(g, T.ray);
  it("lights the right and the lower edge, and fades toward the upper left", () => {
    const g = grid(18, 18);
    rect(g, 1, 1, 16, 16, T.body);
    const before = g.a.slice();
    expect(shine(g)).toBe(g);
    // The rim is solid from the fourth cell on: before it, there is no room behind the edge.
    for (let k = 4; k <= 16; k++) for (const [x, y] of [[16, k], [k, 16]]) expect(at(g, x, y), `${x},${y}`).toBe(T.ray);
    for (let k = 1; k < 4; k++) for (const [x, y] of [[16, k], [k, 16]]) expect(at(g, x, y)).toBe(T.body);
    // Each step in has fewer cells, and from the fifth step on there is none. Eight widths, because
    // one column has only one part of the 8 by 8 dither.
    const share = [0, 1, 2, 3, 4].map((d) => {
      let n = 0;
      for (let w = 40; w < 48; w++) {
        const wide = shine(full(w, 40, T.body));
        for (let y = 8; y < 32; y++) n += at(wide, w - 1 - d, y) === T.ray ? 1 : 0;
      }
      return n / (8 * 24);
    });
    expect(share[0]).toBe(1);
    expect(share[1]).toBeCloseTo(0.55, 1);
    expect(share[2]).toBeCloseTo(0.32, 1);
    expect(share[3]).toBeCloseTo(0.14, 1);
    expect(share[4]).toBe(0);
    for (let y = 0; y <= 12; y++) for (let x = 0; x <= 12; x++) expect(at(g, x, y)).toBe(before[y * 18 + x]);
  });
  it("keeps the shape: no cell appears and none goes", () => {
    const g = grid(20, 20);
    limb(g, 9, 9, 7, 11, 10, 6, [T.shade, T.body]);
    const before = g.a.slice();
    shine(g);
    expect(count(g, T.ray)).toBeGreaterThan(10);
    g.a.forEach((v, i) => expect(v > 0).toBe(before[i] > 0));
  });
  it("a hole in the thing near the edge takes the light away behind it", () => {
    for (const k of [1, 2, 3]) {
      const g = full(12, 12, T.body);
      put(g, 11 - k, 8 - k, 0);
      expect(at(shine(g, 1, 1), 11, 8), `${k} steps in`).toBe(T.body);
    }
  });
  it("side -1 is the mirror picture", () => {
    const [a, b] = [grid(16, 9), grid(16, 9)];
    for (const g of [a, b]) rect(g, 1, 0, 14, 8, T.body);
    shine(a, 1, 1);
    shine(b, -1, 1);
    expect(lit(b)).toEqual(lit(a).map((r) => [...r].reverse().join("")));
    expect(lit(a)[5]).toBe(".?????????????#.");
  });
  it("deep 1 gives only the rim", () => {
    const g = grid(8, 8);
    rect(g, 0, 0, 7, 7, T.g3);
    shine(g, 1, 1);
    expect(lit(g)).toEqual(["???????.", "???????.", "???????.", "??????#.", "??????#.", "??????#.", "???####.", "........"]);
  });
  it("lights the wall of a hole that looks to the lower right, not the hole and not the outer edge", () => {
    const g = grid(20, 20);
    g.a.fill(T.g3);
    rect(g, 8, 8, 6, 6, T.hole);
    shine(g, 1, 1, T.hole);
    expect(count(g, T.hole)).toBe(36);
    // The wall above and the wall on the left, with the corner; no cell on the other two sides.
    for (let k = 8; k < 13; k++) { expect(at(g, k, 7)).toBe(T.ray); expect(at(g, 7, k)).toBe(T.ray); }
    expect(at(g, 7, 7)).toBe(T.ray);
    expect(count(g, T.ray)).toBe(11);
    shine(g, 1, 4, T.hole);
    expect(count(g, T.ray)).toBeGreaterThan(18);
    for (let k = 0; k < 20; k++) for (const [x, y] of [[k, 14], [14, k], [k, 19], [19, k]]) expect(at(g, x, y), `${x},${y}`).toBe(T.g3);
  });
  it("reaches the first and the last column and row of a sprite without a margin", () => {
    const right = shine(full(12, 12, T.body), 1, 1), left = shine(full(12, 12, T.body), -1, 1);
    for (let y = 3; y < 12; y++) { expect(at(right, 11, y)).toBe(T.ray); expect(at(left, 0, y)).toBe(T.ray); }
    for (let x = 0; x < 9; x++) { expect(at(right, x + 3, 11)).toBe(T.ray); expect(at(left, x, 11)).toBe(T.ray); }
  });
  it("shineOn: the edge of the picture is no edge of a thing that goes on there", () => {
    // A trunk that goes through the picture from the top to the bottom.
    const trunk = () => { const g = grid(30, 24); rect(g, 8, 0, 12, 24, T.g3); return g; };
    const cut = shine(trunk()), through = shineOn(trunk());
    const row = (g, y) => Array.from({ length: 30 }, (_, x) => at(g, x, y)).filter((t) => t === T.ray).length;
    expect(row(cut, 23)).toBeGreaterThan(8);
    for (let y = 0; y < 24; y++) { expect(at(through, 19, y), `rim in row ${y}`).toBe(T.ray); expect(row(through, y)).toBeLessThan(5); expect(at(through, 10, y)).toBe(T.g3); }
    // Inside the picture it is the same light, with the same dither.
    for (let y = 4; y < 18; y++) for (let x = 0; x < 30; x++) expect(at(through, x, y)).toBe(at(cut, x, y));
    const g = trunk();
    expect(shineOn(g)).toBe(g);
    const right = grid(24, 30);
    rect(right, 0, 8, 24, 12, T.g3);
    shineOn(right);
    for (let x = 0; x < 24; x++) { expect(at(right, x, 19)).toBe(T.ray); expect(at(right, x, 9)).toBe(T.g3); }
    // The bar goes on to the right, so its last columns are not lit from the side.
    for (let y = 8; y < 15; y++) for (let x = 0; x < 24; x++) expect(at(right, x, y), `${x},${y}`).toBe(T.g3);
  });
  it("leaves thin parts, eyes and white marks alone", () => {
    const wire = grid(12, 12);
    line(wire, 0, 0, 11, 11, T.g4);
    rect(wire, 0, 9, 12, 3, T.g4);
    shine(wire);
    for (let x = 0; x < 11; x++) if (x !== 11) expect([T.g4, T.ray]).toContain(at(wire, x, 11));
    const thin = grid(12, 3);
    thin.a.fill(T.g4);
    expect(count(shine(thin), T.ray)).toBe(0);
    for (const t of [T.ink, T.light]) {
      const g = full(9, 9, T.body);
      rect(g, 6, 6, 3, 3, t);
      shine(g);
      expect(count(g, t)).toBe(9);
    }
  });
});

describe("line", () => {
  it.each([
    ["to the right", [0, 1, 4, 1], [".....", "#####", ".....", ".....", "....."]],
    ["to the left", [4, 1, 0, 1], [".....", "#####", ".....", ".....", "....."]],
    ["down", [2, 0, 2, 4], ["..#..", "..#..", "..#..", "..#..", "..#.."]],
    ["up", [2, 4, 2, 0], ["..#..", "..#..", "..#..", "..#..", "..#.."]],
    ["on a slope", [0, 0, 4, 4], ["#....", ".#...", "..#..", "...#.", "....#"]],
    ["on a slope back", [4, 0, 0, 4], ["....#", "...#.", "..#..", ".#...", "#...."]],
    ["to the same place", [3, 3, 3, 3], [".....", ".....", ".....", "...#.", "....."]],
  ])("goes %s with both ends in it", (_, p, want) => {
    const g = grid(5, 5);
    line(g, ...p, 1);
    expect(rows(g)).toEqual(want);
  });
  it("has one cell in each column on a flat slope, and one in each row on a steep one", () => {
    const flat = grid(9, 4), steep = grid(4, 9);
    line(flat, 0, 0, 8, 3, 1);
    line(steep, 0, 0, 3, 8, 1);
    expect(count(flat)).toBe(9);
    expect(count(steep)).toBe(9);
    // The two are the same line, turned over.
    for (let y = 0; y < 4; y++) for (let x = 0; x < 9; x++) expect(at(flat, x, y)).toBe(at(steep, y, x));
  });
  it("draws one cell of n for a dotted thread", () => {
    const g = grid(7, 1);
    line(g, 0, 0, 6, 0, 1, 3);
    expect(rows(g)).toEqual(["#..#..#"]);
  });
});

describe("curve", () => {
  it("goes from end to end and bends to the control point, but does not get to it", () => {
    const g = grid(21, 21);
    curve(g, 0, 0, 10, 20, 20, 0, 1);
    expect(at(g, 0, 0)).toBe(1);
    expect(at(g, 20, 0)).toBe(1);
    expect(at(g, 10, 10)).toBe(1); // half of the way to the control point
    expect(at(g, 10, 20)).toBe(0);
    for (let x = 0; x < 21; x++) expect(rows(g).some((r) => r[x] === "#"), `column ${x}`).toBe(true);
  });
  it("bends the same on both sides, to one cell", () => {
    const g = grid(21, 21);
    curve(g, 0, 0, 10, 20, 20, 0, 1);
    const low = (x) => rows(g).findLastIndex((r) => r[x] === "#");
    for (let x = 0; x < 10; x++) expect(Math.abs(low(x) - low(20 - x)), `column ${x}`).toBeLessThanOrEqual(1);
  });
  it("is a straight line when the control point is on it", () => {
    const g = grid(13, 3), l = grid(13, 3);
    curve(g, 0, 1, 6, 1, 12, 1, 1);
    line(l, 0, 1, 12, 1, 1);
    expect(rows(g)).toEqual(rows(l));
  });
  it("keeps the dots of a dotted thread", () => {
    const g = grid(25, 1), all = grid(25, 1);
    curve(g, 0, 0, 12, 0, 24, 0, 1, 2);
    curve(all, 0, 0, 12, 0, 24, 0, 1);
    expect(count(all)).toBe(25);
    expect(count(g)).toBeLessThan(18);
  });
});

describe("limb", () => {
  const disc = (r, ramp = [1]) => { const g = grid(21, 21); limb(g, 10, 10, r, 10, 10, r, ramp); return g; };
  it("is a disc when both ends are one place", () => {
    const g = disc(6);
    for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) expect(at(g, x, y), `${x},${y}`).toBe(Math.hypot(x - 10, y - 10) <= 6 ? 1 : 0);
  });
  it("is as wide as the radius at each end", () => {
    const g = grid(40, 21);
    limb(g, 10, 10, 6, 30, 10, 2, [1]);
    const high = (x) => rows(g).filter((r) => r[x] === "#").length;
    expect(high(10)).toBe(13);
    expect(high(20)).toBe(9);
    expect(high(30)).toBe(5);
    expect([at(g, 4, 10), at(g, 3, 10), at(g, 32, 10), at(g, 33, 10)]).toEqual([1, 0, 1, 0]);
  });
  it("is lit from the upper left: the ramp goes from the dark side to the lit side", () => {
    const g = disc(8, [2, 3, 4, 5]);
    expect(at(g, 7, 3)).toBeGreaterThan(at(g, 13, 17));
    expect(at(g, 7, 3)).toBe(5);
    expect(at(g, 13, 17)).toBe(2);
    const seen = new Set(g.a);
    expect([...seen].sort()).toEqual([0, 2, 3, 4, 5]);
  });
  it("puts no dither between two tones when soft is 0", () => {
    const g = grid(21, 21);
    limb(g, 10, 10, 8, 10, 10, 8, [2, 5], 0);
    // Down one column the tone changes one time, from lit to dark.
    const col = rows(g, 5).map((r) => r[10]).filter((c) => c !== ".").join("");
    expect(col).toMatch(/^#+\?+$/);
  });
});

describe("sprite and stamp", () => {
  it("reads the rows, and each short row gets clear cells at its end", () => {
    const s = sprite(`
      .k5
      k
      zkp
    `);
    expect([s.w, s.h]).toEqual([3, 3]);
    expect([...s.a]).toEqual([0, T.ink, T.g5, T.ink, 0, 0, 0, T.ink, T.paper]);
  });
  it("mirrors the left half, with one middle column", () => {
    const s = sprite("ksb", { mirror: true });
    expect([...s.a]).toEqual([T.ink, T.shade, T.body, T.shade, T.ink]);
  });
  const arrow = sprite(`
    k..
    kk.
    kkk
  `);
  it("copies the drawn cells only", () => {
    const g = full(4, 3, 9);
    stamp(g, arrow, 1, 0);
    expect(rows(g, 1)).toEqual(["?#??", "?##?", "?###"]);
  });
  it("flips left to right", () => {
    const g = grid(3, 3);
    stamp(g, arrow, 0, 0, { flip: true });
    expect(rows(g)).toEqual(["..#", ".##", "###"]);
  });
  it("cuts at each edge, and rounds its place", () => {
    const g = grid(3, 3);
    stamp(g, arrow, -1.2, 0.6);
    expect(rows(g)).toEqual(["...", "...", "#.."]);
    const e = grid(3, 3);
    stamp(e, arrow, 2, -2);
    expect(rows(e)).toEqual(["..#", "...", "..."]);
  });
  it("hides the rows from clipY on and those above clipTop", () => {
    const g = grid(3, 3);
    stamp(g, arrow, 0, 0, { clipY: 2, clipTop: 1 });
    expect(rows(g)).toEqual(["...", "##.", "..."]);
  });
});

describe("outline", () => {
  it("goes around a shape on four sides, not on the corners, and keeps the shape", () => {
    const g = grid(5, 5);
    put(g, 2, 2, 9);
    expect(rows(outline(g))).toEqual([".....", "..#..", ".#?#.", "..#..", "....."]);
  });
  it("does not go around the edge of the surface", () => {
    const g = grid(4, 3);
    put(g, 0, 1, 9);
    put(g, 3, 0, 9);
    expect(rows(outline(g))).toEqual(["#.#?", "?#.#", "#..."]);
  });
  it("takes a different tone", () => {
    const g = grid(3, 1);
    put(g, 1, 0, 9);
    outline(g, 4);
    expect([...g.a]).toEqual([4, 9, 4]);
  });
});

describe("cap", () => {
  it("covers each upper edge up to n cells deep, and nothing else", () => {
    const g = grid(16, 12);
    rect(g, 0, 3, 16, 7, 9);
    cap(g, 3, 1);
    for (let x = 0; x < 16; x++) {
      const col = rows(g).map((r) => r[x]).join("");
      expect(col).toMatch(/^\.{3}#{2,3}\?{4,5}\.{2}$/);
    }
    // The lower side of the cap is not one straight line.
    expect(new Set([...rows(g)[5]])).toEqual(new Set(["#", "?"]));
  });
  it("covers a second shape below the first in the same column", () => {
    const g = grid(1, 12);
    rect(g, 0, 1, 1, 4, 9);
    rect(g, 0, 7, 1, 4, 9);
    cap(g, 1, 1);
    expect(rows(g).join("").replace(/\?/g, "9")).toMatch(/^\.[#9]999\.\.[#9]999\.$/);
  });
  it("stays inside a thin shape", () => {
    const g = grid(8, 4);
    rect(g, 0, 1, 8, 1, 9);
    cap(g, 3, 1);
    expect(rows(g)).toEqual(["........", "########", "........", "........"]);
  });
  it("does not start at or below the limit", () => {
    const g = full(4, 6, 9), low = grid(4, 6);
    rect(low, 0, 3, 4, 3, 9);
    cap(g, 2, 1, 3);
    cap(low, 2, 1, 3);
    expect(count(g, 1)).toBeGreaterThan(3);
    expect(count(low, 1)).toBe(0);
  });
});

describe("dither", () => {
  const part = (d) => { const g = grid(16, 16); dither(g, 0, 0, 16, 16, 1, () => d); return count(g) / 256; };
  it("fills as much of the area as the density says", () => {
    expect(part(0)).toBe(0);
    expect(part(0.25)).toBeCloseTo(0.25, 2);
    expect(part(0.5)).toBeCloseTo(0.5, 2);
    expect(part(1)).toBe(1);
  });
  it("stays in its area and on the surface, and gives the place to the density", () => {
    const g = grid(5, 4), seen = [];
    dither(g, 1, 1, 2, 2, 1, (x, y) => { seen.push([x, y]); return 1; });
    expect(rows(g)).toEqual([".....", ".##..", ".##..", "....."]);
    expect(seen).toEqual([[1, 1], [2, 1], [1, 2], [2, 2]]);
    const e = grid(3, 3);
    dither(e, -5, -5, 6, 6, 1, () => 1);
    dither(e, 2, 2, 9, 9, 1, () => 1);
    expect(rows(e)).toEqual(["#..", "...", "..#"]);
  });
});

describe("rng", () => {
  const take = (seed, n = 400) => { const r = rng(seed); return Array.from({ length: n }, r); };
  it("gives the same numbers for the same seed and other numbers for another", () => {
    expect(take(5)).toEqual(take(5));
    expect(take(5)).not.toEqual(take(6));
  });
  it("gives numbers from 0 to 1, spread over all of it, also for the seed 0", () => {
    for (const seed of [0, 1, 77]) {
      const v = take(seed);
      expect(Math.min(...v)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...v)).toBeLessThan(1);
      for (let k = 0; k < 4; k++) expect(v.filter((x) => Math.floor(x * 4) === k).length, `seed ${seed}, part ${k}`).toBeGreaterThan(60);
    }
  });
});

describe("land", () => {
  const box = (g) => {
    let l = g.w, r = -1, t = g.h, b = -1;
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (at(g, x, y)) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
    return { l, r, t, b };
  };
  it("leaves: a bunch lies around its place, wider than high, with a dark lower side", () => {
    const g = grid(80, 60);
    leaves(g, [[40, 30, 10]], 3);
    const { l, r, t, b } = box(g);
    expect(r - l).toBeGreaterThan(b - t);
    expect(l).toBeGreaterThan(40 - 10 * 1.5 - 9);
    expect(r).toBeLessThan(40 + 10 * 1.5 + 9);
    expect(t).toBeGreaterThan(30 - 10 * 0.7 - 9);
    expect(b).toBeLessThan(30 + 10 * 0.7 + 9);
    const lit = (y0, y1) => { let n = 0, all = 0; for (let y = y0; y < y1; y++) for (let x = 0; x < 80; x++) { const v = at(g, x, y); if (v > T.ink) all++; if (v === T.g5 || v === T.snow) n++; } return n / all; };
    expect(lit(t, 30)).toBeGreaterThan(lit(33, b) + 0.15);
  });
  it("leaves: an ink line goes around, and a later bunch lies over an earlier one", () => {
    const one = grid(80, 60), two = grid(80, 60);
    leaves(one, [[30, 30, 9]], 3);
    leaves(two, [[30, 30, 9], [44, 30, 9]], 3);
    expect(count(one, T.ink)).toBeGreaterThan(20);
    expect(count(two)).toBeGreaterThan(count(one));
    // The first bunch is the same where the second one does not lie.
    for (let y = 0; y < 60; y++) for (let x = 0; x < 20; x++) expect(at(two, x, y)).toBe(at(one, x, y));
  });
  it("leaves: the same seed gives the same bunch", () => {
    const draw = (seed) => { const g = grid(60, 50); leaves(g, [[30, 25, 8]], seed); return [...g.a]; };
    expect(draw(3)).toEqual(draw(3));
    expect(draw(3)).not.toEqual(draw(4));
  });
  it("bark: grooves are in the wood only, away from its upper and lower edge", () => {
    const g = grid(60, 60);
    rect(g, 10, 5, 12, 50, T.g3); // a trunk
    rect(g, 30, 30, 28, 9, T.g3); // a branch
    const before = g.a.slice();
    bark(g, 5);
    let n = 0;
    for (let i = 0; i < g.a.length; i++) {
      if (!before[i]) expect(g.a[i]).toBe(0);
      if (g.a[i] !== before[i]) { n++; expect([T.g1, T.g4]).toContain(g.a[i]); }
    }
    expect(n).toBeGreaterThan(10);
    for (let x = 0; x < 60; x++) for (const y of [5, 6, 53, 54, ...(x > 29 ? [30, 31, 37, 38] : [])]) expect(at(g, x, y)).toBe(before[y * 60 + x]);
  });
  it("bark: the grooves of a trunk go down, those of a branch go along it", () => {
    const run = (w, h) => {
      const g = grid(80, 80);
      rect(g, 40 - w / 2, 40 - h / 2, w, h, T.g3);
      bark(g, 5);
      let down = 0, along = 0;
      for (let y = 0; y < 80; y++) for (let x = 0; x < 80; x++) if (at(g, x, y) === T.g1) { if (at(g, x, y + 1) === T.g1) down++; if (at(g, x + 1, y) === T.g1) along++; }
      return { down, along };
    };
    const trunk = run(30, 76), branch = run(76, 12);
    expect(trunk.down).toBeGreaterThan(trunk.along * 2);
    expect(branch.along).toBeGreaterThan(branch.down * 2);
  });
  it("grass: blades of 2 to 4 cells stand on the ground between the two ends", () => {
    const g = grid(60, 30);
    grass(g, (x) => (x < 30 ? 20 : 25), 10, 50, 5, 1);
    const cols = Array.from({ length: 60 }, (_, x) => rows(g).map((r) => r[x]).join(""));
    const blades = cols.filter((c, x) => c[x < 30 ? 20 : 25] === "#").length;
    expect(blades).toBeGreaterThan(6);
    expect(blades).toBeLessThan(21);
    for (let x = 0; x < 60; x++) {
      if (x < 9 || x > 50) expect(cols[x]).not.toContain("#");
      const y0 = x < 29 ? 20 : x > 31 ? 25 : null;
      if (y0) { expect(cols[x].slice(y0 + 1)).not.toContain("#"); expect(cols[x].slice(0, y0 - 3)).not.toContain("#"); }
    }
    expect(rows(g).slice(0, 20).join("")).toContain("#");
  });
  it("grass: takes the lit land tone when no tone is given", () => {
    const g = grid(20, 10);
    grass(g, () => 8, 0, 20, 5);
    expect(new Set(g.a)).toEqual(new Set([0, T.g5]));
  });
});

describe("sprites", () => {
  const all = Object.entries(sprites);
  it.each(all)("%s: has known tones only, and stands on its lowest row", (_, s) => {
    expect(Math.max(...s.a)).toBeLessThanOrEqual(TONES.length);
    const row = (y) => Array.from({ length: s.w }, (_, x) => at(s, x, y));
    for (const [name, v] of [["top", row(0)], ["bottom", row(s.h - 1)]]) expect(v.some(Boolean), name).toBe(true);
  });
  it.each(["SPIDER_ABDOMEN", "SPIDER_HEAD", "MARMOT", "MARMOT_WHISTLE", "SAOLA_FRONT"])("%s: looks to the front, so both halves are the same", (n) => {
    const s = sprites[n];
    expect(s.w % 2).toBe(1);
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) expect(at(s, x, y)).toBe(at(s, s.w - 1 - x, y));
  });
  it("a marmot that whistles is as wide as one that rests, so it does not jump", () => {
    expect(sprites.MARMOT_WHISTLE.w).toBe(sprites.MARMOT.w);
    expect(sprites.MARMOT_WHISTLE.h).toBeGreaterThanOrEqual(sprites.MARMOT.h);
    // The open mouth is the only part with the signal tone.
    expect(count(sprites.MARMOT_WHISTLE, T.mark)).toBeGreaterThan(0);
    expect(count(sprites.MARMOT, T.mark)).toBe(0);
  });
});
