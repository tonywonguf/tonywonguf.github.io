// Pass 4: the snake face, fruit, taper, route, seasonal effects and the field colours.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  buildGraph,
  largestComponent,
  decodeTiles,
  tileCenter,
} from "../../src/lib/graph.js";
import { Snake } from "../../src/lib/snake.js";
import { fieldLayout, zones, zoneStrength, smooth } from "../../src/lib/fieldlayout.js";
import { tilePolys, idMap, stillMask, playStill } from "../../src/lib/stillframe.js";
import {
  SIGNAL,
  INK,
  SHINE,
  fruitCode,
  overlay,
  FRUITS,
  FRUITS_MINI,
  MINI_FRUIT_S,
  fruitRows,
  foodVisible,
  foodWeight,
  inBox,
  toScreen,
  MIN_REGION,
} from "../../src/lib/fieldlayout.js";
import {
  fieldSignal,
  inkShine,
  distance,
  contrast,
} from "../../src/lib/color.js";
import {
  rand,
  particles,
  pixelsOf,
  count,
  LOOP,
  SEASON_FX,
} from "../../src/lib/fx.js";
import { threshold } from "../../src/lib/dither.js";
import palettes from "../../src/content/palettes.json";

const field = JSON.parse(
  readFileSync(new URL("../../public/field.json", import.meta.url)),
);
const tiles = decodeTiles(field.tiles);
const region = largestComponent(buildGraph(tiles).adj, (i) => {
  const [x, y] = tileCenter(tiles[i]);
  return x > -10 && x < 50 && y > -20 && y < 20;
});

describe("fruit sprites", () => {
  it("each season has a 9 x 9 sprite with fruit, and only known cells", () => {
    for (const s of ["spring", "summer", "autumn", "winter"]) {
      expect(FRUITS[s]).toHaveLength(9);
      for (const row of FRUITS[s]) expect(row).toMatch(/^[.flks]{9}$/);
      expect(FRUITS[s].join("")).toContain("f");
    }
  });
  it("codes: fruit signal, leaf accent, seed ink, shine; zero outside", () => {
    expect(fruitCode("spring", 0, 4)).toBe(SIGNAL); // the tip of the strawberry
    expect(fruitCode("spring", -1, -4)).toBe(100); // a leaf
    expect(fruitCode("spring", -2, -1)).toBe(SHINE);
    expect(fruitCode("spring", 0, -1)).toBe(INK); // a seed
    expect(fruitCode("spring", -4, -4)).toBe(0);
    expect(fruitCode("spring", 5, 0)).toBe(0);
    expect(fruitCode("spring", 0, -5)).toBe(0);
    expect(fruitCode("winter", 0, 0)).toBe(SHINE);
    expect(fruitCode("nope", 0, 0)).toBe(fruitCode("winter", 0, 0));
  });
});

describe("overlay: face, tongue, fruit, sparkle", () => {
  const face = (o = {}) => ({
    c: [20, 20],
    d: [1, 0],
    look: [0, 0],
    s: 7,
    blink: 0,
    tongue: 0,
    ...o,
  });
  it("no overlay far from everything", () => {
    expect(overlay(0, 0, { face: face(), fruit: null, eat: null })).toBe(-1);
    expect(overlay(20, 20, {})).toBe(-1);
  });
  it("two eyes with shine, side by side across the direction", () => {
    // Facing right: eyes 1 px ahead (min(2, 7 * 0.15)), 2 px up and down.
    const O = { face: face() };
    const ex = Math.round(20.5 + 1.05);
    for (const side of [-1, 1]) {
      const ey = Math.round(20.5 + 2 * side);
      expect(overlay(ex, ey, O)).toBe(INK); // lower row
      expect(overlay(ex - 1, ey, O)).toBe(INK);
      expect(overlay(ex - 1, ey - 1, O)).toBe(SHINE); // top left: the shine
      expect(overlay(ex, ey - 1, O)).toBe(INK);
    }
    // No round cap: between the eyes and around them the tile itself shows.
    expect(overlay(20, 20, O)).toBe(-1);
    expect(overlay(20, 25, O)).toBe(-1);
  });
  it("a blink keeps only the lower row", () => {
    const O = { face: face({ blink: 1 }) };
    const ex = Math.round(21.55);
    const ey = Math.round(22.5);
    expect(overlay(ex - 1, ey - 1, O)).toBe(100); // the lid has the head colour
    expect(overlay(ex, ey - 1, O)).toBe(100);
    expect(overlay(ex, ey, O)).toBe(INK);
  });
  it("the eyes look toward the food", () => {
    const O = { face: face({ look: [0, 1] }) };
    const ex = Math.round(21.55);
    const ey = Math.round(22.5 + 1);
    expect(overlay(ex, ey, O)).toBe(INK);
    expect(overlay(ex - 1, ey - 1, O)).toBe(SHINE);
  });
  it("the tongue flicks out in front, with a fork when it is long", () => {
    const start = 20.5 + 7 * 1.05; // 27.85
    const tip = { face: face({ tongue: 0.5 }) }; // len = 4
    expect(overlay(28, 20, tip)).toBe(SIGNAL);
    expect(overlay(31, 20, tip)).toBe(SIGNAL);
    expect(overlay(32, 20, tip)).toBe(-1); // past the stem, on the axis: the fork is not there
    expect(overlay(32, 19, tip)).toBe(SIGNAL); // the fork, up
    expect(overlay(32, 21, tip)).toBe(SIGNAL); // the fork, down
    expect(start).toBeCloseTo(27.85, 9);
    // Just out: short, no fork.
    const short = { face: face({ tongue: 0.05 }) }; // len = round(1 + 3 sin(0.157)) = 1
    expect(overlay(28, 20, short)).toBe(SIGNAL);
    expect(overlay(30, 20, short)).toBe(-1);
    expect(overlay(30, 19, short)).toBe(-1);
    // In: none.
    expect(overlay(28, 20, { face: face() })).toBe(-1);
    // Facing up (d = [0, -1]): the tongue goes up.
    const up = { face: face({ d: [0, -1], tongue: 0.5 }) };
    expect(overlay(20, 12, up)).toBe(SIGNAL);
    expect(overlay(28, 20, up)).toBe(-1);
  });
  it("the fruit sprite sits on its centre", () => {
    const O = { fruit: { c: [10.5, 10.5], season: "spring" } };
    expect(overlay(10, 14, O)).toBe(SIGNAL);
    expect(overlay(9, 6, O)).toBe(100);
    expect(overlay(6, 6, O)).toBe(-1);
    // The face is drawn over the fruit.
    expect(overlay(10, 10, { ...O, face: face({ c: [10, 10] }) })).toBe(SIGNAL);
  });
  it("the eat sparkle: rays that move out and dissolve", () => {
    const at = (age, x, y) => overlay(x, y, { eat: { c: [10, 10], age } });
    // age 0: radius 3 around the pixel centre (10.5, 10.5); axis rays signal, diagonals accent.
    expect(at(0, 13, 10)).toBe(SIGNAL);
    expect(at(0, 7, 10)).toBe(SIGNAL);
    expect(at(0, 10, 13)).toBe(SIGNAL);
    expect(at(0, 10, 7)).toBe(SIGNAL);
    expect(at(0, 12, 12)).toBe(100);
    expect(at(0, 8, 8)).toBe(100);
    expect(at(0, 12, 10)).toBe(-1);
    expect(at(0, 13, 12)).toBe(-1); // off the rays
    expect(at(0, 10, 10)).toBe(-1); // the centre: no ray
    // A centre inside the same pixel gives the same picture.
    expect(overlay(13, 10, { eat: { c: [10.9, 10.1], age: 0 } })).toBe(SIGNAL);
    // Older: the radius grows to 10 and the rays dissolve in Bayer order.
    expect(at(1, 20, 10)).toBe(-1); // age 1: gone
    let on = 0;
    for (let y = 0; y < 21; y++)
      for (let x = 0; x < 21; x++) if (at(0.9, x, y) !== -1) on++;
    let on0 = 0;
    for (let y = 0; y < 21; y++)
      for (let x = 0; x < 21; x++) if (at(0.5, x, y) !== -1) on0++;
    expect(on).toBeLessThan(on0);
  });
});

describe("planned route", () => {
  it("is a shortest free path from the head to the food, and the snake follows it", () => {
    const s = new Snake(region.adj, { seed: 5, startLen: 6, maxLen: 30 });
    let checked = 0;
    for (let k = 0; k < 600; k++) {
      const p = s.path();
      if (p.length) {
        expect(p[p.length - 1]).toBe(s.food);
        expect(s.adj[s.head]).toContain(p[0]);
        for (let i = 1; i < p.length; i++)
          expect(s.adj[p[i - 1]]).toContain(p[i]);
        for (const v of p) expect(s.occ[v]).toBe(0);
        expect(new Set(p).size).toBe(p.length);
        // Shortest: a breadth-first search over free tiles gives the same length.
        const dist = new Map([[s.food, 0]]);
        const q = [s.food];
        while (q.length) {
          const u = q.shift();
          for (const v of s.adj[u])
            if (!dist.has(v) && !s.occ[v]) {
              dist.set(v, dist.get(u) + 1);
              q.push(v);
            }
        }
        expect(p.length).toBe(dist.get(p[0]) + 1);
        checked++;
      }
      s.step();
    }
    expect(checked).toBeGreaterThan(100);
  });
  it("is empty with no food", () => {
    const s = new Snake(region.adj, { seed: 5 });
    s.food = -1;
    expect(s.path()).toEqual([]);
  });
  it("is empty when the food is walled off by the body", () => {
    // A ring of 12 tiles with a spur: tile 12 hangs off tile 6. The snake is long enough to
    // block both ways round the ring.
    const n = 13;
    const adj = Array.from({ length: n }, () => []);
    for (let i = 0; i < 12; i++) {
      adj[i].push((i + 1) % 12);
      adj[(i + 1) % 12].push(i);
    }
    adj[6].push(12);
    adj[12].push(6);
    const s = new Snake(adj, { seed: 1, startLen: 3 });
    s.body = [0, 11, 10];
    s.occ = new Uint8Array(n);
    for (const v of s.body) s.occ[v] = 1;
    s.food = 12;
    const p = s.path();
    expect(p).toEqual([1, 2, 3, 4, 5, 6, 12]);
    // Wall off tile 6 too: no path.
    s.occ[6] = 1;
    expect(s.path()).toEqual([]);
  });
});

describe("field colours", () => {
  it("keeps a signal that is far enough from the accent", () => {
    expect(fieldSignal("#336699", "#ff3366", "#0b0d10")).toBe("#ff3366");
  });
  it("autumn dark: a darker step of the same hue, still 3:1 on the surface", () => {
    const t = palettes.autumn.dark;
    const s = fieldSignal(t.accent, t.signal, t.surface);
    expect(s).not.toBe(t.signal);
    expect(distance(s, t.accent)).toBeGreaterThan(distance(t.signal, t.accent));
    expect(contrast(s, t.surface)).toBeGreaterThanOrEqual(3);
    expect(s).toBe("#b8af82");
  });
  it("on a light surface it steps the other way when the signal is lighter", () => {
    const s = fieldSignal("#2a6f97", "#2c7199", "#f4f8fb");
    expect(contrast(s, "#f4f8fb")).toBeGreaterThanOrEqual(3);
  });
  it("turns the other way when the first way runs out of contrast", () => {
    // A grey signal a little lighter than the accent, on white: lighter greys fall below 3:1
    // before they are far enough, so the field signal goes darker instead.
    const s = fieldSignal("#767676", "#7a7a7a", "#ffffff");
    expect(contrast(s, "#ffffff")).toBeGreaterThanOrEqual(3);
    expect(distance(s, "#767676")).toBeGreaterThanOrEqual(0.16);
    expect(contrast(s, "#ffffff")).toBeGreaterThan(contrast("#767676", "#ffffff"));
  });
  it("on a tie it moves away from the surface", () => {
    const dark = fieldSignal("#808080", "#808080", "#000000");
    expect(contrast(dark, "#000000")).toBeGreaterThan(contrast("#808080", "#000000"));
    const light = fieldSignal("#808080", "#808080", "#ffffff");
    expect(contrast(light, "#ffffff")).toBeGreaterThan(contrast("#808080", "#ffffff"));
  });
  it("ink is the darker, shine the lighter of surface and content", () => {
    expect(inkShine("#0b0d10", "#eef2f6")).toEqual({
      ink: "#0b0d10",
      shine: "#eef2f6",
    });
    expect(inkShine("#f4f8fb", "#10202a")).toEqual({
      ink: "#10202a",
      shine: "#f4f8fb",
    });
  });
});

describe("seasonal effects", () => {
  it("each season has its kind", () => {
    expect(SEASON_FX).toEqual({
      spring: "petals",
      summer: "fireflies",
      autumn: "leaves",
      winter: "snow",
    });
    expect(count(true)).toBe(10);
    expect(count(false)).toBe(24);
  });
  it("the hash is stable, in [0, 1), and changes with each input", () => {
    expect(rand(7, 3, 2)).toBe(rand(7, 3, 2));
    for (let i = 0; i < 200; i++) {
      const r = rand(7, i, i % 5);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(1);
    }
    expect(rand(7, 3, 2)).not.toBe(rand(8, 3, 2));
    expect(rand(7, 3, 2)).not.toBe(rand(7, 4, 2));
    expect(rand(7, 3, 2)).not.toBe(rand(7, 3, 3));
  });
  it.each(["spring", "summer", "autumn", "winter"])(
    "%s: the same input gives the same frame; the motion loops",
    (s) => {
      const a = particles(s, 3.2, 300, 200, 24, 7);
      expect(particles(s, 3.2, 300, 200, 24, 7)).toEqual(a);
      expect(a).toHaveLength(24);
      expect(particles(s, 3.2, 300, 200, 24, 8)).not.toEqual(a);
      const later = particles(s, 3.2 + LOOP, 300, 200, 24, 7);
      a.forEach((p, i) => {
        expect(later[i].x).toBeCloseTo(p.x, 6);
        expect(later[i].y).toBeCloseTo(p.y, 6);
      });
      expect(particles(s, 4.2, 300, 200, 24, 7)).not.toEqual(a);
      for (const p of a) {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThan(300);
        expect(p.y).toBeGreaterThan(-8);
        expect(p.y).toBeLessThan(208);
        expect([0, 1]).toContain(p.layer);
        expect([0, 1]).toContain(p.frame);
        expect(p.pulse).toBeGreaterThanOrEqual(0);
        expect(p.pulse).toBeLessThanOrEqual(1);
      }
    },
  );
  it("falling kinds fall: y grows with time (inside one fall)", () => {
    for (const s of ["spring", "autumn", "winter"]) {
      const a = particles(s, 1, 300, 1000, 12, 7);
      const b = particles(s, 1.2, 300, 1000, 12, 7);
      const down = a.filter((p, i) => b[i].y > p.y).length;
      expect(down).toBeGreaterThanOrEqual(10); // a few wrap to the top in the step
    }
  });
  it("near particles are larger than far ones; light mode has its own colours", () => {
    const far = { x: 10.4, y: 10.6, layer: 0, frame: 0, pulse: 1 };
    const near = { ...far, layer: 1 };
    expect(pixelsOf("winter", "dark", far, threshold)).toEqual([
      [10, 11, "w", 0.7],
    ]);
    expect(pixelsOf("winter", "dark", near, threshold)).toHaveLength(5);
    expect(
      pixelsOf("winter", "light", near, threshold).every((p) => p[2] === "a"),
    ).toBe(true);
    expect(pixelsOf("spring", "dark", near, threshold)).toHaveLength(3);
    expect(pixelsOf("spring", "dark", far, threshold)[0][3]).toBe(0.6);
    expect(pixelsOf("autumn", "dark", near, threshold)).toHaveLength(5);
    expect(
      pixelsOf("autumn", "dark", { ...near, frame: 1 }, threshold),
    ).toHaveLength(4);
  });
  it("fireflies: dark mode halo in Bayer order, light mode solid with no halo, off when dim", () => {
    const p = { x: 20, y: 20, layer: 1, frame: 0, pulse: 1 };
    const dark = pixelsOf("summer", "dark", p, threshold);
    expect(dark[0]).toEqual([20, 20, "w", 1]);
    expect(dark.length).toBeGreaterThan(1);
    expect(dark.length).toBeLessThan(13);
    expect(pixelsOf("summer", "light", p, threshold)).toEqual([
      [20, 20, "k", 1],
      [21, 20, "s", 1],
    ]);
    expect(pixelsOf("summer", "light", { ...p, layer: 0 }, threshold)).toEqual([
      [20, 20, "s", 1],
    ]);
    expect(pixelsOf("summer", "dark", { ...p, pulse: 0.1 }, threshold)).toEqual(
      [],
    );
    const dim = pixelsOf("summer", "dark", { ...p, pulse: 0.3 }, threshold);
    expect(dim.length).toBeLessThan(dark.length);
  });
  it("the effect code uses no Math.random", () => {
    const src = readFileSync(
      new URL("../../src/lib/fx.js", import.meta.url),
      "utf8",
    );
    expect(src).not.toMatch(/Math\.random\s*\(/);
  });
});

describe("still frame face", () => {
  const L = fieldLayout(960, 600, 560, 0, { textRight: 200, navBottom: 40 });
  const ids = idMap(L, tilePolys(tiles));
  const n = tiles.length;
  const zero = () => new Float32Array(n);
  const centers = tiles.map(tileCenter);
  const tileAt = (px, py) => ids[py * L.cw + px];
  const faceAt = (px, py) => {
    const k = tileAt(px, py);
    const neck = tileAt(px - 8, py);
    return stillMask(L, ids, zero(), zero(), zero(), { centers, headTile: k, neckTile: neck, foodTile: -1, season: "winter" });
  };
  const plain = stillMask(L, ids, zero(), zero(), zero());
  const diff = (m) => m.reduce((s, v, i) => s + (v !== plain[i] ? 1 : 0), 0);
  it("draws the face where the zone is strong", () => {
    const m = faceAt(250, 100);
    expect(diff(m)).toBeGreaterThan(6); // two 2 x 2 eyes; the head tile is drawn by shade()
    expect(m.includes(INK)).toBe(true);
    expect(m.includes(SHINE)).toBe(true);
  });
  it("tile 0 can be the head and the food", () => {
    const k = tileAt(250, 100);
    const c0 = centers.slice();
    c0[0] = centers[k];
    const head0 = stillMask(L, ids, zero(), zero(), zero(), { centers: c0, headTile: 0, neckTile: tileAt(242, 100), foodTile: -1 });
    expect(diff(head0)).toBeGreaterThan(6);
    const f = tileAt(200, 120);
    c0[0] = centers[f];
    const food0 = stillMask(L, ids, zero(), zero(), zero(), { centers: c0, headTile: k, neckTile: tileAt(242, 100), foodTile: 0, season: "spring" });
    const noFood = stillMask(L, ids, zero(), zero(), zero(), { centers: c0, headTile: k, neckTile: tileAt(242, 100), foodTile: -1, season: "spring" });
    // The fruit is clipped to the real pixels of tile 0, so only the look of the eyes changes here.
    expect(food0.reduce((s, v, i) => s + (v !== noFood[i] ? 1 : 0), 0)).toBeGreaterThan(0);
  });
  it("the eyes stay inside the head tile", () => {
    for (const [x, y] of [[250, 100], [280, 120], [300, 90]]) {
      const k = tileAt(x, y);
      const m = faceAt(x, y);
      let changed = 0;
      for (let i = 0; i < m.length; i++)
        if (m[i] !== plain[i]) {
          changed++;
          expect(ids[i]).toBe(k);
        }
      expect(changed).toBeGreaterThan(0);
    }
  });
  // Pass 5: a round head or round body bead must fail here. Each snake tile must fill its
  // whole Spectre polygon: the lit pixels reach the outer arms as densely as the centre.
  it("head and body segments fill the whole tile polygon, not a round dot", () => {
    const k0 = tileAt(250, 100);
    const adjL = buildGraph(tiles).adj;
    const chain = [k0];
    while (chain.length < 6) {
      const last = chain.at(-1);
      const nxt = adjL[last].find((n) => !chain.includes(n) && ids.includes(n));
      chain.push(nxt);
    }
    const head = zero();
    const body = zero();
    head[chain[0]] = 1;
    const bs = [1, 0.8, 0.5, 0.3, 0.1];
    chain.slice(1).forEach((k, j) => (body[k] = bs[j]));
    // centers: so a shape rule that uses the distance from the centre would show here.
    const m = stillMask(L, ids, body, head, zero(), { centers });
    const Z = zones(L, 0);
    for (const k of chain) {
      const pix = [];
      for (let py = 1; py < L.ch - 1; py++)
        for (let px = 1; px < L.cw - 1; px++) {
          const i = py * L.cw + px;
          if (ids[i] !== k) continue;
          const gap = ids[i + 1] !== k || ids[i - 1] !== k || ids[i + L.cw] !== k || ids[i - L.cw] !== k;
          if (gap || smooth(0.15, 0.6, zoneStrength(Z, px, py)) < 0.99) continue;
          pix.push([px, py, m[i] === 100]);
        }
      expect(pix.length).toBeGreaterThan(20);
      const cx = pix.reduce((a, p) => a + p[0], 0) / pix.length;
      const cy = pix.reduce((a, p) => a + p[1], 0) / pix.length;
      const d = pix.map((p) => Math.hypot(p[0] - cx, p[1] - cy));
      const dmax = Math.max(...d);
      const dens = (sel) => {
        const g = pix.filter((_, j) => sel(d[j] / dmax));
        return g.filter((p) => p[2]).length / g.length;
      };
      const inner = dens((r) => r < 0.45);
      const outer = dens((r) => r > 0.65);
      if (head[k]) {
        expect(inner).toBe(1); // solid
        expect(outer).toBe(1);
      } else {
        expect(outer).toBeGreaterThan(0.25); // a round bead would leave the arms empty
        expect(outer / inner).toBeGreaterThan(0.6);
      }
    }
  });
  it("the GPU shader mirrors it: head and body pixels use no distance from the centre", () => {
    const glsl = readFileSync(new URL("../../src/scripts/field.js", import.meta.url), "utf8");
    const head = glsl.match(/if \(st\.g > 0\.04\) \{[^\n]*/)[0];
    expect(head).toContain("uAccent");
    expect(head).not.toMatch(/rr|length|distance|uSignal/);
    const body = glsl.match(/if \(st\.r > 0\.04\) \{[\s\S]*?return;\s*\}/)[0];
    expect(body).toContain("uAccent");
    expect(body).not.toMatch(/rr|length|distance/);
    expect(glsl).not.toMatch(/taperR|< 5\.2/);
  });
  it("never draws the face behind the text (calm zone)", () => {
    expect(diff(faceAt(12, 60))).toBe(0);
  });
});

describe("planned route ties", () => {
  it("takes the lowest tile index when two routes are equally short", () => {
    // A square: 0 - 1 - 3 and 0 - 2 - 3, plus a tail spur 4 off tile 0.
    const adj = [[1, 2, 4], [0, 3], [0, 3], [1, 2], [0]];
    const s = new Snake(adj, { seed: 1, startLen: 2 });
    s.body = [0, 4];
    s.occ = new Uint8Array([1, 0, 0, 0, 1]);
    s.food = 3;
    expect(s.path()).toEqual([1, 3]);
    // Reversed neighbour order: the same route.
    const t = new Snake([[4, 2, 1], [3, 0], [3, 0], [2, 1], [0]], { seed: 1, startLen: 2 });
    t.body = [0, 4];
    t.occ = new Uint8Array([1, 0, 0, 0, 1]);
    t.food = 3;
    expect(t.path()).toEqual([1, 3]);
  });
  it("tile 0 is a tile like any other: as food and in a tie", () => {
    // A square 4 - 0 - 2 and 4 - 3 - 2, a spur 1 off tile 4 for the tail. Head 4, food 2:
    // two routes, through 0 or through 3; tile 0 wins.
    const adj = [[4, 2], [4], [0, 3], [4, 2], [0, 3, 1]];
    const s = new Snake(adj, { seed: 1, startLen: 2 });
    s.body = [4, 1];
    s.occ = new Uint8Array([0, 1, 0, 0, 1]);
    s.food = 2;
    expect(s.path()).toEqual([0, 2]);
    s.food = 0;
    expect(s.path()).toEqual([0]);
  });
});

// Golden pictures: a hash of every code in a grid. A change to the drawing math changes the
// hash. When a change is on purpose, look at the picture, then put the new hash here.
import { createHash } from "node:crypto";
const sha = (v) => createHash("sha256").update(typeof v === "string" ? v : JSON.stringify(v)).digest("hex").slice(0, 16);
const round = (v) => Math.round(v * 1e6) / 1e6;

function overlayPicture() {
  const out = [];
  const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1], [Math.SQRT1_2, Math.SQRT1_2], [0.6, -0.8]];
  const looks = [[0, 0], [0.9, 0], [0, -0.9], [-0.6, 0.6]];
  for (const d of dirs)
    for (const look of looks)
      for (const [blink, tongue] of [[0, 0], [1, 0], [0, 0.2], [0, 0.5], [0, 0.9]]) {
        const O = { face: { c: [16.3, 15.7], d, look, s: 7, blink, tongue } };
        let row = "";
        for (let y = 4; y < 28; y++) for (let x = 4; x < 28; x++) row += overlay(x, y, O) + ",";
        out.push(row);
      }
  for (const season of ["spring", "summer", "autumn", "winter"]) {
    let row = "";
    for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) row += overlay(x, y, { fruit: { c: [5.6, 6.2], season } }) + ",";
    out.push(row);
  }
  for (const age of [0, 0.25, 0.5, 0.8, 0.99]) {
    let row = "";
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) row += overlay(x, y, { eat: { c: [11.7, 12.2], age } }) + ",";
    out.push(row);
  }
  return out;
}

function fxPicture() {
  const out = [];
  for (const season of ["spring", "summer", "autumn", "winter"])
    for (const mode of ["dark", "light"])
      for (const t of [0, 1.7, 9.3, 20.05]) {
        const ps = particles(season, t, 160, 90, 12, 7);
        out.push(ps.map((p) => [round(p.x), round(p.y), p.layer, p.frame, round(p.pulse)]));
        out.push(ps.flatMap((p) => pixelsOf(season, mode, p, threshold)));
      }
  return out;
}

describe("golden pictures", () => {
  it("overlay: faces in six directions, looks, blinks, tongues; fruits; sparkles", () => {
    expect(sha(overlayPicture())).toBe("01184111d69e7961");
  });
  it("seasonal particles and their pixels", () => {
    expect(sha(fxPicture())).toBe("3e4df90f66214999");
  });
  it("still frame with the face, the fruit and the route", () => {
    const L = fieldLayout(960, 600, 560, 0, { textRight: 200, navBottom: 40 });
    const adj = buildGraph(tiles).adj;
    const g = playStill(L, tiles, adj, 80, 3);
    const m = stillMask(L, idMap(L, tilePolys(tiles)), g.body, g.head, g.food, { ...g, centers: tiles.map(tileCenter), season: "spring" });
    expect(sha(Buffer.from(m).toString("base64"))).toBe("e1c5c205a0e63414");
  });
});

// Pass 5 bug: the food was sometimes drawn outside its tile (a 9 x 9 fruit on a small tile)
// or hidden in the fade band. Property test over many seeds and three screens.
describe("food: inside its tile, in the visible field, reachable", () => {
  const adjAll = buildGraph(tiles).adj;
  const centersAll = tiles.map(tileCenter);
  const screens = [
    ["desktop", fieldLayout(1440, 900, 760, 0, { textRight: 700, navBottom: 80, note: [1040, 630, 1330, 700] })],
    ["wide", fieldLayout(1920, 1080, 900, 0, { textRight: 900, navBottom: 80 })],
    ["phone", fieldLayout(390, 844, 700, 0)],
  ];
  for (const [name, L] of screens) {
    it(`${name}: every food over 30 seeds`, () => {
      const ids = idMap(L, tilePolys(tiles));
      const Z = zones(L, 0);
      const s = L.e / L.cell;
      const region = largestComponent(adjAll, (i) => inBox(L, centersAll[i]));
      expect(region.nodes.length).toBeGreaterThan(MIN_REGION);
      const weight = (l) => foodWeight(L, Z, toScreen(L, centersAll[region.nodes[l]]));
      let foods = 0;
      for (let seed = 1; seed <= 30; seed++) {
        const g = new Snake(region.adj, { seed, startLen: L.phone ? 4 : 5, maxLen: 10, growAt: 5, weight });
        let last = -2;
        for (let step = 0; step < 160; step++) {
          if (g.food >= 0 && g.food !== last) {
            last = g.food;
            foods++;
            const k = region.nodes[g.food];
            // Reachable: the food tile is in the region the snake plays on, and a free path
            // from the head exists or opens (the region is one connected piece).
            expect(region.nodes.includes(k)).toBe(true);
            const c = toScreen(L, centersAll[k]).map((v) => v / L.cell);
            // Visible: the whole sprite box is in the strong zone and on the canvas.
            expect(foodVisible(L, Z, c, s)).toBe(true);
            // Inside its tile: every fruit pixel the overlay draws is on the food tile.
            const O = { fruit: { c, season: "spring", s, tile: k } };
            let drawn = 0;
            for (let py = Math.floor(c[1]) - 6; py <= Math.floor(c[1]) + 6; py++)
              for (let px = Math.floor(c[0]) - 6; px <= Math.floor(c[0]) + 6; px++) {
                const id = ids[py * L.cw + px];
                if (overlay(px, py, O, id) >= 0) {
                  drawn++;
                  expect(id).toBe(k);
                }
              }
            expect(drawn).toBeGreaterThanOrEqual(12); // still reads as a fruit
          }
          g.step();
        }
      }
      expect(foods).toBeGreaterThan(30);
    });
  }
  it("without the clip, a 9 x 9 fruit on a small tile spills (the bug)", () => {
    const L = screens[2][1];
    const ids = idMap(L, tilePolys(tiles));
    const region = largestComponent(adjAll, (i) => inBox(L, centersAll[i]));
    let spills = 0;
    for (const k of region.nodes) {
      const c = toScreen(L, centersAll[k]).map((v) => v / L.cell);
      const O = { fruit: { c, season: "spring" } }; // no tile, no scale: the old fruit
      for (let dy = -4; dy <= 4; dy++)
        for (let dx = -4; dx <= 4; dx++) {
          const px = Math.floor(c[0]) + dx;
          const py = Math.floor(c[1]) + dy;
          if (overlay(px, py, O) >= 0 && ids[py * L.cw + px] !== k) spills++;
        }
    }
    expect(spills).toBeGreaterThan(0);
  });
  it("food never spawns in the fade band, and the small sprite is used on small tiles", () => {
    const L = screens[0][1];
    const Z = zones(L, 0);
    // Behind the text (calm) the weight is 0.
    expect(foodWeight(L, Z, [100, 300])).toBe(0);
    expect(foodWeight(L, Z, [1100, 300])).toBeGreaterThan(0.3);
    expect(fruitRows("spring", 4)).toHaveLength(9);
    expect(fruitRows("spring", 4)[0]).toBe(".........");
    expect(fruitRows("spring", 4)[2]).toBe("...lll...");
    expect(fruitRows("spring", 7)).toBe(FRUITS.spring);
    expect(fruitRows("nope", 4)[4]).toBe(`..${FRUITS_MINI.winter[2]}..`);
    expect(fruitCode("spring", 0, 0, 4)).toBe(INK);
    expect(fruitCode("spring", 3, 0, 4)).toBe(0); // outside the small sprite
    expect(MINI_FRUIT_S).toBe(6.5);
    // Off the canvas: not visible.
    expect(foodVisible(L, Z, [1, 50], 4)).toBe(false);
    expect(foodVisible(L, Z, [L.cw - 1, 50], 4)).toBe(false);
    // The box is h = 2 px to each side: the last column on the canvas still counts.
    expect(foodVisible(L, Z, [L.cw - 2.5, 90], 4)).toBe(true);
    expect(foodVisible(L, Z, [L.cw - 1.5, 90], 4)).toBe(false);
  });
});
