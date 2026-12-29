// The pictures of the river as checksums, at fixed moments of a fixed play. After a wanted change:
// look at the page first, then `npx vitest run test/unit/river-pictures.test.js -u`.
import { crc32 } from "node:zlib";
import { describe, it, expect } from "vitest";
import { T, grid } from "../../src/lib/animals/pixel.js";
import { send, stepDam } from "../../src/lib/river/dam.js";
import { RIVER } from "../../src/lib/river/layout.js";
import { createRiver, paintRiver, riverStill } from "../../src/lib/river/paint.js";
import { inPool, plain, point, stepPool, strike } from "../../src/lib/river/pool.js";
import { BEAVER, KINGFISHER } from "../../src/lib/river/sprites.js";

const sum = (g) => crc32(g.a).toString(16).padStart(8, "0");
const rows = (list) => Array.from({ length: Math.ceil(list.length / 8) }, (_, i) => list.slice(i * 8, i * 8 + 8).join(" "));
const count = (g, t) => g.a.reduce((n, v) => n + (v === t), 0);

it("the two animals", () => {
  expect([KINGFISHER, BEAVER].map((s) => [s.w, s.h, sum(s)])).toMatchSnapshot();
});

describe.each(["wide", "narrow"])("the river (%s)", (kind) => {
  const L = RIVER[kind];
  it("the first picture is the first moving frame", () => {
    const g = riverStill(kind), v = createRiver(kind), moving = grid(L.w, L.h);
    v.dam.log.y = L.up;
    paintRiver(v, moving);
    expect([g.w, g.h]).toEqual([L.w, L.h]);
    expect(sum(moving)).toBe(sum(g));
    expect(sum(g)).toMatchSnapshot();
  });
  it("a play: a real fix, a dive, a lucky fix, a second dive at the edge", () => {
    const v = createRiver(kind), g = grid(L.w, L.h), out = [];
    const dive = (x, y) => { [x, y] = inPool(L, x, y); strike(v.pool, x, y, plain(v.pool.f, x, y)); };
    for (let f = 0; f < 330; f++) {
      if (f === 5) send(v.dam, "real");
      if (f === 20) dive(L.pool.x1 * 0.4, L.pool.top + 62);
      if (f === 130) send(v.dam, "lucky");
      if (f === 150) dive(0, 0);
      if (f === 185) dive(L.pool.x1, L.pool.floor);
      if (f === 280) point(v.pool, 70, L.pool.top + 40, plain(v.pool.f, 70, L.pool.top + 40));
      stepPool(v.pool, 1 / 30);
      stepDam(v.dam, 1 / 30);
      if (f % 3) continue;
      paintRiver(v, g);
      out.push(sum(g));
    }
    expect(rows(out)).toMatchSnapshot();
  });
  it("a dam with more logs has calmer water", () => {
    const g = grid(L.w, L.h), v = createRiver(kind, { built: 4 });
    paintRiver(v, g);
    expect(v.dam.built).toBe(4);
    expect(sum(g)).toMatchSnapshot();
  });
  it("has the light on the rock beside a fall and on the logs, not where the ground goes out", () => {
    const { bg } = createRiver(kind), lit = [];
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (bg.a[y * L.w + x] === T.ray) lit.push([x, y]);
    const logs = lit.filter(([x, y]) => Math.abs(x - L.dam) < 50 && y > L.up - 6 && y < L.bed + 3);
    expect(logs.length).toBeGreaterThan(60);
    // The right half of the heap has most of it.
    expect(logs.filter(([x]) => x > L.dam).length).toBeGreaterThan(logs.length * 0.6);
    const falls = lit.filter(([x]) => [L.fall[0], L.last[0]].some((f) => x < f && x > f - 12));
    expect(falls.length).toBeGreaterThan(kind === "narrow" ? 120 : 20);
    // No row across the ground, and nothing at the right edge of the picture.
    const row = new Uint16Array(L.h);
    for (const [, y] of lit) row[y]++;
    expect(Math.max(...row)).toBeLessThan(L.w / 6);
    expect(lit.filter(([x, y]) => x > L.w - 5 && y > L.pool.top + 4)).toEqual([]);
  });
  it("a catch shows much more of the mark colour than the small ring", () => {
    const v = createRiver(kind), g = grid(L.w, L.h);
    paintRiver(v, g);
    const small = count(g, T.mark), [x, y] = inPool(L, 90, L.pool.top + 50);
    strike(v.pool, x, y, plain(v.pool.f, x, y));
    while (!v.pool.load.length || v.pool.bird.mode !== "sit") stepPool(v.pool, 1 / 60);
    paintRiver(v, g);
    expect(count(g, T.mark)).toBeGreaterThan(small + 25);
  });
});
