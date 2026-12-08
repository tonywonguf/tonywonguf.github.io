import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { bayer8, threshold } from "../../src/lib/dither.js";
import { outline, earClip, template, CURVE } from "../../src/lib/template.js";
import { fieldLayout, toScreen, toUnits, inBox, zones, zoneStrength, quilt, shade, smooth, CELL, SIGNAL, INK, SHINE, MIN_REGION, TILE_R, fruitCode, overlay, FRUITS } from "../../src/lib/fieldlayout.js";
import { tilePolys, idMap, playStill, stillMask } from "../../src/lib/stillframe.js";
import { decodeTiles, buildGraph } from "../../src/lib/graph.js";
import { SPECTRE } from "../../src/lib/spectre.js";
import { visualPoints, PLATE_H, KINDS, WINDOW, isTone, TONE_LO, TONE_HI } from "../../src/lib/visuals.js";
import { HEAD_SCRIPT, headScript } from "../../src/lib/headscript.js";
import { CHOICES, nextChoice, readChoice, seasonOf, pickLabel } from "../../src/lib/seasonpick.js";
import { seasonFor, resolveMode } from "../../src/lib/season.js";
import site from "../../src/content/site.json";
import { stripPhone, PHONE } from "../../src/lib/privacy.js";

const field = JSON.parse(readFileSync(new URL("../../public/field.json", import.meta.url)));
const tiles = decodeTiles(field.tiles);

describe("Bayer 8x8", () => {
  it("is a permutation of 0..63 with the classic first rows", () => {
    const all = [];
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) all.push(bayer8(x, y));
    expect([...all].sort((a, b) => a - b)).toEqual([...Array(64).keys()]);
    expect(all.slice(0, 8)).toEqual([0, 32, 8, 40, 2, 34, 10, 42]);
    expect(all.slice(8, 16)).toEqual([48, 16, 56, 24, 50, 18, 58, 26]);
    expect(all.slice(16, 24)).toEqual([12, 44, 4, 36, 14, 46, 6, 38]);
  });
  it("repeats every 8 pixels and thresholds sit inside (0, 1)", () => {
    expect(bayer8(9, 10)).toBe(bayer8(1, 2));
    expect(threshold(0, 0)).toBeCloseTo(0.5 / 64);
    expect(threshold(7, 7)).toBeLessThan(1);
    expect(threshold(1, 0)).toBeCloseTo(32.5 / 64);
  });
});

describe("tile template", () => {
  const polyArea = (P) => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  it("ear clipping covers the outline area exactly", () => {
    for (const c of [0, CURVE]) {
      const P = outline(c);
      const tri = earClip(P);
      let sum = 0;
      for (let i = 0; i < tri.length; i += 6) sum += Math.abs((tri[i + 2] - tri[i]) * (tri[i + 5] - tri[i + 1]) - (tri[i + 4] - tri[i]) * (tri[i + 3] - tri[i + 1])) / 2;
      expect(sum).toBeCloseTo(Math.abs(polyArea(P)), 6);
      expect(tri.length / 6).toBe(P.length - 2);
    }
  });
  it("curved edges keep the area (point-symmetric curve) and start at the corners", () => {
    expect(Math.abs(polyArea(outline(CURVE)))).toBeCloseTo(3 + 3 * Math.sqrt(3), 6);
    const P = outline(CURVE, 6);
    expect(P.length).toBe(84);
    expect(P[0]).toEqual(SPECTRE[0]);
    expect(P[6][0]).toBeCloseTo(SPECTRE[1][0], 12);
    expect(P[3][1]).toBeCloseTo(SPECTRE[0][1], 12); // midpoint of a curved edge is on the chord
    expect(Math.abs(P[1][1] - 0)).toBeGreaterThan(0.03); // the curve leaves the chord
    expect(Math.abs(P[1][1] - 0)).toBeLessThan(0.06); // but only a little: the edges stay crisp
  });
  it("works with a clockwise polygon and a square", () => {
    const sq = [[0, 0], [0, 1], [1, 1], [1, 0]];
    const t = earClip(sq);
    expect(t.length).toBe(12);
    expect(template().length).toBe(82 * 6);
  });
});

describe("field layout", () => {
  const D = fieldLayout(1440, 900, 700, 0);
  const P = fieldLayout(390, 844, 1100, 600);
  it("desktop and phone scales: small tiles, so the route search is visible", () => {
    expect(D.phone).toBe(false);
    // Pass 5: tiles about 0.6 times the pass-4 size (22.5 -> 13.5 at 1440 px).
    expect(D.e).toBe(1440 / 107);
    expect(D.e).toBeLessThan(22.5 * 0.62);
    expect(fieldLayout(4000, 2000, 900, 0).e).toBe(16);
    expect(fieldLayout(800, 600, 500, 0).e).toBe(11);
    expect(P.phone).toBe(true);
    expect(P.e).toBe(8);
    expect(fieldLayout(719, 600, 500, 0).phone).toBe(true);
    expect(fieldLayout(720, 600, 500, 0).phone).toBe(false);
    expect(D.cw).toBe(480);
    expect(D.ch).toBe(300);
    expect(fieldLayout(391, 845, 0, 0).cw).toBe(131);
    expect(CELL).toBe(3);
    expect(MIN_REGION).toBe(14);
  });
  it("units and screen round trip; the origin sits right of centre", () => {
    const u = toUnits(D, [300, 200]);
    const s = toScreen(D, u);
    expect(s[0]).toBeCloseTo(300);
    expect(s[1]).toBeCloseTo(200);
    expect(toScreen(D, [0, 0])[0]).toBeCloseTo(1440 * 0.64);
    expect(toScreen(D, [0, 0])[1]).toBeCloseTo(900 * 0.42);
    expect(toScreen(P, [0, 0])[0]).toBeCloseTo(195);
    expect(toScreen(P, [0, 0])[1]).toBeCloseTo(844 * 0.3);
  });
  it("desktop snake box: right of the text, below the top bar, above the note", () => {
    const B = fieldLayout(1440, 900, 760, 0, { textRight: 700, navBottom: 80, note: [1040, 630, 1330, 700] });
    // Two edge units right of the text, four below the top bar, one above the note.
    const e = 1440 / 107;
    expect(B.box).toEqual([700 + 2 * e, 80 + 4 * e, 1440 - 16, 630 - e - 16]);
    expect(inBox(B, toUnits(B, [1100, 300]))).toBe(true);
    expect(inBox(B, toUnits(B, [725, 300]))).toBe(false); // left edge 727
    expect(inBox(B, toUnits(B, [729, 300]))).toBe(true);
    expect(inBox(B, toUnits(B, [1100, 132]))).toBe(false); // top edge 134
    expect(inBox(B, toUnits(B, [1100, 136]))).toBe(true);
    expect(inBox(B, toUnits(B, [1100, 601]))).toBe(false); // bottom edge 600.5
    expect(inBox(B, toUnits(B, [1430, 300]))).toBe(false);
    expect(inBox(B, toUnits(B, [1410, 300]))).toBe(true);
    // A narrow text column: the box starts at 44 % of the width.
    expect(fieldLayout(1440, 900, 760, 0, { textRight: 300 }).box[0]).toBeCloseTo(1440 * 0.44);
    // Defaults: half the width, no top bar, the hero bottom.
    expect(D.box).toEqual([720 + 2 * D.e, 4 * D.e, 1440 - 16, 700 - 16]);
  });
  it("phone snake box: the band, 12 px from both sides", () => {
    expect(inBox(P, toUnits(P, [200, 700]))).toBe(true);
    expect(inBox(P, toUnits(P, [200, 500]))).toBe(false);
    expect(inBox(P, toUnits(P, [200, 1095]))).toBe(false);
    expect(inBox(P, toUnits(P, [5, 700]))).toBe(false);
    expect(inBox(P, toUnits(P, [384, 700]))).toBe(false);
    expect(inBox(P, toUnits(P, [372, 700]))).toBe(true);
    const Q = fieldLayout(390, 844, 1100, 600, { bandEnd: 800 });
    expect(Q.box[3]).toBe(800);
    expect(inBox(Q, toUnits(Q, [200, 900]))).toBe(false);
    expect(inBox(P, toUnits(P, [200, 900]))).toBe(true);
  });
  it("zones: page px to canvas px at a scroll position", () => {
    const L = fieldLayout(1440, 900, 760, 0, { textRight: 600, navBottom: 81, colLeft: 112, colRight: 1328, note: [1040, 630, 1330, 700] });
    const Z = zones(L, 300);
    expect(Z).toEqual({
      phone: 0,
      hero: (760 - 300) / 3,
      top: (81 - 300) / 3,
      textR: 620 / 3,
      colL: 112 / 3,
      colR: 1328 / 3,
      band0: -100,
      band1: (748 - 300) / 3,
      note: [1030 / 3, 320 / 3, 1340 / 3, 410 / 3],
    });
    expect(zones(D).note).toEqual([-9, -9, -8, -8]);
    expect(zones(P).phone).toBe(1);
  });
  describe("zone strength", () => {
    const L = fieldLayout(1440, 900, 750, 0, { textRight: 572, navBottom: 81, colLeft: 112, colRight: 1328, note: [1040, 630, 1330, 700] });
    const Z = zones(L, 0);
    it("hero: zero behind the text, full right of it, a wide fade between", () => {
      expect(zoneStrength(Z, 150, 150)).toBe(0);
      expect(zoneStrength(Z, Z.textR, 150)).toBe(0);
      expect(zoneStrength(Z, Z.textR + 45, 150)).toBe(1);
      expect(zoneStrength(Z, Z.textR + 22.5, 150)).toBeCloseTo(0.5, 6);
      expect(zoneStrength(Z, Z.textR + 15, 150)).toBeCloseTo(smooth(0, 45, 15), 6);
    });
    it("below the hero: only the right margin, at most 0.5", () => {
      const y = Z.hero + 40;
      expect(zoneStrength(Z, 300, y)).toBe(0); // inside the column: calm
      expect(zoneStrength(Z, 5, y)).toBe(0); // no lone patch at the left
      expect(zoneStrength(Z, Z.colL - 11, y)).toBe(0);
      expect(zoneStrength(Z, Z.colR + 6, y)).toBe(0);
      expect(zoneStrength(Z, Z.colR + 16, y)).toBeCloseTo(0.5, 6);
      expect(zoneStrength(Z, Z.colR + 11, y)).toBeCloseTo(0.25, 6);
      // The hero edge: 30 cells above to 2 below.
      expect(zoneStrength(Z, 300, Z.hero - 14)).toBeCloseTo(0.5, 6);
      expect(zoneStrength(Z, 300, Z.hero - 30)).toBe(1);
      expect(zoneStrength(Z, 400, Z.hero + 2)).toBe(0);
    });
    it("calm behind the field note and the top bar", () => {
      expect(zoneStrength(Z, 300, 200)).toBe(1);
      expect(zoneStrength(Z, 1100 / 3, 660 / 3)).toBe(0);
      expect(zoneStrength(Z, 1030 / 3 - 9, 220)).toBe(1);
      expect(zoneStrength(Z, 1340 / 3 + 0.5, 200)).toBeGreaterThan(0.9);
      expect(zoneStrength(Z, 1100 / 3, 320 / 3 - 0.5)).toBeGreaterThan(0.9);
      // A soft edge outside the note box (cells 1030/3..1340/3 x 620/3..710/3): half the
      // strength 4 cells out, none at the box edge, full 8 cells out.
      expect(zoneStrength(Z, 1100 / 3, 620 / 3 - 9)).toBeGreaterThan(0.9);
      expect(zoneStrength(Z, 1100 / 3, 620 / 3 - 4)).toBeCloseTo(0.5 * zoneStrength(Z, 1100 / 3, 620 / 3 - 9), 6);
      expect(zoneStrength(Z, 1100 / 3, 620 / 3)).toBe(0);
      expect(zoneStrength(Z, 1030 / 3 - 4, 660 / 3)).toBeCloseTo(0.5, 6);
      expect(zoneStrength(Z, 1030 / 3, 660 / 3)).toBe(0);
      expect(zoneStrength(Z, 1340 / 3 + 4, 660 / 3)).toBeCloseTo(0.5, 6);
      expect(zoneStrength(Z, 1340 / 3 + 9, 660 / 3)).toBe(1);
      expect(zoneStrength(Z, 1100 / 3, 710 / 3 + 0.5)).toBeGreaterThan(0);
      expect(zoneStrength(Z, 400, 10)).toBe(0);
      expect(zoneStrength(Z, 400, Z.top - 4)).toBe(0);
      expect(zoneStrength(Z, 400, Z.top + 10)).toBeCloseTo(0.5, 6);
      expect(zoneStrength(Z, 400, Z.top + 24)).toBe(1);
    });
    it("phone: only the snake band, at 0.85, with soft edges", () => {
      const Q = fieldLayout(390, 844, 1100, 600, { bandEnd: 760, textRight: 380 });
      const Zp = zones(Q, 0);
      expect(zoneStrength(Zp, 60, 680 / 3)).toBeCloseTo(0.85, 6);
      expect(zoneStrength(Zp, 60, 100)).toBe(0); // the hero text
      expect(zoneStrength(Zp, 60, 200 - 2)).toBe(0); // nothing above the band: the links stay calm
      expect(zoneStrength(Zp, 60, 200 + 7)).toBeCloseTo(0.425, 6);
      expect(zoneStrength(Zp, 60, 200 + 16)).toBeCloseTo(0.85, 6);
      expect(zoneStrength(Zp, 60, 760 / 3 + 2)).toBeCloseTo(0.85, 6);
      expect(zoneStrength(Zp, 60, 760 / 3 + 12)).toBeCloseTo(0.425, 6);
      expect(zoneStrength(Zp, 60, 760 / 3 + 22)).toBe(0);
      expect(zoneStrength(Zp, 60, 1200 / 3)).toBe(0); // the field note and the work
    });
  });
  it("quilt: four ordered fill levels, by tile id", () => {
    expect([0, 1, 2, 3, 4].map(quilt)).toEqual([0, 16 / 64, 4 / 64, 0, 8 / 64]);
    expect(quilt(5)).toBe(quilt(0));
    const levels = new Set(Array.from({ length: 50 }, (_, k) => quilt(k)));
    expect([...levels].sort()).toEqual([0, 4 / 64, 8 / 64, 16 / 64].sort());
  });
  describe("shade", () => {
    const st = (o = {}) => ({ b: 0, h: 0, g: 0, f: 0, ...o });
    it("outline: crisp line, alpha half the zone, none where calm", () => {
      expect(shade(0, 1, true, st(), 0, 1)).toBe(50);
      expect(shade(5, 6, true, st(), 0, 0.5)).toBe(25);
      expect(shade(0, 0, true, st(), 0, 0)).toBe(0);
      expect(shade(0, 0, true, st(), 0, 0.01)).toBe(0);
      // Where the zone fades, the outline dissolves in Bayer order: no straight seam.
      expect(shade(0, 0, true, st(), 0, 0.1)).toBe(5); // 0.5/64 < 0.074
      expect(shade(1, 0, true, st(), 0, 0.1)).toBe(0); // 0.508 > 0.074
      expect(shade(1, 0, true, st(), 0, 0.3)).toBe(15); // 0.508 < 0.62
      expect(shade(0, 1, true, st(), 0, 0.3)).toBe(0); // 0.758 > 0.62
      expect(shade(0, 0, true, st({ g: 0.5 }), 0, 1)).toBe(80);
      expect(shade(0, 0, true, st({ g: 1 }), 0, 0.5)).toBe(50);
    });
    it("snake tiles: a dark gap toward each neighbour", () => {
      expect(shade(0, 0, true, st({ b: 1 }), 0, 1)).toBe(0);
      expect(shade(0, 0, true, st({ h: 1 }), 0, 1)).toBe(0);
      expect(shade(0, 0, false, st({ b: 1 }), 0, 1, true)).toBe(0);
      expect(shade(0, 0, false, st({ b: 1 }), 0, 1, false)).toBe(100);
      expect(shade(0, 0, true, st({ f: 1 }), 0, 1)).toBe(SIGNAL);
      expect(shade(0, 0, true, st({ f: 1 }), 0, 0.3)).toBe(15); // calm: no food ring, only the plain outline
    });
    it("head solid, fruit ground clear, every body tile full, route crumbs", () => {
      // The head fills its whole tile, solid, in the accent (one colour family with the body).
      expect(shade(7, 7, false, st({ h: 1 }), 0, 1)).toBe(100);
      expect(shade(1, 1, false, st({ h: 0.5 }), 0, 1)).toBe(100);
      expect(shade(0, 1, false, st({ h: 0.1 }), 0, 1)).toBe(100); // solid: every pixel
      expect(shade(0, 1, false, st({ h: 0.1 }), 0, 1)).not.toBe(SIGNAL);
      // The food tile is clear: the fruit sprite (overlay) is drawn there.
      expect(shade(0, 0, false, st({ f: 1 }), 0, 1)).toBe(0);
      expect(shade(1, 1, false, st({ f: 0.61 }), 16 / 64, 1)).toBe(0);
      expect(shade(0, 1, false, st({ b: 1 }), 0, 1)).toBe(100); // 0.758 < 0.85
      // No taper by shape: r (the distance from the centre) does not change a body pixel.
      for (const r of [0, 0.5, 0.9, 2]) {
        expect(shade(0, 0, false, st({ b: 0.1 }), 0, 1, false, r)).toBe(100);
        expect(shade(1, 0, false, st({ b: 0.5 }), 0, 1, false, r)).toBe(100); // 0.508 < 0.6
      }
      // Tone only: toward the tail the dither is less dense.
      expect(shade(0, 1, false, st({ b: 0.5 }), 0, 1)).toBe(0); // 0.758 > 0.6
      expect(shade(1, 0, false, st({ b: 0.4 }), 0, 1)).toBe(100); // 0.508 < 0.55
      expect(shade(1, 0, false, st({ b: 0.3 }), 0, 1)).toBe(0); // 0.508 > 0.5
      // Route tiles (food 0.3): a small diamond at the centre and a bright tile outline.
      expect(shade(0, 0, false, st({ f: 0.3 }), 0, 1, false, 0.2)).toBe(100);
      expect(shade(0, 0, false, st({ f: 0.3 }), 0, 1, false, 0.22)).toBe(0);
      expect(shade(0, 0, false, st({ f: 0.04 }), 0, 1, false, 0)).toBe(0);
      expect(shade(0, 1, true, st({ f: 0.3 }), 0, 1)).toBe(85);
      expect(shade(0, 1, true, st({ f: 0.04 }), 0, 1)).toBe(50);
    });
    it("the snake dissolves where the zone is calm", () => {
      expect(shade(0, 0, false, st({ h: 1 }), 0, 0.1)).toBe(0);
      expect(shade(0, 0, false, st({ b: 1 }), 0, 0.15)).toBe(0);
      expect(shade(0, 0, false, st({ b: 1 }), 0, 0.6)).toBe(100);
      expect(shade(1, 0, false, st({ h: 1 }), 0, 0.375)).toBe(0); // v = 0.5 < 0.508
      expect(shade(1, 1, false, st({ h: 1 }), 0, 0.375)).toBe(100); // 0.258 < 0.5
      // Route crumbs and outlines only where v > 0.5; the food ring only there too.
      expect(shade(0, 0, false, st({ f: 0.3 }), 0, 0.3, false, 0)).toBe(0); // v < 0.5
      expect(shade(0, 0, false, st({ f: 0.3 }), 0, 0.4, false, 0)).toBe(100);
      expect(shade(0, 0, true, st({ f: 0.3 }), 0, 0.3)).not.toBe(85);
      expect(shade(0, 0, true, st({ f: 1 }), 0, 0.3)).not.toBe(SIGNAL);
    });
    it("glow and quilt fill only in the zone", () => {
      expect(shade(0, 0, false, st({ g: 1 }), 0, 1)).toBe(70);
      expect(shade(0, 0, false, st({ g: 1 }), 0, 0)).toBe(0);
      expect(shade(2, 0, false, st({ g: 1 }), 0, 1)).toBe(70); // 8.5/64 < 0.35
      expect(shade(1, 0, false, st({ g: 1 }), 0, 1)).toBe(0);
      expect(shade(0, 0, false, st(), 16 / 64, 1)).toBe(40);
      expect(shade(2, 2, false, st(), 16 / 64, 1)).toBe(40); // bayer 4
      expect(shade(1, 0, false, st(), 16 / 64, 1)).toBe(0);
      expect(shade(0, 0, false, st(), 16 / 64, 0)).toBe(0);
      expect(shade(0, 0, false, st(), 0, 1)).toBe(0);
      // A level of 16/64 lights exactly one pixel in four, on a regular grid.
      let on = 0;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (shade(x, y, false, st(), 16 / 64, 1)) {
        on++;
        expect(x % 2 === 0 && y % 2 === 0).toBe(true);
      }
      expect(on).toBe(16);
    });
  });
});

describe("still frame", () => {
  const L = fieldLayout(960, 600, 560, 0, { textRight: 200, navBottom: 40 });
  it("id map matches the tile under each pixel and covers the screen", () => {
    const polys = tilePolys(tiles);
    const ids = idMap(L, polys);
    expect(ids.length).toBe(L.cw * L.ch);
    const covered = ids.filter((k) => k >= 0).length / ids.length;
    expect(covered).toBeGreaterThan(0.99);
    expect(new Set(ids).size).toBeGreaterThan(100);
  });
  it("plays in the box and draws all three tones", () => {
    const adj = buildGraph(tiles).adj;
    const { body, head, food, steps } = playStill(L, tiles, adj, 80, 3);
    expect(steps).toBe(80);
    expect(body.filter((v) => v > 0).length).toBeGreaterThanOrEqual(5);
    expect(head.filter((v) => v > 0)).toEqual(new Float32Array([1]));
    // One food tile (1) and the planned route to it (0.3 each).
    expect(food.filter((v) => v > 0.6)).toEqual(new Float32Array([1]));
    const route = food.filter((v) => v > 0 && v < 0.6);
    expect(route.length).toBeGreaterThan(0);
    for (const v of route) expect(v).toBeCloseTo(0.3, 6);
    expect(head.findIndex((v) => v > 0)).not.toBe(food.findIndex((v) => v > 0.6));
    const mask = stillMask(L, idMap(L, tilePolys(tiles)), body, head, food);
    const kinds = new Set(mask);
    for (const k of [0, SIGNAL, 100, 40]) expect(kinds.has(k)).toBe(true);
    expect([...kinds].every((k) => k <= SHINE)).toBe(true);
    const tiny = fieldLayout(60, 60, 50, 0);
    expect(playStill(tiny, tiles, adj, 10).steps).toBe(0);
  });
});

describe("card visuals", () => {
  it.each(KINDS)("%s gives n points inside the art window, the same for the same seed", (k) => {
    for (const n of [30, 140, 500]) expect(visualPoints(k, n, 3)).toHaveLength(n);
    const a = visualPoints(k, 500, 3);
    expect(visualPoints(k, 500, 3)).toEqual(a);
    expect(visualPoints(k, 500, 4)).not.toEqual(a);
    for (const [x, y, z, w] of a) {
      // Pass 5: inside the window of the card (the frame and the bands stay clear).
      expect(Math.abs(x)).toBeLessThanOrEqual(WINDOW.hx);
      expect(Math.abs(y - WINDOW.cy)).toBeLessThanOrEqual(WINDOW.hy + 1e-9);
      expect(z).toBeGreaterThanOrEqual(0);
      expect(z).toBeLessThanOrEqual(0.2);
      expect(w).toBeGreaterThan(0);
      expect(w).toBeLessThanOrEqual(1);
    }
    // Each picture has lit points and quiet points.
    expect(a.some((p) => p[3] === 1)).toBe(true);
    expect(a.some((p) => p[3] < 0.6)).toBe(true);
  });
  it("the window is inside the plate, clear of the title band and the footer", () => {
    expect(WINDOW.hx).toBeLessThan(0.9);
    expect(WINDOW.cy + WINDOW.hy).toBeLessThan(PLATE_H - 0.05 - 0.17);
    expect(WINDOW.cy - WINDOW.hy).toBeGreaterThan(-PLATE_H + 0.05 + 0.13);
    expect(isTone(0.62)).toBe(true);
    expect(isTone(0.9)).toBe(true);
    expect(isTone(0.61)).toBe(false);
    expect(isTone(0.91)).toBe(false);
    expect(isTone(1)).toBe(false);
    expect([TONE_LO, TONE_HI]).toEqual([0.62, 0.9]);
  });
  it("the plate has the ratio of a credit card", () => {
    expect(1 / PLATE_H).toBeCloseTo(1.586, 6);
  });
  const clusters = (pts, d) => {
    const c = [];
    for (const p of pts) if (!c.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < d)) c.push(p);
    return c;
  };
  it("Kumodesu (skill routing): a prompt lights three sure modules right of the threshold; two possible ones in the gray zone", () => {
    const pts = visualPoints("network-graph", 1000, 1);
    const lit = pts.filter((p) => p[3] === 1 && p[2] >= 0.15);
    const prompt = lit.filter((p) => p[0] < -0.6);
    expect(prompt.length).toBeGreaterThan(50);
    const sure = clusters(lit.filter((p) => p[0] > -0.4), 0.1);
    expect(sure).toHaveLength(3);
    expect(sure.every((p) => p[0] > 0.46)).toBe(true); // right of the threshold
    const possible = clusters(pts.filter((p) => p[3] === 0.75 && p[2] >= 0.12), 0.1);
    expect(possible).toHaveLength(2);
    expect(possible.every((p) => p[0] > 0.1 && p[0] < 0.46)).toBe(true); // in the gray zone
    // The threshold: a vertical line of lit points at x = 0.46.
    expect(pts.filter((p) => p[3] === 1 && Math.abs(p[0] - 0.46) < 1e-9).length).toBeGreaterThan(30);
    // Most modules are quiet.
    expect(pts.filter((p) => p[3] < 0.3).length).toBeGreaterThan(pts.length * 0.25);
  });
  it("Murmel (task board): three columns, two claimed cards with agents, a queue to one human", () => {
    const pts = visualPoints("flow-columns", 1000, 1);
    const filled = pts.filter((p) => p[3] === 1 && Math.abs(p[0] + 0.16) < 0.16 && p[2] < 0.13);
    expect(clusters(filled, 0.09).length).toBeGreaterThanOrEqual(2); // the claimed cards
    const agents = clusters(pts.filter((p) => p[3] === 0.8 && p[2] >= 0.18), 0.06);
    expect(agents).toHaveLength(2);
    const queue = clusters(pts.filter((p) => p[3] === 0.75 && Math.abs(p[1] + 0.28) < 0.05), 0.1);
    expect(queue).toHaveLength(4);
    const human = pts.filter((p) => p[3] === 1 && Math.abs(Math.hypot(p[0] - 0.72, p[1] + 0.28) - 0.055) < 1e-6);
    expect(human.length).toBeGreaterThan(30);
    // The review cards use the second colour.
    expect(pts.filter((p) => isTone(p[3]) && p[0] > 0.1 && p[0] < 0.45 && p[1] > 0).length).toBeGreaterThan(40);
  });
  it("saola (dictation): waveform, two stages, keys with three lit, a text line with a caret", () => {
    const pts = visualPoints("waveform", 1000, 1);
    expect(pts.filter((p) => p[3] === 1 && p[0] < -0.38).length).toBeGreaterThan(200);
    const stages = pts.filter((p) => p[3] === 0.75 && p[0] > -0.32 && p[0] < 0.08);
    expect(stages.length).toBeGreaterThan(60);
    const keys = clusters(pts.filter((p) => p[3] === 1 && p[2] >= 0.14 && Math.abs(p[1] - 0.16) < 0.04), 0.07);
    expect(keys).toHaveLength(3);
    const words = pts.filter((p) => p[3] === 1 && p[0] > 0.16 && p[0] < 0.68 && Math.abs(p[1] + 0.12) < 0.05);
    expect(words.length).toBeGreaterThan(60);
    const caret = pts.filter((p) => p[3] === 1 && Math.abs(p[0] - 0.72) < 0.012);
    expect(caret.length).toBeGreaterThan(15);
  });
  it("the small static picture (140 points) keeps every part", () => {
    const sure = clusters(visualPoints("network-graph", 140, 1).filter((p) => p[3] === 1 && p[0] > 0.46 && p[2] >= 0.15), 0.1);
    expect(sure).toHaveLength(3);
    expect(visualPoints("network-graph", 140, 1).some((p) => p[3] === 0.75 && p[2] >= 0.12)).toBe(true);
    expect(visualPoints("network-graph", 140, 1).some((p) => p[3] === 0.18)).toBe(true); // quiet modules
    const board = visualPoints("flow-columns", 140, 1);
    expect(board.some((p) => p[3] === 1 && Math.abs(Math.hypot(p[0] - 0.72, p[1] + 0.28) - 0.055) < 1e-6)).toBe(true);
    const dict = visualPoints("waveform", 140, 1);
    expect(dict.some((p) => p[3] === 1 && Math.abs(p[0] - 0.72) < 0.012)).toBe(true); // the caret
    expect(dict.some((p) => p[3] === 0.3 && p[0] < -0.38)).toBe(true); // the echo
  });
  it("point-cloud: the query and its ten nearest points are lit, all others quiet", () => {
    const pts = visualPoints("point-cloud", 400, 2);
    expect(pts.filter((p) => p[3] === 1)).toHaveLength(11);
    expect(pts.filter((p) => p[3] !== 1).every((p) => p[3] < 0.3)).toBe(true);
  });
  it("loop-ring: four lit stations", () => {
    const ring = visualPoints("loop-ring", 600, 1).filter((p) => p[3] === 1 && p[2] >= 0.14);
    expect(ring.length).toBeGreaterThanOrEqual(4 * 36);
  });
  it("golden pictures: a change to a picture must be a deliberate update here", () => {
    // The points are the design. Look at the cards (test/e2e card shots) before you change a hash.
    const want = {
      "network-graph": "ce3ec01cb7f37c79",
      "flow-columns": "e2ce841effa3c599",
      waveform: "11de794c4e8b023c",
      "loop-ring": "095a0cd4ff72e030",
      "point-cloud": "ac94fe4fd14e2aba",
    };
    for (const k of KINDS) {
      const s = JSON.stringify(visualPoints(k, 300, 5).map((p) => p.map((v) => Math.round(v * 1e4))));
      expect([k, createHash("sha256").update(s).digest("hex").slice(0, 16)]).toEqual([k, want[k]]);
    }
  });
  it("an unknown kind throws", () => {
    expect(() => visualPoints("pie", 10)).toThrow(/unknown visual pie/);
  });
});

describe("head script", () => {
  const run = (date, search, stored, dark) => {
    const el = { dataset: {} };
    const RealDate = Date;
    const fn = new Function("document", "location", "localStorage", "matchMedia", "URLSearchParams", "Date", HEAD_SCRIPT);
    class FakeDate extends RealDate { constructor(...a) { super(...(a.length ? a : [date])); } }
    fn({ documentElement: el }, { search }, { getItem: () => stored }, () => ({ matches: dark }), URLSearchParams, FakeDate);
    return el.dataset;
  };
  it("agrees with seasonFor for every month and with resolveMode", () => {
    for (let m = 0; m < 12; m++) {
      const d = new Date(2026, m, 15, 12);
      expect(run(d, "", null, true).season).toBe(seasonFor(d));
    }
    for (const [stored, dark] of [[null, true], [null, false], ["light", true], ["dark", false], ["x", false]])
      expect(run(new Date(2026, 0, 1), "", stored, dark).mode).toBe(resolveMode(stored, dark));
  });
  it("?season= overrides only valid names", () => {
    expect(run(new Date(2026, 0, 1), "?season=summer", null, true).season).toBe("summer");
    expect(run(new Date(2026, 0, 1), "?season=monsoon", null, true).season).toBe("winter");
  });
});

describe("season switcher (temporary)", () => {
  const run = (script, date, search, store) => {
    const el = { dataset: {} };
    const RealDate = Date;
    const fn = new Function("document", "location", "localStorage", "matchMedia", "URLSearchParams", "Date", script);
    class FakeDate extends RealDate { constructor(...a) { super(...(a.length ? a : [date])); } }
    fn({ documentElement: el }, { search }, { getItem: (k) => store[k] ?? null }, () => ({ matches: true }), URLSearchParams, FakeDate);
    return el.dataset;
  };
  const jan = new Date(2026, 0, 15, 12);
  it("cycles auto, spring, summer, autumn, winter, auto", () => {
    expect(CHOICES).toEqual(["auto", "spring", "summer", "autumn", "winter"]);
    const seen = ["auto"];
    for (let i = 0; i < 5; i++) seen.push(nextChoice(seen.at(-1)));
    expect(seen).toEqual([...CHOICES, "auto"]);
    expect(nextChoice("monsoon")).toBe("spring");
  });
  it("reads only known stored values; auto follows the date", () => {
    expect(readChoice("summer")).toBe("summer");
    expect(readChoice("auto")).toBe("auto");
    expect(readChoice(null)).toBe("auto");
    expect(readChoice("x")).toBe("auto");
    for (let m = 0; m < 12; m++) {
      const d = new Date(2026, m, 15, 12);
      expect(seasonOf("auto", d)).toBe(seasonFor(d));
      expect(seasonOf("nope", d)).toBe(seasonFor(d));
      expect(seasonOf("autumn", d)).toBe("autumn");
    }
  });
  it("labels say the choice and the next one", () => {
    expect(pickLabel("auto")).toBe("Season: auto (follows the date). Switch to spring");
    expect(pickLabel("winter")).toBe("Season: winter. Switch to auto");
  });
  it("head script: the stored season wins over the date only with the flag", () => {
    const on = headScript(true);
    const off = headScript(false);
    expect(off).toBe(HEAD_SCRIPT);
    expect(headScript()).toBe(HEAD_SCRIPT); // off unless the flag is passed
    expect(run(on, jan, "", { season: "summer" }).season).toBe("summer");
    expect(run(off, jan, "", { season: "summer" }).season).toBe("winter");
    expect(run(on, jan, "", { season: "auto" }).season).toBe("winter");
    expect(run(on, jan, "", { season: "monsoon" }).season).toBe("winter");
    expect(run(on, jan, "", {}).season).toBe("winter");
    // ?season= still wins (review and tests).
    expect(run(on, jan, "?season=autumn", { season: "summer" }).season).toBe("autumn");
    // The mode is not changed by the season.
    expect(run(on, jan, "", { season: "spring", mode: "light" }).mode).toBe("light");
  });
  it("the flag is on in site.json, and the README documents it", () => {
    expect(site.seasonSwitcher).toBe(true);
    const readme = readFileSync(new URL("../../README.md", import.meta.url), "utf8");
    expect(readme).toContain('"seasonSwitcher"');
  });
});

describe("privacy", () => {
  it("strips phone numbers with the LaTeX separator", () => {
    expect(stripPhone(String.raw`\small (555) 123-4567 $\mid$ \href{x}`)).toBe(String.raw`\small \href{x}`);
    expect(stripPhone("call 555-123-4567 now")).toBe("call now");
    expect(stripPhone("year 2026, 3.92 GPA, 22 ms")).toBe("year 2026, 3.92 GPA, 22 ms");
    expect(PHONE.test("555.123.4567")).toBe(true);
    expect(PHONE.test("version 1.2.3")).toBe(false);
  });
});

describe("still frame, pixel rules", () => {
  const L = fieldLayout(960, 600, 560, 0, { textRight: 200, navBottom: 40 });
  const polys = tilePolys(tiles);
  const ids = idMap(L, polys);
  const triIn = (t, x, y) => {
    // Point in a triangle of the ear-clipped template, moved to the tile.
    for (let i = 0; i < TRI.length; i += 6) {
      const P = [0, 2, 4].map((j) => [t.c * TRI[i + j] - t.s * TRI[i + j + 1] + t.x, t.s * TRI[i + j] + t.c * TRI[i + j + 1] + t.y]);
      const s = (a, b) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
      const d = [s(P[0], P[1]), s(P[1], P[2]), s(P[2], P[0])];
      if (d.every((v) => v >= -1e-9) || d.every((v) => v <= 1e-9)) return true;
    }
    return false;
  };
  const TRI = template(CURVE);
  it("each sampled pixel centre lies inside the tile the id map gives", () => {
    let checked = 0;
    for (let py = 1; py < L.ch; py += 7)
      for (let px = 3; px < L.cw; px += 11) {
        const k = ids[py * L.cw + px];
        if (k < 0) continue;
        const [ux, uy] = toUnits(L, [(px + 0.5) * L.cell, (py + 0.5) * L.cell]);
        expect(triIn(tiles[k], ux, uy)).toBe(true);
        checked++;
      }
    expect(checked).toBeGreaterThan(150);
  });
  it("outlines only on tile edges; snake tiles have gaps; body tones fade from head to tail", () => {
    const adj = buildGraph(tiles).adj;
    const { body, head, food } = playStill(L, tiles, adj, 60, 5);
    const lit = [...body].filter((v) => v > 0).sort((a, b) => b - a);
    expect(lit[0]).toBe(1);
    expect(lit.at(-1)).toBeGreaterThan(0.5);
    expect(lit.at(-1)).toBeLessThan(1);
    const mask = stillMask(L, ids, body, head, food);
    let edges = 0;
    for (let py = 0; py < L.ch; py++)
      for (let px = 0; px < L.cw; px++) {
        const i = py * L.cw + px;
        const k = ids[i];
        if (k < 0) {
          expect(mask[i]).toBe(0);
          continue;
        }
        const right = px + 1 < L.cw ? ids[i + 1] : k;
        const below = py + 1 < L.ch ? ids[i + L.cw] : k;
        const edge = right !== k || below !== k;
        const left = px > 0 ? ids[i - 1] : k;
        const up = py > 0 ? ids[i - L.cw] : k;
        if (edge) edges++;
        // Fills: quilt 40, body 100. An outline is at most 50 (half the zone), a route
        // outline (85) or a food ring.
        if (mask[i] === 100) expect(edge).toBe(false);
        if (edge) expect(mask[i] <= 50 || mask[i] === 85 || mask[i] === SIGNAL).toBe(true);
        // A snake tile pixel next to another tile stays dark.
        if ((body[k] > 0.04 || head[k] > 0.04) && (edge || left !== k || up !== k)) expect(mask[i]).toBe(0);
      }
    expect(edges).toBeGreaterThan(L.cw * L.ch * 0.05);
  });
  it("the mask equals shade() applied pixel by pixel", () => {
    const adj = buildGraph(tiles).adj;
    const { body, head, food } = playStill(L, tiles, adj, 40, 9);
    const mask = stillMask(L, ids, body, head, food);
    const Z = zones(L, 0);
    let diff = 0;
    let on = 0;
    const m = (a, k) => (k >= 0 ? a[k] : 0);
    for (let py = 0; py < L.ch; py++)
      for (let px = 0; px < L.cw; px++) {
        const i = py * L.cw + px;
        const k = ids[i];
        let want = 0;
        if (k >= 0) {
          const r = px + 1 < L.cw ? ids[i + 1] : k;
          const d = py + 1 < L.ch ? ids[i + L.cw] : k;
          const edge = r !== k || d !== k;
          const gap = edge || (px > 0 && ids[i - 1] !== k) || (py > 0 && ids[i - L.cw] !== k);
          const pick = (a) => (edge ? Math.max(a[k], m(a, r), m(a, d)) : a[k]);
          const st = { b: pick(body), h: pick(head), f: pick(food), g: 0 };
          want = shade(px, py, edge, st, quilt(k), zoneStrength(Z, px, py), gap);
        }
        if (want) on++;
        if (mask[i] !== want) diff++;
      }
    expect(on).toBeGreaterThan(2000);
    expect(diff).toBe(0);
  });
});
