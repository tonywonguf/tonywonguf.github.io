import { readFileSync } from "node:fs";
// The floor of the first screen: the layouts, the tiles, the drawing and the marks.
import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import * as F from "../../src/lib/floor.js";
import { Snake } from "../../src/lib/snake.js";
import starts from "../../src/content/floor.json";

const made = Object.fromEntries(Object.entries(F.LAYOUTS).map(([name, layout]) => [name, { layout, tiles: F.allTiles(layout) }]));
const groundOf = ({ layout, tiles }, width, rows = layout.ends[0]) => {
  const down = F.lay(layout, tiles, rows);
  return { down, ...F.playground(tiles, (i) => down[i] === 1 && F.inside(tiles[i], width / 2)) };
};
const viewOf = ({ layout, tiles }, cols = 200, rows = layout.ends[0]) => ({
  ids: F.raster(tiles, -cols / 2, cols, rows), cols, rows, left: -cols / 2, down: F.lay(layout, tiles, rows), tiles,
});
const codesOf = (view, look) => {
  const out = new Map();
  for (let y = 0; y < view.rows; y++)
    for (let x = 0; x < view.cols; x++) {
      const k = view.ids[y * view.cols + x];
      if (!out.has(k)) out.set(k, new Map());
      const c = F.cell(view, look, x, y);
      out.get(k).set(c, (out.get(k).get(c) ?? 0) + 1);
    }
  return out;
};

describe("the layouts", () => {
  it.each([["tall", 510], ["wide", 720]])("%s: the tiling has no hole on a screen of %i cells", (name, cols) => {
    const { layout, tiles } = made[name];
    expect(F.raster(tiles, -cols / 2, cols, layout.ends.at(-1)).includes(-1)).toBe(false);
  });
  it.each(["tall", "wide"])("%s: no tile that is down touches a box of words, at each height", (name) => {
    const { layout, tiles } = made[name];
    for (const rows of layout.ends) {
      const view = viewOf(made[name], 400, rows);
      const down = F.lay(layout, tiles, rows);
      for (const [x0, y0, x1, y1] of layout.boxes)
        for (let y = y0; y < y1; y++)
          for (let x = x0; x < x1; x++) {
            const k = view.ids[y * view.cols + x - view.left];
            expect(k < 0 || down[k] === 0).toBe(true);
          }
    }
  });
  it.each([["tall", 195], ["wide", 480]])("%s: the upper end is a rim of whole tiles behind the top bar, not a straight line", (name, width) => {
    const view = viewOf(made[name], width);
    // For each column, the first row with a tile that is down.
    const rim = Array.from({ length: view.cols }, (_, x) => {
      for (let y = 0; ; y++) if (view.down[view.ids[y * view.cols + x]] === 1) return y;
    });
    expect(Math.min(...rim)).toBeGreaterThan(0);
    expect(Math.max(...rim)).toBeLessThan(2.5 * F.EAVES);
    expect(new Set(rim).size).toBeGreaterThan(12);
    const flat = rim.filter((y, x) => x && y === rim[x - 1]);
    let longest = 0;
    rim.reduce((n, y, x) => (longest = Math.max(longest, y === rim[x - 1] ? n + 1 : 1), y === rim[x - 1] ? n + 1 : 1), 0);
    expect(flat.length).toBeLessThan(0.75 * rim.length);
    expect(longest).toBeLessThan(12);
    // Each of its tiles is whole.
    for (const k of new Set(view.ids.subarray(0, view.cols * 2 * F.EAVES))) if (view.down[k]) expect(Math.min(...view.tiles[k].poly.map((p) => p[1]))).toBeGreaterThan(1);
  });
  it.each(["tall", "wide"])("%s: a larger height only changes the rows of the lip", (name) => {
    const { layout, tiles } = made[name];
    const last = F.lay(layout, tiles, layout.ends.at(-1));
    for (const end of layout.ends)
      F.lay(layout, tiles, end).forEach((v, i) => {
        if (v !== last[i]) expect(Math.max(...tiles[i].poly.map((p) => p[1]))).toBeGreaterThan(end);
      });
  });
  it.each([["tall", 180], ["tall", 187], ["tall", 195], ["tall", 215], ["wide", 340], ["wide", 366], ["wide", 427], ["wide", 480]])(
    "%s, %i cells wide: the snake can go around all the words",
    (name, width) => {
      const { layout, tiles } = made[name];
      const turns = groundOf(made[name], width).nodes.map((k) => F.around(layout, tiles[k].mid)).sort((a, b) => a - b);
      const gaps = turns.map((a, i) => (i ? a - turns[i - 1] : a + 2 * Math.PI - turns.at(-1)));
      expect(Math.max(...gaps)).toBeLessThan(0.7);
    },
  );
  it("each screen names rows that its layout has, and the first one is complete", () => {
    expect(F.SCREENS[0]).toMatchObject({ c: 2, floor: "tall", rows: 342 });
    let floor = "";
    for (const s of F.SCREENS) {
      floor = s.floor ?? floor;
      expect(F.LAYOUTS[floor].ends).toContain(s.rows);
      if (floor === "wide") expect(Number(s.media.match(/min-width: (\d+)px/)[1])).toBeGreaterThanOrEqual(1020);
    }
  });
});

describe("the start of the snake", () => {
  it.each([["tall", 160], ["tall", 195], ["tall", 422], ["wide", 340], ["wide", 480]])("%s, %i cells wide: the body, the food and the route are on the ground", (name, width) => {
    const g = groundOf(made[name], width);
    const { body, food, route } = starts[name];
    const local = (list) => list.map((k) => g.local.get(k));
    expect([...local(body), ...local(route)].every((l) => l >= 0)).toBe(true);
    expect(route.at(-1)).toBe(food);
    const s = new Snake(g.adj, { body: local(body), food: g.local.get(food), startLen: 5 });
    expect(s.body).toEqual(local(body));
    expect(s.path()).toHaveLength(route.length);
  });
});

describe("playground", () => {
  const tiles = (adj) => adj.map((a) => ({ adj: a }));
  it("keeps the largest ring and leaves out dead ends and bridges", () => {
    // A ring 0-1-2-3, a tail 3-4, a bridge to the triangle 4-5-6.
    const t = tiles([[1, 3], [0, 2], [1, 3], [0, 2, 4], [3, 5, 6], [4, 6], [4, 5]]);
    const g = F.playground(t, () => true);
    expect(g.nodes).toEqual([0, 1, 2, 3]);
    expect(g.adj).toEqual([[1, 3], [0, 2], [1, 3], [0, 2]]);
    expect(g.local.get(2)).toBe(2);
    expect(F.playground(t, (i) => i !== 1).nodes).toEqual([4, 5, 6]);
  });
  it("two rings that share one tile are two playgrounds", () => {
    const t = tiles([[1, 2], [0, 2], [0, 1, 3, 4, 5], [2, 4], [2, 3, 5], [2, 4]]);
    expect(F.playground(t, () => true).nodes).toEqual([2, 3, 4, 5]);
  });
});

describe("inside", () => {
  it("needs the middle of the tile on the screen and below the top bar", () => {
    expect(F.inside({ mid: [98, 40] }, 100)).toBe(true);
    expect(F.inside({ mid: [-99, 40] }, 100)).toBe(false);
    expect(F.inside({ mid: [0, F.EAVES + 4] }, 100)).toBe(false);
    expect(F.inside({ mid: [0, F.EAVES + 5] }, 100)).toBe(true);
  });
});

describe("cell", () => {
  const view = viewOf(made.tall);
  const n = view.tiles.length;
  const { body, food, route } = starts.tall;
  const look = F.newLook(n, "winter");
  body.forEach((k, i) => (look.order[k] = i));
  look.length = body.length;
  look.food[food] = 1;
  route.forEach((k) => (look.route[k] = 1));
  const codes = codesOf(view, look);
  const has = (k, c) => codes.get(k).get(c) ?? 0;

  it("draws nothing on a tile that is not down, also not on its lines in the clearing", () => {
    const off = [...codes.keys()].filter((k) => k >= 0 && !view.down[k]);
    expect(off.length).toBeGreaterThan(20);
    for (const k of off) for (const c of codes.get(k).keys()) expect([0, F.LIPS]).toContain(c);
  });
  it("the head is solid and the tail is thin", () => {
    const share = (k) => has(k, F.ACCENT) / [...codes.get(k).values()].reduce((a, b) => a + b, 0);
    expect(share(body[0])).toBeGreaterThan(0.75);
    expect(share(body.at(-1))).toBeLessThan(0.6);
    expect(share(body.at(-1))).toBeGreaterThan(0.2);
  });
  it("the food is the fruit of the season on its tile, with no line and no hole around it", () => {
    const none = codesOf(view, { ...look, season: null });
    const plain = codesOf(view, { ...look, food: new Uint8Array(n), route: look.route.map((on, k) => (k === food ? 0 : on)) });
    expect(none).toEqual(plain);
    const size = (map) => [...map.values()].reduce((a, b) => a + b, 0);
    const art = F.FRUITS.winter.join("").replaceAll(".", "");
    const changed = size(codes.get(food)) - has(food, F.SLAB) - has(food, F.SPECK) - has(food, F.RAY) - has(food, 0);
    expect(changed).toBe(art.length);
    expect(has(food, F.SIGNAL)).toBe(art.replace(/[^f]/g, "").length);
    for (const k of view.tiles[food].adj) expect(codes.get(k)).toEqual(plain.get(k));
  });
  it("a crumb of the route is a small diamond of 13 cells", () => {
    expect(has(route[1], F.ACCENT)).toBe(13);
  });
  it("a meal shows in the body, a warm tile is brighter, and the pointer gives a line", () => {
    const free = [...codes.keys()].find((k) => k >= 0 && view.down[k] && look.order[k] < 0 && !look.route[k] && !look.food[k] && codes.get(k).get(F.SLAB) > 90);
    const berry = new Uint8Array(n);
    berry[body[2]] = 1;
    const warm = new Uint8Array(n);
    warm[free] = 1;
    const now = codesOf(view, { ...look, berry, warm, hot: free });
    expect(now.get(body[2]).get(F.SIGNAL)).toBe(25);
    expect(now.get(free).get(F.LIT)).toBeGreaterThan(50);
    expect(now.get(free).has(F.SLAB)).toBe(false);
    expect(now.get(free).get(F.ACCENT)).toBeGreaterThan(5);
    expect(has(free, F.ACCENT)).toBe(0);
  });
  it("the head fills its tile up to a line, and the tail leaves its tile behind a line", () => {
    const k = body[0];
    const [x, y] = view.tiles[k].heart;
    const at = (to) => codesOf(view, { ...look, head: { tile: k, x, y, dx: 1, dy: 0, to } }).get(k).get(F.ACCENT) ?? 0;
    expect(at(-99)).toBeLessThan(at(0));
    expect(at(0)).toBeLessThan(at(99));
    expect(at(99)).toBe(has(k, F.ACCENT));
    const old = route[1];
    const tail = (to) => codesOf(view, { ...look, route: new Uint8Array(n), tail: { tile: old, x: view.tiles[old].heart[0], y: view.tiles[old].heart[1], dx: 1, dy: 0, to } }).get(old).get(F.ACCENT) ?? 0;
    expect(tail(-99)).toBeGreaterThan(tail(0));
    expect(tail(99)).toBe(0);
  });
  it("eyes can be only on the first two tiles", () => {
    const place = (k) => view.ids.indexOf(k);
    const on = (k) => F.onFace(view, look, place(k) % view.cols, Math.floor(place(k) / view.cols));
    expect([on(body[0]), on(body[1]), on(body[2]), on(route[1])]).toEqual([true, true, false, false]);
  });
});

describe("crumbs", () => {
  it("a route shows one more tile each 22 ms, and nothing before it starts", () => {
    expect([-400, -1, 0, 21, 22, 109, 110, 9999].map((ms) => F.crumbs(ms, 5))).toEqual([0, 0, 0, 0, 1, 4, 5, 5]);
  });
});

describe("the fruit", () => {
  it("each season has a full 9 x 9 fruit", () => {
    expect(Object.keys(F.FRUITS)).toEqual(["spring", "summer", "autumn", "winter"]);
    for (const rows of Object.values(F.FRUITS)) {
      expect(rows).toHaveLength(9);
      for (const row of rows) expect(row).toMatch(/^[.flks]{9}$/);
      expect(rows.join("").match(/f/g).length).toBeGreaterThan(15);
    }
  });
});

describe("marks", () => {
  const face = { x: 10.5, y: 20.5, dx: 1, dy: 0, look: [0, 0], blink: false, tongue: 0, eat: null };
  it("two eyes of 4 x 4 across the way of the head, each with a pupil of 2 x 2", () => {
    const m = F.marks(face);
    expect(m).toHaveLength(32);
    expect(m.filter((p) => p[2] === F.INK)).toHaveLength(8);
    expect(m.every((p) => p[3] === 1)).toBe(true);
    const ys = m.map((p) => p[1]);
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([16, 25]);
  });
  it("the pupils follow the look, and a blink keeps one dark row", () => {
    const pupil = (look) => F.marks({ ...face, look }).filter((p) => p[2] === F.INK).map((p) => p[0]);
    expect(Math.min(...pupil([1, 0]))).toBe(Math.min(...pupil([0, 0])) + 1);
    expect(Math.min(...pupil([-1, 0]))).toBe(Math.min(...pupil([0, 0])) - 1);
    const shut = F.marks({ ...face, blink: true });
    expect(shut).toHaveLength(8);
    expect(shut.every((p) => p[2] === F.INK)).toBe(true);
  });
  it("the tongue comes out in front and has a fork when it is long", () => {
    const tongue = F.marks({ ...face, tongue: 0.5 }).filter((p) => p[3] === 0);
    expect(tongue).toHaveLength(7);
    expect(tongue.every((p) => p[0] >= 19 && p[2] === F.SIGNAL)).toBe(true);
    expect(new Set(tongue.map((p) => p[1]))).toEqual(new Set([19, 20, 21]));
    expect(F.marks({ ...face, tongue: 0.1 }).filter((p) => p[3] === 0)).toHaveLength(2);
  });
  it("the sparkle of a meal goes outward and ends", () => {
    const rays = (age) => F.marks({ ...face, eat: [40, 40, age] }).filter((p) => p[3] === 0);
    const far = (list) => Math.max(...list.map(([x, y]) => Math.hypot(x - 40, y - 40)));
    expect(rays(0).length).toBeGreaterThan(rays(0.8).length);
    expect(far(rays(0.7))).toBeGreaterThan(far(rays(0)));
    expect(rays(1)).toHaveLength(0);
  });
});

describe("weather", () => {
  const view = viewOf(made.tall);
  const { body, food } = starts.tall;
  const look = F.newLook(view.tiles.length, "winter");
  body.forEach((k, i) => (look.order[k] = i));
  look.food[food] = 1;
  it.each(["spring", "summer", "autumn", "winter"])("%s: only on bare tiles, at any time", (season) => {
    let all = 0;
    for (let t = 0; t < 24; t += 0.5)
      for (const [x, y, code] of F.weather(view, { ...look, season }, "dark", t, 24)) {
        const k = view.ids[y * view.cols + x - view.left];
        expect(view.down[k] === 1 && look.order[k] < 0 && !look.food[k]).toBe(true);
        expect(code).toBeGreaterThanOrEqual(F.ACCENT);
        expect(code).toBeLessThanOrEqual(F.SHINE + F.PALE);
        all++;
      }
    expect(all).toBeGreaterThan(50);
  });
  it("far flakes are pale, and the light set has no white snow", () => {
    const codes = (mode) => new Set([0, 3, 6, 9].flatMap((t) => F.weather(view, look, mode, t, 24).map((m) => m[2])));
    expect(codes("dark").has(F.SHINE + F.PALE)).toBe(true);
    expect([...codes("light")].sort()).toEqual([F.ACCENT, F.ACCENT + F.PALE]);
  });
});

describe("the way around the words", () => {
  const { layout } = made.tall;
  const [cx, cy, rx, ry] = layout.pond;
  const at = (turn, far = 1.15) => [cx + rx * far * Math.cos(turn), cy + ry * far * Math.sin(turn)];
  it("gives the place on the circle, clockwise on the screen", () => {
    expect(F.around(layout, at(0))).toBeCloseTo(0);
    expect(F.around(layout, at(1))).toBeCloseTo(1);
    expect(F.around(layout, at(-2))).toBeCloseTo(-2);
  });
  it("new food is a third of a circle ahead, near the clearing and on the screen", () => {
    const w = (from, turn, far, half = 120) => F.aheadWeight(layout, at(from), at(from + turn, far), half);
    expect(w(0, 1.8)).toBeGreaterThan(0);
    expect(w(2.5, 1.8)).toBeGreaterThan(0);
    expect(w(0, 1.1)).toBe(0);
    expect(w(0, 2.5)).toBe(0);
    expect(w(0, -1.8)).toBe(0);
    expect(w(0, 1.8)).toBeGreaterThan(w(0, 1.8, 1.6));
    expect(w(-1.8, 1.8, 1.15, 80)).toBe(0);
  });
});

describe("startFace", () => {
  it("looks along the neck, with the eyes on the food", () => {
    const tiles = [{ heart: [10, 10] }, { heart: [0, 10] }, { heart: [10, 40] }];
    expect(F.startFace(tiles, [0, 1], 2)).toEqual({ x: 10, y: 10, dx: 1, dy: 0, look: [0, 1], blink: false, tongue: 0, eat: null });
    expect(F.startFace(tiles, [0, 1], -1).look).toEqual([0, 0]);
  });
});

// One number for each picture. A change to the look must be a deliberate update here.
describe("the light of the season", () => {
  const view = viewOf(made.tall);
  const { body, food, route } = starts.tall;
  const lookOf = (snake) => {
    const look = F.newLook(view.tiles.length, "winter");
    snake.forEach((k, i) => (look.order[k] = i));
    look.length = Math.max(1, snake.length);
    return look;
  };
  const codes = (look) => { const out = new Uint8Array(view.cols * view.rows); for (let i = 0; i < out.length; i++) out[i] = F.cell(view, look, i % view.cols, Math.floor(i / view.cols)); return out; };
  const LIGHT = [F.RAY, F.RIM, F.SHADE];
  const id = (x, y) => (x < 0 || y < 0 || x >= view.cols || y >= view.rows ? -1 : view.ids[y * view.cols + x]);
  const down = (x, y) => { const k = id(x, y); return k >= 0 && view.down[k] === 1; };
  const each = (c, want, f) => c.forEach((v, i) => want.includes(v) && f(i % view.cols, Math.floor(i / view.cols), v));
  const bare = codes(lookOf([]));

  it("is never in the clearing: each lit cell is on a tile, so none is behind a word", () => {
    each(codes(lookOf(body)), LIGHT, (x, y) => expect(down(x, y), `${x},${y}`).toBe(true));
  });
  it("the rim is each edge of the floor on the right or the lower side", () => {
    let n = 0;
    for (let y = 0; y < view.rows - 1; y++)
      for (let x = 0; x < view.cols - 1; x++) {
        const edge = down(x, y) && (!down(x + 1, y) || !down(x, y + 1));
        if (edge) n++;
        expect(bare[y * view.cols + x] === F.RIM, `${x},${y}`).toBe(edge);
      }
    expect(n).toBeGreaterThan(400);
  });
  it("the fade ends DEPTH.edge steps from the open side, and it is thinner with each step", () => {
    const seen = Array(F.DEPTH.edge + 1).fill(0);
    const all = Array(F.DEPTH.edge + 1).fill(0);
    const far = (x, y) => { for (let d = 1; d <= 12; d++) if (x + d < view.cols && y + d < view.rows && !down(x + d, y + d)) return d; return 99; };
    for (let y = 0; y < view.rows; y++)
      for (let x = 0; x < view.cols; x++) {
        const c = bare[y * view.cols + x], d = far(x, y);
        if (!down(x, y) || c === F.RIM || c === 0) continue;
        if (d > F.DEPTH.edge) expect([F.RAY, F.SHADE], `${x},${y}`).not.toContain(c);
        else { all[d]++; seen[d] += c === F.RAY ? 1 : 0; }
      }
    const share = seen.map((n, d) => n / all[d]).slice(1);
    expect(share[0]).toBeGreaterThan(0.3);
    expect(share[0]).toBeLessThan(0.55);
    for (let d = 1; d < share.length; d++) expect(share[d]).toBeLessThan(share[d - 1] + 0.03);
    expect(share.at(-1)).toBeLessThan(0.12);
  });
  it("a light page has more shade than a dark page has fade, so it needs no rim", () => {
    const n = (code) => bare.reduce((s, v) => s + (v === code ? 1 : 0), 0);
    expect(n(F.SHADE) / n(F.RAY)).toBeGreaterThan(0.6);
    expect(n(F.SHADE) / n(F.RAY)).toBeLessThan(1.4);
  });
  it("the snake has a rim, and more than DEPTH.shine steps from it the floor is as before", () => {
    const look = lookOf(body);
    const lit = codes(look);
    const snake = (x, y) => { const k = id(x, y); return k >= 0 ? look.order[k] : -1; };
    let rim = 0;
    for (let y = 0; y < view.rows - 1; y++)
      for (let x = 0; x < view.cols - 1; x++) {
        const c = lit[y * view.cols + x];
        if (snake(x, y) >= 0) {
          const edge = snake(x + 1, y) < 0 || snake(x, y + 1) < 0;
          expect(c === F.RAY, `${x},${y}`).toBe(edge);
          if (edge) rim++;
          continue;
        }
        // The gap on the upper left side of the snake is a line of the snake, not floor.
        if (snake(x + 1, y) >= 0 || snake(x, y + 1) >= 0) { expect(c).toBe(0); continue; }
        let d = 1;
        while (d <= F.DEPTH.shine && snake(x - d, y - d) < 0) d++;
        if (d > F.DEPTH.shine) { expect(c, `${x},${y}`).toBe(bare[y * view.cols + x]); continue; }
      }
    expect(rim).toBeGreaterThan(100);
  });
  it("the shine beside the head is strong, and beside the same tile as the tail it is weak", () => {
    const extra = (snake) => codes(lookOf(snake)).reduce((n, c, i) => {
      const [x, y] = [i % view.cols, Math.floor(i / view.cols)];
      if (c !== F.RAY || bare[i] === F.RAY || id(x, y) === body[0]) return n;
      // Only the cells that lie beside this one tile.
      let d = 1;
      while (d <= F.DEPTH.shine && !snake.includes(id(x - d, y - d))) d++;
      return n + (d <= F.DEPTH.shine && !snake.includes(id(x, y)) && id(x - d, y - d) === body[0] ? 1 : 0);
    }, 0);
    const [head, tail] = [extra(body), extra([...body].reverse())];
    expect(head).toBeGreaterThan(15);
    expect(tail).toBeLessThan(head / 3);
  });
  it("the shine moves with the snake", () => {
    const one = codes(lookOf(body)), two = codes(lookOf([route[0], ...body.slice(0, -1)]));
    const at = (c) => new Set([...c.keys()].filter((i) => c[i] === F.RAY && bare[i] !== F.RAY));
    const [a, b] = [at(one), at(two)];
    expect([...b].filter((i) => !a.has(i)).length).toBeGreaterThan(20);
    expect([...a].filter((i) => !b.has(i)).length).toBeGreaterThan(20);
  });
  it("a cell changes only with its own tile or a neighbor of it, so the live floor leaves no old light", () => {
    for (const { tiles, layout } of Object.values(made)) {
      const v = { ...viewOf({ tiles, layout }, 300) };
      const draw = (snake) => {
        const look = F.newLook(tiles.length, "winter");
        snake.forEach((k, i) => (look.order[k] = i));
        look.length = 2;
        return Array.from({ length: v.ids.length }, (_, i) => F.cell(v, look, i % v.cols, Math.floor(i / v.cols)));
      };
      const none = draw([]);
      let lit = 0;
      for (const k of new Set(v.ids)) {
        if (k < 0 || !v.down[k] || k % 7) continue;
        const near = new Set([k, ...tiles[k].adj]);
        draw([k]).forEach((c, i) => {
          if (c === none[i]) return;
          if (c === F.RAY) lit++;
          const by = [i, i + 1, i + v.cols].map((n) => v.ids[n]);
          expect(by.some((n) => near.has(n)), `${k}: ${i}`).toBe(true);
        });
      }
      expect(lit).toBeGreaterThan(100);
    }
  });
  it("the shine does not go around the side of a window", () => {
    const small = { ...view, cols: 60, rows: 200, ids: F.raster(view.tiles, -100, 60, 200) };
    const draw = (snake) => Array.from({ length: 60 * 200 }, (_, i) => F.cell(small, lookOf(snake), i % 60, Math.floor(i / 60)));
    const none = draw([]);
    const side = new Set(Array.from({ length: 200 }, (_, y) => small.ids[y * 60 + 59]).filter((k) => k >= 0 && small.down[k]));
    expect(side.size).toBeGreaterThan(1);
    for (const k of side) draw([k]).forEach((c, i) => i % 60 < 20 && expect(c, `${k}: ${i}`).toBe(none[i]));
  });
  it("leaves the food and the route as they are", () => {
    const look = lookOf(body);
    look.food[food] = 1;
    route.forEach((k) => (look.route[k] = 1));
    const got = codesOf(view, look);
    for (const c of got.get(food).keys()) expect([F.RAY, F.SHADE]).not.toContain(c);
    expect(got.get(route[1]).get(F.ACCENT)).toBe(13);
  });
  it("the edge of a window is not an edge of the floor", () => {
    expect(view.left).toBe(-100);
    const small = { ...view, cols: 40, rows: 90, ids: F.raster(view.tiles, -100, 40, 90) };
    let n = 0;
    for (let y = 0; y < 90; y++)
      for (let x = 0; x < 40; x++) {
        const c = F.cell(small, lookOf([]), x, y);
        if (!LIGHT.includes(c)) continue;
        n++;
        expect(LIGHT, `${x},${y}`).toContain(bare[y * view.cols + x]);
      }
    expect(n).toBeGreaterThan(20);
  });
});

describe("the still picture", () => {
  // Chrome counts the largest picture or text for the speed of the page. On a phone of 412 px the
  // floor shows 206 cells, and the name has 32,448 px: no picture of the floor may be near that.
  it("each picture of the phone floor is smaller than the name", () => {
    const css = readFileSync("public/floor/tall.css", "utf8");
    const sizes = [...css.matchAll(/image\/png;base64,([^)]+)\)/g)].map(([, b]) => {
      const png = Buffer.from(b, "base64");
      return Math.min(png.readUInt32BE(16), 206) * png.readUInt32BE(20);
    });
    expect(sizes.length).toBeGreaterThan(14);
    expect(Math.max(...sizes)).toBeLessThan(32000); // the name has 32448 in Chrome
  });
});

describe("golden pictures", () => {
  const sha = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);
  const round = (list) => list.map((v) => Math.round(v * 1000) / 1000);
  it("the layouts, the screens and the fruit", () => {
    expect(sha([F.LAYOUTS, F.SCREENS, F.FRUITS, F.STRENGTH, F.LIP])).toBe("e896e47338e33f69");
  });
  it.each([["tall", 195, "3b39d8055ea0ca0e"], ["wide", 427, "1cd3f738bdbaaeb3"]])("%s: the tiles, the ground and each cell of the start", (name, width, gold) => {
    const { layout, tiles } = made[name];
    const g = groundOf(made[name], width);
    const view = viewOf(made[name], width + 1);
    const { body, food, route } = starts[name];
    const look = F.newLook(tiles.length, "autumn");
    body.forEach((k, i) => (look.order[k] = i));
    look.length = body.length;
    look.food[food] = 1;
    look.berry[body[3]] = 1;
    look.hot = g.nodes[60];
    route.forEach((k) => (look.route[k] = 1));
    const [a, b] = [tiles[body[1]].heart, tiles[body[0]].heart];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    look.head = { tile: body[0], x: b[0], y: b[1], dx: (b[0] - a[0]) / d, dy: (b[1] - a[1]) / d, to: 2 };
    const cells = [];
    for (let y = 0; y < view.rows; y++) for (let x = 0; x < view.cols; x++) cells.push(F.cell(view, look, x, y));
    const places = tiles.map((t) => round([...t.mid, ...t.heart, ...t.poly[7], F.around(layout, t.mid)]));
    const weights = g.nodes.map((k) => round([F.aheadWeight(layout, tiles[body[0]].mid, tiles[k].mid, width / 2)]));
    expect(sha([places, g.nodes, g.adj, cells.join(""), weights])).toBe(gold);
  });
  it("faces in eight directions, with a look, a blink, a tongue and a sparkle", () => {
    const faces = Array.from({ length: 8 }, (_, i) => {
      const a = (i * Math.PI) / 4 + 0.2;
      return F.marks({ x: 40.3, y: 50.7, dx: Math.cos(a), dy: Math.sin(a), look: [Math.cos(3 * a), Math.sin(3 * a)], blink: i === 3, tongue: i / 8, eat: i % 2 ? [60.2, 70.9, i / 8] : null });
    });
    expect(sha(faces)).toBe("2f563e21af4f4405");
  });
  it("the weather of each season in each mode", () => {
    const view = viewOf(made.wide, 300);
    const all = Object.keys(F.FRUITS).flatMap((season) => ["dark", "light"].map((mode) => F.weather(view, F.newLook(view.tiles.length, season), mode, 7.3, 24)));
    expect(sha(all)).toBe("11b82e14dcf8bfd7");
  });
});
