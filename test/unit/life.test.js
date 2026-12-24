// The planned route of the snake, the seasonal effects and the colours of the floor.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  buildGraph,
  largestComponent,
  tileCenter,
} from "../../src/lib/graph.js";
import { Snake } from "../../src/lib/snake.js";
import { patch } from "../../src/lib/spectre.js";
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

const tiles = patch(5, [-92, -58, 92, 100]);
const region = largestComponent(buildGraph(tiles).adj, (i) => {
  const [x, y] = tileCenter(tiles[i]);
  return x > -10 && x < 50 && y > -20 && y < 20;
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
  it("seasonal particles and their pixels", () => {
    expect(sha(fxPicture())).toBe("3e4df90f66214999");
  });
});

