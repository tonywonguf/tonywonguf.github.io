import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { bayer8, threshold } from "../../src/lib/dither.js";
import { outline, earClip, template, CURVE } from "../../src/lib/template.js";
import { fieldLayout, toScreen, toUnits, inBox, strength, shade, CELL } from "../../src/lib/fieldlayout.js";
import { tilePolys, idMap, playStill, stillMask } from "../../src/lib/stillframe.js";
import { decodeTiles, buildGraph } from "../../src/lib/graph.js";
import { SPECTRE } from "../../src/lib/spectre.js";
import { visualPoints, PLATE_H } from "../../src/lib/visuals.js";
import { HEAD_SCRIPT } from "../../src/lib/headscript.js";
import { seasonFor, resolveMode } from "../../src/lib/season.js";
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
    expect(Math.abs(P[1][1] - 0)).toBeGreaterThan(0.05); // the curve leaves the chord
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
  it("desktop and phone scales", () => {
    expect(D.phone).toBe(false);
    expect(D.e).toBe(18);
    expect(fieldLayout(4000, 2000, 900, 0).e).toBe(24);
    expect(fieldLayout(800, 600, 500, 0).e).toBe(14);
    expect(P.phone).toBe(true);
    expect(P.e).toBe(13);
    expect(fieldLayout(719, 600, 500, 0).phone).toBe(true);
    expect(fieldLayout(720, 600, 500, 0).phone).toBe(false);
    expect(D.cw).toBe(480);
    expect(D.ch).toBe(300);
    expect(fieldLayout(391, 845, 0, 0).cw).toBe(131);
    expect(CELL).toBe(3);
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
  it("snake box: right part of the hero on desktop, the band on phones", () => {
    expect(inBox(D, toUnits(D, [1100, 300]))).toBe(true);
    expect(inBox(D, toUnits(D, [500, 300]))).toBe(false);
    expect(inBox(D, toUnits(D, [1100, 60]))).toBe(false);
    expect(inBox(D, toUnits(D, [1100, 690]))).toBe(false);
    expect(inBox(D, toUnits(D, [1420, 300]))).toBe(false);
    expect(inBox(P, toUnits(P, [200, 700]))).toBe(true);
    expect(inBox(P, toUnits(P, [200, 500]))).toBe(false);
    expect(inBox(P, toUnits(P, [200, 1095]))).toBe(false);
    expect(inBox(P, toUnits(P, [5, 700]))).toBe(false);
  });
  it("strength: faint left, strong right in the hero, faint below it", () => {
    const hero = 700 / 3;
    expect(strength(D, 10, 50, hero)).toBeCloseTo(0.06, 2);
    expect(strength(D, 470, 50, hero)).toBeCloseTo(0.8, 2);
    expect(strength(D, 470, 290, hero)).toBeCloseTo(0.08, 2);
    expect(strength(D, 240, 50, hero)).toBeGreaterThan(0.06);
    expect(strength(D, 240, 50, hero)).toBeLessThan(0.8);
    expect(strength(P, 10, 50, 1100 / 3)).toBeCloseTo(0.28, 2);
  });
  it("strength follows the smoothstep curve across and down the hero", () => {
    const hero = 700 / 3;
    expect(strength(D, 0.64 * D.cw, 50, hero)).toBeCloseTo(0.43, 3); // half way: smoothstep 0.5
    expect(strength(D, 0.5 * D.cw, 50, hero)).toBeCloseTo(0.06 + 0.74 * 0.135184, 3);
    // Down the hero edge: half way between 0.72 and 1.06 of the hero bottom.
    const y = hero * 0.89;
    expect(strength(D, 470, y, hero)).toBeCloseTo(0.08 + (0.8 - 0.08) * 0.5, 2);
  });
  it("phone box keeps 12 px from both sides", () => {
    expect(inBox(P, toUnits(P, [384, 700]))).toBe(false);
    expect(inBox(P, toUnits(P, [372, 700]))).toBe(true);
  });
  it("fades out behind the top bar", () => {
    const N = fieldLayout(1440, 900, 700, 0, { navBottom: 90 });
    const hero = 700 / 3;
    expect(strength(N, 470, 10, hero)).toBe(0);
    expect(strength(N, 470, 19, hero)).toBe(0);
    expect(strength(N, 470, 26, hero)).toBeGreaterThan(0);
    expect(strength(N, 470, 26, hero)).toBeLessThan(0.8);
    expect(strength(N, 470, 34, hero)).toBeCloseTo(0.8, 2);
    expect(strength(D, 470, 10, hero)).toBeCloseTo(0.8, 2);
  });
  it("phone band ends above the field note when bandEnd is given", () => {
    const Q = fieldLayout(390, 844, 1100, 600, { bandEnd: 800 });
    expect(Q.box[3]).toBe(800);
    expect(inBox(Q, toUnits(Q, [200, 900]))).toBe(false);
    expect(inBox(P, toUnits(P, [200, 900]))).toBe(true);
  });
  it("shade: outline dots only off the snake, signal over accent, nothing when dark", () => {
    expect(shade(0, 0, true, 0, 0, 1)).toBe(1);
    expect(shade(0, 0, true, 0.5, 0, 1)).toBe(0);
    expect(shade(0, 0, true, 0, 0.5, 1)).toBe(0);
    expect(shade(0, 1, true, 0, 0, 1)).toBe(0); // threshold 0.758 > 0.62
    expect(shade(7, 7, true, 0, 0, 0.6)).toBe(1); // threshold 0.336 < 0.372
    expect(shade(0, 0, false, 1, 1, 1)).toBe(3);
    expect(shade(0, 0, false, 1, 0, 1)).toBe(2);
    expect(shade(0, 0, false, 0, 0, 1)).toBe(0);
    expect(shade(1, 0, false, 0.4, 0, 1)).toBe(0); // 0.4 < 0.508
    expect(shade(1, 0, false, 0.6, 0, 1)).toBe(2);
    expect(shade(1, 0, false, 0.6, 0, 0.05)).toBe(0); // faint region dims the snake
    expect(shade(2, 0, false, 1, 0, 0.05)).toBe(0); // threshold 0.133 > boost 0.07
    expect(shade(0, 0, false, 1, 0, 0.05)).toBe(2); // threshold 0.008 < 0.07
    expect(shade(2, 0, false, 0, 0.5, 0.05)).toBe(0); // a faint head stays dark
  });
});

describe("still frame", () => {
  const L = fieldLayout(480, 300, 280, 0);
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
    const { body, sig, steps } = playStill(L, tiles, adj, 80, 3);
    expect(steps).toBe(80);
    expect(body.filter((v) => v > 0).length).toBeGreaterThanOrEqual(5);
    expect(sig.filter((v) => v > 0).length).toBeGreaterThanOrEqual(1);
    const mask = stillMask(L, idMap(L, tilePolys(tiles)), body, sig);
    const counts = [0, 0, 0, 0];
    for (const m of mask) counts[m]++;
    expect(counts.every((c) => c > 0)).toBe(true);
    const tiny = fieldLayout(60, 60, 50, 0);
    expect(playStill(tiny, tiles, adj, 10).steps).toBe(0);
  });
});

describe("card visuals", () => {
  it.each(["bars", "network", "wave"])("%s gives n points inside the plate, the same for the same seed", (k) => {
    const a = visualPoints(k, 500, 3, [57, 92]);
    expect(a).toHaveLength(500);
    expect(visualPoints(k, 500, 3, [57, 92])).toEqual(a);
    expect(visualPoints(k, 500, 4, [57, 92])).not.toEqual(a);
    for (const [x, y, z] of a) {
      expect(Math.abs(x)).toBeLessThanOrEqual(1);
      expect(Math.abs(y)).toBeLessThanOrEqual(PLATE_H);
      expect(z).toBeGreaterThanOrEqual(0);
      expect(z).toBeLessThanOrEqual(0.2);
    }
  });
  it("bars follow the values: the second bar is taller", () => {
    const pts = visualPoints("bars", 2000, 1, [30, 90]);
    const left = pts.filter((p) => p[0] < 0).map((p) => p[1]);
    const right = pts.filter((p) => p[0] > 0).map((p) => p[1]);
    expect(Math.max(...right)).toBeGreaterThan(Math.max(...left) + 0.2);
    expect(visualPoints("bars", 30, 1).length).toBe(30);
    expect(() => visualPoints("pie", 10)).toThrow();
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
  const L = fieldLayout(480, 300, 280, 0);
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
  it("outline dots only on tile edges; body tones fade from head to tail", () => {
    const adj = buildGraph(tiles).adj;
    const { body, sig } = playStill(L, tiles, adj, 60, 5);
    const lit = [...body].map((v, k) => [v, k]).filter(([v]) => v > 0).map(([v]) => v).sort((a, b) => b - a);
    expect(lit[0]).toBe(1);
    expect(lit.at(-1)).toBeGreaterThan(0.5);
    expect(lit.at(-1)).toBeLessThan(1);
    const mask = stillMask(L, ids, body, sig);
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
        if (edge) edges++;
        if (mask[i] === 1) expect(edge).toBe(true);
        if (mask[i] >= 2) expect(edge).toBe(false);
      }
    expect(edges).toBeGreaterThan(L.cw * L.ch * 0.1);
  });
  it("the mask equals shade() applied pixel by pixel", () => {
    const adj = buildGraph(tiles).adj;
    const { body, sig } = playStill(L, tiles, adj, 40, 9);
    const mask = stillMask(L, ids, body, sig);
    const hero = L.heroBottom / L.cell;
    let diff = 0;
    let on = 0;
    for (let py = 0; py < L.ch; py++)
      for (let px = 0; px < L.cw; px++) {
        const i = py * L.cw + px;
        const k = ids[i];
        let want = 0;
        if (k >= 0) {
          const right = px + 1 < L.cw ? ids[i + 1] : k;
          const below = py + 1 < L.ch ? ids[i + L.cw] : k;
          want = shade(px, py, right !== k || below !== k, body[k], sig[k], strength(L, px, py, hero));
        }
        if (want) on++;
        if (mask[i] !== want) diff++;
      }
    expect(on).toBeGreaterThan(500);
    expect(diff).toBe(0);
  });
});
