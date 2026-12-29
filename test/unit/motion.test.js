// The rules of the motion: how a scene is built, the things in the air, the step into a scene and
// the trail on the floor. The pictures of the place are in motion-pictures.test.js.
import { crc32 } from "node:zlib";
import { describe, it, expect } from "vitest";
import { T } from "../../src/lib/animals/pixel.js";
import { LAYOUT } from "../../src/lib/animals/web.js";
import { HILL } from "../../src/lib/animals/hill.js";
import { DESK } from "../../src/lib/animals/desk.js";
import { KINDS, add, clear, countOf, createAir, drawOne, kindOf, push, stepAir } from "../../src/lib/motion/air.js";
import { built, hold, order, plates } from "../../src/lib/motion/gate.js";
import { cropOf, stepFrom } from "../../src/lib/motion/step.js";
import * as F from "../../src/lib/floor.js";

const LAYOUTS = { kumodesu: LAYOUT, murmel: HILL, saola: DESK };
const IDS = Object.keys(LAYOUTS);
const both = IDS.flatMap((id) => ["wide", "narrow"].map((kind) => [id, kind]));

describe("a scene builds itself", () => {
  it("starts when its top is a little inside the screen, and is ready long before it is at the top", () => {
    expect(built(940, 1000)).toBe(0);
    expect(built(2000, 1000)).toBe(0);
    expect(built(630, 1000)).toBeCloseTo(0.5);
    expect(built(320, 1000)).toBe(1);
    expect(built(-900, 1000)).toBe(1);
  });
  it.each(both)("%s, %s: words have their full ground from the start", (id, kind) => {
    const L = LAYOUTS[id][kind], when = order(id, L);
    for (const [x0, y0, x1, y1] of plates[id](L))
      for (let y = Math.max(0, y0); y < Math.min(L.h, y1); y++) for (let x = Math.max(0, x0); x < Math.min(L.w, x1); x++) expect(when[y * L.w + x]).toBe(0);
  });
  it.each(["wide", "narrow"])("the monitor of the saola (%s) is one of these grounds, with its frame", (kind) => {
    const [x, y, w, h] = DESK[kind].screen;
    expect(plates.saola(DESK[kind])).toEqual([[x - 6, y - 5, x + w + 6, y + h + 13]]);
    const when = order("saola", DESK[kind]), W = DESK[kind].w;
    expect(when[(y - 5) * W + x - 6]).toBe(0);
    expect(when[(y - 5) * W + x - 7]).toBeGreaterThan(0);
    expect(when[(y + h + 13) * W + x]).toBeGreaterThan(0);
  });
  it.each(["wide", "narrow"])("the name of each room (%s) has one", (kind) => {
    const L = HILL[kind];
    expect(plates.murmel(L)).toEqual(L.xs.map((x) => [x - 30, Math.round(L.top(x)) + L.deep + L.room[1], x + 30, Math.round(L.top(x)) + L.deep + L.room[1] + 20]));
  });
  it.each(both)("%s, %s: a part is missing at the start, more comes, and nothing is missing at the end", (id, kind) => {
    const L = LAYOUTS[id][kind], when = order(id, L);
    const left = [0, 0.2, 0.4, 0.6, 0.8, 1].map((u) => { const a = new Uint8Array(L.w * L.h).fill(5); hold(a, when, u); return a.reduce((n, v) => n + (v ? 1 : 0), 0) / a.length; });
    expect(left[0]).toBeLessThan(id === "kumodesu" ? 0.75 : 0.65);
    left.slice(1).forEach((v, i) => expect(v).toBeGreaterThan(left[i]));
    expect(left.at(-1)).toBe(1);
    expect(crc32(when).toString(16)).toMatchSnapshot();
  });
  it("the web grows out from the middle, and turns while it grows", () => {
    const L = LAYOUT.wide, when = order("kumodesu", L), [hx, hy] = L.hub;
    const at = (d, turn) => when[Math.round(hy + Math.sin(turn) * d * L.ry) * L.w + Math.round(hx + Math.cos(turn) * d * L.rx)];
    expect(at(0.1, 0)).toBe(0);
    expect(at(0.5, Math.PI)).toBeLessThan(at(0.9, Math.PI));
    expect(at(0.7, -Math.PI / 2 + 0.2)).toBeLessThan(at(0.7, 0));
    expect(at(1.1, Math.PI)).toBe(0);
  });
  it("the rooms are dug from the grass down, and the desk is laid from the floor up", () => {
    const hill = order("murmel", HILL.wide), W = HILL.wide.w, x = 20, top = Math.round(HILL.wide.top(x));
    expect(hill[(top + 1) * W + x]).toBe(0);
    expect(hill[(top + 10) * W + x]).toBeLessThan(hill[(top + 45) * W + x]);
    const desk = order("saola", DESK.wide);
    const mean = (y) => { let n = 0; for (let i = 0; i < 200; i++) n += desk[y * W + i]; return n / 200; };
    expect(mean(160)).toBeLessThan(mean(90));
    expect(mean(90)).toBeLessThan(mean(10));
    expect(desk[(DESK.wide.floor - 1) * W + 5]).toBe(0);
  });
});

describe("the things in the air", () => {
  it("each place has its own, and the canopy has those of the season", () => {
    expect(["earth", "wood", "river", "hill", "end", "else"].map((p) => kindOf(p, "winter"))).toEqual(["crumb", "spark", "drop", "page", "drop", "spark"]);
    expect([kindOf("canopy", "winter", 0.59), kindOf("canopy", "winter", 0.6), kindOf("canopy", "autumn", 0.9)]).toEqual(["flake", "dry", "leaf"]);
  });
  it.each(Object.keys(KINDS))("%s goes its way, and ends", (kind) => {
    const air = createAir();
    const p = add(air, kind, 100, 50, 30, -20);
    expect(p).toMatchObject({ kind, x: 100, y: 50, vx: 30, vy: -20, t: 0 });
    expect(p.life / KINDS[kind].life).toBeGreaterThan(0.74);
    expect(p.life / KINDS[kind].life).toBeLessThan(1.26);
    p.a = 1;
    p.life = 1;
    const way = [];
    for (let i = 0; i < 9; i++) { stepAir(air, 0.1); way.push([p.x, p.y, p.vx, p.vy].map((v) => +v.toFixed(2)).join(" ")); }
    expect(way).toMatchSnapshot();
    expect(air.list).toHaveLength(1);
    stepAir(air, 0.11);
    expect(air.list).toHaveLength(0);
    expect(air.t).toBeCloseTo(1.01);
  });
  it("there is a limit, and the oldest one goes first", () => {
    const air = createAir();
    for (let i = 0; i < 125; i++) add(air, "leaf", i, 0);
    expect([air.list.length, air.list[0].x, air.list.at(-1).x]).toEqual([120, 5, 124]);
    expect([air.list[0].vx, air.list[0].vy]).toEqual([0, 0]);
  });
  it("the cursor pushes only what is near it, and what is nearer more", () => {
    const air = createAir();
    for (const x of [0, 13, 26, 60]) add(air, "leaf", x, 0);
    push(air, 0, 0, 100, 40);
    expect(air.list.map((p) => [Math.round(p.vx), Math.round(p.vy)])).toEqual([[70, 28], [35, 14], [0, 0], [0, 0]]);
  });
  it("a quick move throws more than a slow one, with a limit", () => {
    expect(countOf(7, 0)).toBe(1);
    expect(countOf(21, 0)).toBe(3);
    expect(countOf(21, 320)).toBe(6);
    expect(countOf(21, 5000)).toBe(8);
    expect(countOf(400, 5000)).toBe(12);
  });
  it("nothing shows over a box of words, also not with one side of it", () => {
    const boxes = [[10, 10, 30, 20]];
    const at = (x, y) => clear({ x, y }, boxes);
    expect([at(20, 15), at(6, 15), at(30, 15), at(20, 6), at(20, 20)]).toEqual([false, false, false, false, false]);
    expect([at(5, 15), at(31, 15), at(20, 5), at(20, 21), clear({ x: 20, y: 15 }, [])]).toEqual([true, true, true, true, true]);
  });
  it.each(Object.keys(KINDS))("%s has a shape of more than one cell at each moment", (kind) => {
    const shapes = Array.from({ length: 24 }, (_, i) => {
      const cells = [];
      drawOne({ kind, x: 10.4, y: 20.6, a: i * 0.4 - 1, t: 0.9, life: 1 }, (x, y, w, h, t) => cells.push([x, y, w, h, t].join()));
      const area = cells.reduce((n, c) => { const [, , w, h] = c.split(",").map(Number); return n + w * h; }, 0);
      expect(area).toBeGreaterThan(2);
      return cells.join(" ");
    });
    expect(shapes).toMatchSnapshot();
  });
  it("a leaf in spring has the colour of the blossoms", () => {
    const seen = new Set();
    drawOne({ kind: "leaf", x: 0, y: 0, a: 0, t: 0, life: 1 }, (x, y, w, h, t) => seen.add(t));
    expect([...seen]).toEqual([T.bloom]);
  });
});

describe("the step into a scene", () => {
  const SIZE = { wide: [460, 182], narrow: [216, 188] };
  it.each(both)("%s, %s: the picture fills the screen", (id, kind) => {
    for (const [vw, vh, size] of [[1280, 800, 6], [1920, 1080, 6], [390, 844, 4], [320, 568, 4], [820, 1180, 6]]) {
      const k = cropOf(id, kind, SIZE[kind], [vw, vh], size);
      const cols = Math.ceil(vw / size), rows = Math.ceil(vh / size);
      expect([k.w, k.size]).toEqual([SIZE[kind][0], size]);
      expect(k.y).toBeGreaterThanOrEqual(0);
      expect(k.y + rows).toBeLessThanOrEqual(k.h);
      expect(k.h).toBeGreaterThanOrEqual(SIZE[kind][1]);
      if (cols < k.w) { expect(k.x).toBeGreaterThanOrEqual(0); expect(k.x + cols).toBeLessThanOrEqual(k.w); }
      expect(k).toMatchSnapshot(`${vw}`);
    }
  });
  it("the animal is above the words on a phone that stands, and beside them on one that lies", () => {
    const at = (vw, vh) => cropOf("kumodesu", "narrow", [216, 400], [vw, vh], 4);
    // The spider is at 108, 88. Upright it is in the middle; else at 32 percent, clear of the words.
    expect(at(320, 568)).toMatchObject({ x: 68, y: 57 });
    expect(at(568, 320)).toMatchObject({ x: 63, y: 48 });
    // Few rows (79 of 4 px) show more of the upper part than 80 rows.
    expect(at(700, 316)).toMatchObject({ y: 39 });
    expect(at(700, 320)).toMatchObject({ y: 48 });
    expect(at(640, 640)).toMatchObject({ x: 28, y: 53 });
    expect(at(641, 700)).toMatchObject({ x: 55, y: 1 });
  });
  it("starts exactly over the picture on the page", () => {
    const k = { x: 40, y: 10, size: 6 };
    expect(stepFrom({ left: -50, top: 120, width: 1380 }, 460, k)).toBe("translate(190px, 180px) scale(0.5)");
  });
});

describe("the trail on the floor", () => {
  it("goes out in about 1.5 s, in steps", () => {
    expect([0, 10, 249, 251, 749, 751, 1499, 1500, 9000].map(F.warmth)).toEqual([6, 6, 6, 5, 4, 3, 1, 0, 0]);
    expect(F.warmth(-50)).toBe(F.GLOW);
  });
  it("a quick move leaves no hole", () => {
    expect(F.between([0, 0], [30, 40], 10)).toEqual([[6, 8], [12, 16], [18, 24], [24, 32], [30, 40]]);
    expect(F.between([5, 5], [5, 5], 6)).toEqual([[5, 5]]);
    expect(F.between([0, 0], [4, 0], 6)).toEqual([[4, 0]]);
  });
  it("lights a tile less and less, and never the snake or its food", () => {
    const layout = F.LAYOUTS.tall, tiles = F.allTiles(layout), rows = layout.ends[0];
    const view = { ids: F.raster(tiles, -80, 160, rows), cols: 160, rows, left: -80, down: F.lay(layout, tiles, rows), tiles };
    const look = F.newLook(tiles.length);
    const k = tiles.findIndex((t, i) => view.down[i] && Math.abs(t.mid[0]) < 60 && t.mid[1] > 20);
    const count = () => {
      const n = {};
      for (let i = 0; i < view.ids.length; i++) if (view.ids[i] === k) { const c = F.cell(view, look, i % 160, Math.floor(i / 160)); n[c] = (n[c] ?? 0) + 1; }
      return n;
    };
    const cold = count();
    expect(cold[F.LIT]).toBeUndefined();
    const hot = Array.from({ length: F.GLOW }, (_, i) => { look.warm[k] = i + 1; return count(); });
    hot.slice(1).forEach((n, i) => expect(n[F.ACCENT + F.PALE]).toBeGreaterThan(hot[i][F.ACCENT + F.PALE]));
    const part = hot.at(-1)[F.ACCENT + F.PALE] / (hot.at(-1)[F.ACCENT + F.PALE] + hot.at(-1)[F.LIT]);
    expect(part).toBeGreaterThan(0.6);
    expect(part).toBeLessThan(0.8);
    look.order[k] = 0;
    expect(count()[F.ACCENT + F.PALE]).toBeUndefined();
    look.order[k] = -1;
    look.food[k] = 1;
    const fruit = count()[F.SIGNAL];
    expect(fruit).toBeGreaterThan(40);
    look.warm[k] = 0;
    expect(count()[F.SIGNAL]).toBe(fruit);
  });
});
