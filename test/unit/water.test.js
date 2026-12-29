// The water of the first screen: the field, how it stops, and its picture.
import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import * as F from "../../src/lib/floor.js";
import { Water, WATER, STEP, LIMIT, depth, lift, paint, shade } from "../../src/lib/water.js";
import starts from "../../src/content/floor.json";

/** An open window with one tile, or with a wall where wall(x, y) is true. */
const pond = (cols = 120, rows = 120, wall = () => false) => {
  const ids = Int16Array.from({ length: cols * rows }, (_, i) => (wall(i % cols, Math.floor(i / cols)) ? 1 : 0));
  return { ids, cols, rows, left: 0, down: Uint8Array.of(1, 0), tiles: [{ heart: [60.5, 60.5] }, { heart: [0, 0] }] };
};
const run = (water, n) => {
  for (let i = 0; i < n; i++) water.step();
  return water;
};
const drop = (view, places, n, set) => {
  const w = new Water(view, set);
  for (const p of places) w.drop(...p);
  return run(w, n);
};
/** The energy that the equation keeps when nothing is lost: of the speed, and of the slopes. */
const energy = ({ h, v, w, n, k, right, below }) => {
  let e = 0;
  for (let i = 0; i < n; i++) {
    e += v[i] * v[i];
    if (right[i]) e += k * right[i] * (h[i + 1] - h[i]) * (h[i + 1] + v[i + 1] - h[i] - v[i]);
    if (below[i]) e += k * below[i] * (h[i + w] - h[i]) * (h[i + w] + v[i + w] - h[i] - v[i]);
  }
  return e;
};
const top = (list) => list.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const real = Object.entries(F.LAYOUTS).map(([name, layout]) => {
  const tiles = F.allTiles(layout);
  const rows = layout.ends.at(-1);
  const cols = name === "tall" ? 196 : 428;
  const left = -cols / 2;
  const down = F.lay(layout, tiles, rows);
  return [name, { ids: F.raster(tiles, left, cols, rows), cols, rows, left, down, tiles }, layout];
});

describe("the field", () => {
  it("two fruits make the sum of what each one makes alone", () => {
    const view = pond(120, 120, (x, y) => x > 50 && x < 70 && y > 80);
    const [a, b] = [[40, 60], [76, 52]];
    const both = drop(view, [a, b], 35);
    const one = drop(view, [a], 35);
    const two = drop(view, [b], 35);
    let far = 0;
    let less = 0;
    both.h.forEach((v, i) => {
      far = Math.max(far, Math.abs(v - one.h[i] - two.h[i]));
      if (Math.abs(one.h[i]) > 0.02 && Math.abs(v) < Math.abs(one.h[i]) / 2) less++;
    });
    expect(far).toBeLessThan(1e-9);
    expect(less).toBeGreaterThan(20); // places where the second wave takes the first one away
  });
  it("a fruit that lands later joins the waves that run", () => {
    const w = drop(pond(), [[40, 60]], 15);
    w.drop(76, 60);
    run(w, 20);
    const one = drop(pond(), [[40, 60]], 35);
    const two = drop(pond(), [[76, 60]], 20);
    expect(top(w.h.map((v, i) => v - one.h[i] - two.h[i]))).toBeLessThan(1e-9);
  });
  it("a wave is the same in all four directions, and nearly round", () => {
    const w = drop(pond(121, 121), [[60, 60]], 30);
    const at = (x, y) => w.h[w.at(60 + x, 60 + y)];
    for (let d = 2; d < 50; d += 2) for (const e of [0, 6, 14]) {
      const all = [at(d, e), at(-d, e), at(d, -e), at(e, d), at(-e, -d)];
      expect(Math.max(...all) - Math.min(...all)).toBeLessThan(1e-9);
    }
    const crest = (dx, dy) => {
      let best = 0;
      for (let d = 10; d < 28; d++) if (at(Math.round(d * dx) * 2, Math.round(d * dy) * 2) > at(Math.round(best * dx) * 2, Math.round(best * dy) * 2) || !best) best = d;
      return best;
    };
    expect(Math.abs(crest(1, 0) - crest(Math.SQRT1_2, Math.SQRT1_2))).toBeLessThanOrEqual(1);
  });
  it("the front goes out at the speed of the settings", () => {
    const front = (n) => {
      const w = drop(pond(400, 60), [[60, 30]], n, { ...WATER, damping: 0, level: 0 });
      const most = top(w.h.slice(w.at(70, 30), w.at(399, 30)));
      for (let x = 398; x > 60; x -= 2) if (Math.abs(w.h[w.at(x, 30)]) > most / 4) return x;
    };
    const speed = (front(150) - front(75)) / (75 * STEP);
    expect(speed / WATER.speed).toBeGreaterThan(0.9);
    expect(speed / WATER.speed).toBeLessThan(1.1);
  });
  it("a fruit makes a strong first ring, then smaller ones", () => {
    const w = drop(pond(240, 240), [[120, 120]], 55);
    const line = Array.from({ length: 59 }, (_, d) => w.h[w.at(120 + 2 * d, 120)]);
    const tops = line.flatMap((v, d) => (d > 1 && Math.abs(v) > 0.02 && Math.abs(v) > Math.abs(line[d - 1]) && Math.abs(v) >= Math.abs(line[d + 1] ?? 0) ? [Math.abs(v)] : []));
    expect(tops.length).toBeGreaterThanOrEqual(3);
    expect(Math.max(...tops)).toBeGreaterThan(1.5 * Math.min(...tops));
  });
  it("without a push the energy falls in each step", () => {
    const w = drop(pond(120, 120, (x) => x > 90), [[60, 60]], 0);
    while (w.pushes.length) w.step();
    let last = energy(w);
    expect(last).toBeGreaterThan(0);
    for (let i = 0; i < 100 && w.moving; i++) {
      w.step();
      const now = energy(w);
      expect(now).toBeLessThan(last);
      last = now;
    }
  });
  it("it is stable at the largest step, also with no loss and a speed that is too high", () => {
    const w = drop(pond(), [[60, 60]], 0, { ...WATER, speed: 1e6, damping: 0, level: 0, shore: 0 });
    expect(w.k).toBe(LIMIT);
    run(w, 300);
    expect(top(w.h)).toBeLessThan(5);
    expect(new Water(pond()).k).toBeCloseTo((WATER.speed / 60 / 2) ** 2, 10);
  });
});

describe("walls, the snake and the end of the window", () => {
  it("no wave goes into a wall, and it runs around it", () => {
    const wall = (x, y) => x >= 60 && x < 70 && y > 30;
    const w = drop(pond(120, 120, wall), [[40, 90]], 100);
    w.each((i, a, b) => wall(2 * a + 1, 2 * b + 1) && expect(w.h[i]).toBe(0));
    let behind = 0;
    for (let y = 60; y < 118; y += 2) behind = Math.max(behind, Math.abs(w.h[w.at(90, y)]));
    expect(behind).toBeGreaterThan(0.001);
    expect(behind).toBeLessThan(top(drop(pond(), [[40, 90]], 100).h) + 0.2);
  });
  it("a wall sends a part of the wave back, and the end of the window sends nearly nothing", () => {
    const back = (view) => {
      const free = drop(pond(400, 200), [[80, 100]], 75);
      const w = drop(view, [[80, 100]], 75);
      let most = 0;
      for (let x = 70; x < 100; x += 2) most = Math.max(most, Math.abs(w.h[w.at(x, 100)] - free.h[free.at(x, 100)]));
      return most;
    };
    const shore = back(pond(400, 200, (x) => x >= 110));
    expect(shore).toBeGreaterThan(0.03);
    expect(back(pond(110, 200))).toBeLessThan(shore / 5);
  });
  it("the lower end of the window takes a wave in, as the end on the right does", () => {
    const right = drop(pond(110, 200), [[80, 100]], 75);
    const lower = drop(pond(200, 110), [[100, 80]], 75);
    for (let d = 0; d < 20; d += 2) expect(lower.h[lower.at(100, 80 + d)]).toBeCloseTo(right.h[right.at(80 + d, 100)], 9);
  });
  it("the snake slows a wave, and the water is open again when it is gone", () => {
    const view = pond(120, 120);
    view.ids.forEach((_, i) => i % 120 >= 70 && i % 120 < 90 && (view.ids[i] = 2));
    view.down = Uint8Array.of(1, 0, 1);
    const w = new Water(view);
    const before = [w.right.slice(), w.below.slice()];
    w.cover(Int16Array.of(-1, -1, 0));
    expect(w.open[w.at(80, 60)]).toBe(WATER.snake);
    expect(w.right[w.at(68, 60)]).toBe(WATER.snake);
    expect(w.open[w.at(60, 60)]).toBe(1);
    w.drop(50, 60);
    run(w, 42);
    const free = drop(view, [[50, 60]], 42);
    expect(Math.abs(w.h[w.at(96, 60)])).toBeLessThan(Math.abs(free.h[free.at(96, 60)]));
    w.cover(Int16Array.of(-1, -1, -1));
    expect([w.right, w.below]).toEqual(before);
  });
  it("the head leaves a wake that is much smaller than the wave of a fruit", () => {
    const w = new Water(pond());
    let most = 0;
    for (let s = 0; s < 8; s++) {
      w.trail(20 + 10 * s, 60);
      run(w, 5);
      most = Math.max(most, top(w.h));
    }
    let fruit = 0;
    const f = drop(pond(), [[60, 60]], 0);
    for (let i = 0; i < 30; i++) fruit = Math.max(fruit, top(run(f, 1).h));
    expect(most).toBeGreaterThan(0.01);
    expect(most).toBeLessThan(fruit / 3);
  });
});

describe("the end of the waves", () => {
  it("still water makes no step", () => {
    const w = run(new Water(pond()), 10);
    expect([w.moving, w.steps]).toEqual([false, 0]);
  });
  it.each(real)("%s: five fruits are still after 4 to 6 s, and all is zero then", (_, view, layout) => {
    const w = new Water(view);
    const ground = F.playground(view.tiles, (k) => view.down[k] === 1 && F.inside(view.tiles[k], view.cols / 2)).nodes;
    for (let n = 0; n < 5; n++) {
      const [x, y] = view.tiles[ground[(n * 37) % ground.length]].heart;
      w.drop(x - view.left, y);
    }
    while (w.moving && w.steps < 1000) w.step();
    expect(w.steps * STEP).toBeGreaterThan(4);
    expect(w.steps * STEP).toBeLessThan(6);
    expect([top(w.h), top(w.v), w.pushes.length]).toEqual([0, 0, 0]);
    expect(layout.boxes.length).toBeGreaterThan(0);
  });
});

describe("the picture", () => {
  const drawn = (view, look) => {
    const base = new Uint8Array(view.cols * view.rows);
    for (let y = 0, i = 0; y < view.rows; y++) for (let x = 0; x < view.cols; x++, i++) base[i] = F.cell(view, look, x, y);
    return base;
  };
  const scene = ([, view, layout]) => {
    const look = F.newLook(view.tiles.length, "autumn");
    const ground = F.playground(view.tiles, (k) => view.down[k] === 1 && F.inside(view.tiles[k], view.cols / 2)).nodes;
    const food = ground.find((k) => view.tiles[k].heart[1] > layout.ends[0] - 60);
    look.food[food] = 1;
    const base = drawn(view, look);
    const water = new Water(view);
    const [x, y] = view.tiles[food].heart;
    water.drop(x - view.left, y);
    const codes = base.slice();
    return { view, look, food, base, water, codes, draw: () => paint(view, look, water, base, codes) };
  };
  it.each(real)("%s: no cell of the clearing and no line of the shore changes, and light and shade show", (...args) => {
    const s = scene(args);
    const seen = new Set();
    let wrong = 0;
    for (let f = 0; f < 12; f++) {
      run(s.water, 6);
      s.draw();
      for (let i = 0; i < s.codes.length; i++) {
        if (s.codes[i] === s.base[i]) continue;
        const k = s.view.ids[i];
        if (k < 0 || !s.view.down[k] || s.base[i] === F.RIM || s.base[i] === F.LIPS) wrong++;
        seen.add(s.codes[i]);
      }
    }
    expect(wrong).toBe(0);
    for (const code of [F.CREST, F.GLEAM, F.TROUGH]) expect(seen).toContain(code);
  });
  it("still water gives the floor back, and draws nothing after that", () => {
    const s = scene(real[0]);
    run(s.water, 30);
    // The box holds each cell that changed.
    const [x0, y0, x1, y1] = s.draw();
    expect(s.codes).not.toEqual(s.base);
    s.codes.forEach((code, i) => {
      const [x, y] = [i % s.view.cols, Math.floor(i / s.view.cols)];
      if (code !== s.base[i] && !(x >= x0 && x < x1 && y >= y0 && y < y1)) throw new Error(`cell ${x},${y} is not in the box`);
    });
    expect((x1 - x0) * (y1 - y0)).toBeLessThan(s.base.length / 2);
    s.water.rest();
    s.draw();
    expect(s.codes).toEqual(s.base);
    s.codes.fill(99);
    expect(s.draw()).toBe(null);
    expect(s.codes.every((code) => code === 99)).toBe(true);
  });
  it("the fruit goes up and down by one cell as one piece", () => {
    const s = scene(real[0]);
    const [fx, fy] = s.view.tiles[s.food].heart.map(Math.floor);
    const at0 = (i) => (fy - 4 + Math.floor(i / 9)) * s.view.cols + fx - 4 + (i % 9) - s.view.left;
    const fruit = (codes, up) => Array.from({ length: 81 }, (_, i) => codes[at0(i) - up * s.view.cols]);
    // Not the corners, where the line of the tile can go through the box of the fruit.
    const [low, mid, high] = [-1, 0, 1].map((up) => fruit(s.view.ids, up));
    const own = mid.map((k, i) => [k, low[i], high[i]].every((v) => v === s.food));
    const still = fruit(s.base, 0).filter((code, i) => own[i] && code);
    const seen = new Set();
    for (let f = 0; f < 40; f++) {
      run(s.water, 1);
      s.draw();
      const [x, y] = s.view.tiles[s.food].heart;
      const up = lift(WATER, s.water.h[s.water.at(x - s.view.left, y)]);
      expect(fruit(s.codes, up).filter((_, i) => own[i] && s.base[at0(i)])).toEqual(still);
      seen.add(up);
    }
    expect([...seen].sort()).toEqual([-1, 0, 1]);
  });
  it("the snake floats by a cell, with its own cells", () => {
    const view = pond(40, 40);
    view.ids.forEach((_, i) => i % 40 > 9 && i % 40 < 30 && i > 400 && i < 1200 && (view.ids[i] = 2));
    view.down = Uint8Array.of(1, 0, 1);
    view.tiles.push({ heart: [20, 20] });
    const look = F.newLook(3);
    look.order[2] = 0;
    const base = new Uint8Array(1600).fill(F.SLAB);
    view.ids.forEach((k, i) => k === 2 && (base[i] = F.ACCENT));
    const w = new Water(view);
    const edge = (h) => {
      w.h.fill(h);
      const codes = base.slice();
      paint(view, look, w, base, codes);
      return Array.from({ length: 40 }, (_, y) => codes[y * 40 + 20]).indexOf(F.ACCENT);
    };
    expect([edge(0), edge(1), edge(-1)]).toEqual([11 - 1, 9, 11]);
  });
  it("a slope moves a line between two tiles by at most two cells", () => {
    const view = pond(40, 40);
    const base = new Uint8Array(1600).fill(F.ACCENT + F.PALE);
    for (let y = 0; y < 40; y++) base[y * 40 + 20] = F.RAY;
    const w = new Water(view);
    const at = (slope) => {
      w.each((i, a) => (w.h[i] = slope * (a - 10)));
      const codes = base.slice();
      paint(view, F.newLook(2), w, base, codes);
      return codes.indexOf(F.RAY, 800) - 800;
    };
    expect([at(0), at(0.2), at(-0.2), at(9), at(-9)]).toEqual([20, 19, 21, 18, 22]);
  });
});

describe("the light on a slope", () => {
  const view = pond(48, 48);
  /** The part of the cells in the middle with this code, on a plain with these slopes. */
  const part = (sx, sy, code, z = 0) => {
    const w = new Water(view);
    w.each((i, a, b) => (w.h[i] = z + sx * (a - 12) + sy * (b - 12)));
    const codes = new Uint8Array(48 * 48).fill(F.SLAB);
    paint(view, F.newLook(2), w, codes.slice(), codes);
    let n = 0;
    for (let y = 24; y < 26; y++) for (let x = 20; x < 28; x++) if (codes[y * 48 + x] === code) n++;
    return n / 16;
  };
  it("the side to the lower right has light, the other side has shade", () => {
    for (const [sx, sy] of [[0.15, 0], [0, 0.15]]) {
      expect(part(-sx, -sy, F.GLEAM)).toBeGreaterThan(0.2);
      expect(part(-sx, -sy, F.TROUGH)).toBe(0);
      expect(part(sx, sy, F.TROUGH)).toBeGreaterThan(0.2);
      expect(part(sx, sy, F.GLEAM)).toBe(0);
    }
    expect(part(0.15, -0.15, F.GLEAM) + part(0.15, -0.15, F.TROUGH)).toBeLessThan(0.3);
  });
  it("a high place has light and a low place has shade, without a slope", () => {
    expect([part(0, 0, F.GLEAM, 0.3) > 0.3, part(0, 0, F.TROUGH, -0.3) > 0.3, part(0, 0, F.SLAB, 0.01)]).toEqual([true, true, 1]);
  });
});

describe("golden pictures", () => {
  const sha = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);
  // The snake, a fruit and two waves that cross: after each part of a second, all cells.
  it.each(real.map((r, i) => [...r, ["37a9e9edca8edaa0", "30d5c73d35ba2832"][i]]))("%s: the waves of two fruits around the snake", (name, view, layout, gold) => {
    const { body, food } = starts[name];
    const look = F.newLook(view.tiles.length, "winter");
    body.forEach((k, i) => (look.order[k] = i));
    look.length = body.length;
    look.food[food] = 1;
    const base = new Uint8Array(view.cols * view.rows);
    for (let y = 0, i = 0; y < view.rows; y++) for (let x = 0; x < view.cols; x++, i++) base[i] = F.cell(view, look, x, y);
    const codes = base.slice();
    const water = new Water(view);
    water.cover(look.order);
    const seen = [];
    for (const [n, k] of [[0, food], [14, body[0]], [12], [14], [20], [200]]) {
      run(water, n);
      const [x, y] = view.tiles[k ?? body[2]].heart;
      if (k !== undefined) water.drop(x - view.left, y);
      if (n === 12) water.trail(x - view.left, y);
      seen.push(paint(view, look, water, base, codes), codes.join(""));
    }
    expect(sha(seen)).toBe(gold);
  });
  it("the settings", () => {
    expect(sha([WATER, STEP, LIMIT])).toBe("2f27d47425d75ffd");
  });
});

describe("shade", () => {
  const share = (tone, code) => Array.from({ length: 64 }, (_, i) => shade(depth(tone, WATER.low), (i + 0.5) / 64)).filter((c) => c === code).length / 64;
  it("a higher wave has more light, a lower one more shade, and flat water has none", () => {
    expect([share(0, F.GLEAM), share(0.04, F.GLEAM), share(-0.04, F.TROUGH)]).toEqual([0, 0, 0]);
    expect(share(0.6, F.GLEAM)).toBeGreaterThan(share(0.2, F.GLEAM));
    expect(share(0.2, F.GLEAM)).toBeGreaterThan(0.1);
    expect(share(-1, F.TROUGH)).toBeGreaterThan(share(-0.3, F.TROUGH));
    expect(share(-0.3, F.TROUGH)).toBeGreaterThan(0.1);
    expect(share(-3, F.GLEAM) + share(-3, F.CREST) + share(3, F.TROUGH)).toBe(0);
  });
  it("the color of the season is only on a high wave, and never on more than the half of it", () => {
    expect(share(0.6, F.CREST)).toBe(0);
    expect(share(1.5, F.CREST)).toBeGreaterThan(0.05);
    expect(share(1e6, F.CREST)).toBeLessThanOrEqual(0.5);
  });
});

describe("lift", () => {
  it("is one cell at most, up or down", () => {
    expect([-9, -0.4, -0.1, 0, 0.1, 0.4, 9].map((h) => lift(WATER, h) + 0)).toEqual([-1, -1, 0, 0, 0, 1, 1]);
  });
});
