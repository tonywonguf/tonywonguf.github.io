// The shoal and the kingfisher: which fish it gets, and what a visitor sees before it dives.
import { describe, it, expect } from "vitest";
import { CATCH, FISH, RIVER, poolFloor } from "../../src/lib/river/layout.js";
import { bill, calls, createPool, diving, drift, inPool, jump, lively, perched, plain, point, stepPool, strike, swim, waved } from "../../src/lib/river/pool.js";

const DT = 1 / 60;
const at = (L) => inPool(L, L.pool.x1 * 0.4, L.pool.top + 55);
const steps = (p, s, each) => { for (let i = 0; i < Math.round(s / DT); i++) { stepPool(p, DT); each?.(i); } };
function hunt(L) {
  const p = createPool(L), [x, y] = at(L), hits = plain(p.f, x, y);
  strike(p, x, y, hits);
  return { p, x, y, hits, ids: hits.map((h) => h.index) };
}

describe("plain: the nearest fish without the engine", () => {
  it("the k nearest in order, and the lower number first when two are equally far", () => {
    const pts = [{ x: 3, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 0 }, { x: 0, y: 9 }];
    expect(plain(pts, 0, 0, 3)).toEqual([{ index: 1, distance: 1 }, { index: 2, distance: 1 }, { index: 0, distance: 3 }]);
    expect(plain(createPool(RIVER.wide).f, 50, 120)).toHaveLength(CATCH);
  });
});

describe.each(["wide", "narrow"])("the pool (%s)", (kind) => {
  const L = RIVER[kind];
  const inWater = (q) => q.x >= L.pool.x0 + 2 && q.x <= L.pool.x1 - 6 && q.y >= L.pool.top + 5 && q.y <= poolFloor(L, q.x) - 2 + 1e-9;

  it("2,000 fish swim, and all stay in the water", () => {
    const p = createPool(L);
    expect(p.f).toHaveLength(FISH);
    const was = p.f.map((q) => q.x);
    steps(p, 4);
    expect(p.f.every((q) => q.y <= L.pool.top + 5 || inWater(q))).toBe(true);
    expect(p.f.filter((q, i) => Math.abs(q.x - was[i]) > 1).length).toBeGreaterThan(FISH * 0.9);
  });
  it("the ring stays in the water, by itself and with a far pointer", () => {
    const p = createPool(L);
    for (p.t = 0; p.t < 60; p.t += 0.5) { const [x, y] = drift(p); expect(inPool(L, x, y)).toEqual([x, y]); }
    expect(inPool(L, -99, -99)).toEqual([L.pool.x0 + 14, L.pool.top + 12]);
    expect(inPool(L, 999, 999)).toEqual([L.pool.x1 - 22, L.pool.floor - 18]);
  });
  it("a pointer puts the small ring through the last of the nearest fish", () => {
    const p = createPool(L);
    p.lines = p.halo = 1;
    point(p, 60, 130, [{ index: 4, distance: 2 }, { index: 9, distance: 5 }]);
    expect(p).toMatchObject({ aim: [60, 130], hits: [4, 9], reach: 5, lines: 0, halo: 0 });
    point(p, 60, 130, []);
    expect(p.reach).toBe(0);
  });

  it("before the dive: a wave of light passes each fish in less than 250 ms", () => {
    const { p } = hunt(L);
    const lit = new Set();
    let s = 0;
    while (p.wave !== null) { stepPool(p, DT); s += DT; p.f.forEach((q, i) => { if (waved(p, q)) lit.add(i); }); expect(s).toBeLessThan(0.25); }
    expect(lit.size).toBe(FISH);
    expect(p.bird.mode).toBe("look");
    expect(waved(p, p.f[0])).toBe(false);
  });
  it("then a line goes to each of the nearest, and only then the bird leaves the branch", () => {
    const { p } = hunt(L);
    const still = p.f.map((q) => q.x);
    while (p.lines < 1) { expect(p.bird).toMatchObject({ mode: "look", x: L.perch[0], y: L.perch[1] }); stepPool(p, DT); }
    expect(perched(p)).toBe(true);
    expect([p.halo, p.grow]).toEqual([1, 1]);
    expect(p.f.map((q) => q.x)).toEqual(still);
    steps(p, 0.6 - p.bird.u);
    expect(p.bird.mode).toBe("down");
    expect(perched(p)).toBe(false);
    expect(diving(p)).toBe(true);
  });
  it("the bird brings up exactly the nearest fish as one bunch, and lets them go into the water", () => {
    const { p, x, y, ids } = hunt(L);
    let low = 0;
    while (!p.load.length) { stepPool(p, DT); if (p.bird.y > low) low = p.bird.y; }
    expect(low).toBeCloseTo(y);
    expect(p.bird.x).toBeCloseTo(x);
    expect(p.load).toEqual(ids);
    expect([p.aim, p.hits]).toEqual([null, []]);
    expect(p.f.filter((q) => q.held)).toHaveLength(CATCH);
    while (p.bird.mode !== "sit") { expect(p.bird.u).toBeLessThan(2); stepPool(p, DT); }
    expect([p.bird.x, p.bird.y]).toEqual(L.perch);
    steps(p, 0.5);
    const [bx, by] = bill(p);
    for (const i of ids) expect(Math.hypot(p.f[i].x - bx, p.f[i].y - by - 9)).toBeLessThan(15);
    const wide = ids.map((i) => p.f[i].x);
    expect(Math.max(...wide) - Math.min(...wide)).toBeGreaterThan(14);
    steps(p, 4);
    expect([p.load.length, p.f.some((q) => q.held || q.drop), Boolean(lively(p))]).toEqual([0, false, false]);
    expect(ids.every((i) => inWater(p.f[i]) || p.f[i].y === L.pool.top + 5)).toBe(true);
  });
  it("a second tap during the way up: the old catch falls, and the new one is right", () => {
    const { p } = hunt(L);
    while (p.bird.mode !== "up") stepPool(p, DT);
    steps(p, 0.2);
    const old = [...p.load], hits = plain(p.f, 40, L.pool.top + 40);
    strike(p, 40, L.pool.top + 40, hits);
    expect(perched(p)).toBe(false);
    expect(old.every((i) => p.f[i].drop && !p.f[i].held)).toBe(true);
    while (!p.load.length) stepPool(p, DT);
    expect(p.load).toEqual(hits.map((h) => h.index));
  });
  it("reduced motion: the lines and the fish at once, no wave, no dive", () => {
    const p = createPool(L), [x, y] = at(L), hits = plain(p.f, x, y);
    p.f[7].drop = p.f[8].held = true;
    jump(p, x, y, hits);
    expect(p.f.some((q) => q.drop || q.held)).toBe(false);
    expect(p).toMatchObject({ aim: [x, y], lines: 1, halo: 1, grow: 1, wave: null });
    expect(p.hits).toEqual(hits.map((h) => h.index));
    expect(perched(p)).toBe(true);
  });
  it("the fish near the catch swim away from it", () => {
    const { p, x, y } = hunt(L);
    while (!p.load.length) stepPool(p, DT);
    const near = p.f.map((q, i) => i).filter((i) => !p.f[i].held && Math.hypot(p.f[i].x - x, p.f[i].y - y) < 14);
    const mean = () => near.reduce((s, i) => s + Math.hypot(p.f[i].x - x, p.f[i].y - y), 0) / near.length;
    const before = mean();
    steps(p, 0.4);
    expect(mean()).toBeGreaterThan(before + 8);
    swim(p, 0);
  });
});

describe("the sign that the water can be tapped", () => {
  it.each(Object.keys(RIVER))("%s: two rings go out from the ring in the water, again and again, half a turn apart", (kind) => {
    const p = createPool(RIVER[kind]);
    expect(calls(p)).toEqual([]); // no ring in the water yet
    p.aim = [60, 90];
    const all = [];
    for (let i = 0; i < 120; i++) { stepPool(p, 1 / 30); all.push(calls(p)); }
    for (const [a, b] of all) {
      expect(a).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThan(1);
      expect(Math.abs(a - b)).toBeCloseTo(0.5);
    }
    const back = all.filter(([a], i) => i && a < all[i - 1][0]).length;
    expect(back).toBe(2); // one ring in two seconds
  });
  it("is not there while the bird works or lets its fish go, and not after the first touch", () => {
    const p = createPool(RIVER.wide);
    p.aim = [60, 90];
    p.bird.mode = "down";
    expect(calls(p)).toEqual([]);
    p.bird.mode = "sit";
    p.load = [1];
    expect(calls(p)).toEqual([]);
    p.load = [];
    expect(calls(p)).toHaveLength(2);
    p.call = false;
    expect(calls(p)).toEqual([]);
  });
});
