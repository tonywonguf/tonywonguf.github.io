// The water of the first screen: the field, how it stops, and its picture.
import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import * as F from "../../src/lib/floor.js";
import { Surface, Water, WATER, STEP, LIMIT, level, paint } from "../../src/lib/water.js";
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
    const end = back(pond(110, 200));
    expect(shore).toBeGreaterThan(0.1);
    expect(end).toBeLessThan(shore / 2);
    // What comes back from the end is so low that no cell shows it.
    expect(level(WATER, end, 0)).toBe(0);
    expect(level(WATER, end, 1)).toBe(0);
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
  /** The floor with three fruits that land one after the other. */
  const scene = ([, view]) => {
    const look = F.newLook(view.tiles.length, "autumn");
    const ground = F.playground(view.tiles, (k) => view.down[k] === 1 && F.inside(view.tiles[k], view.cols / 2)).nodes;
    const base = drawn(view, look);
    const water = new Water(view);
    const codes = base.slice();
    const fall = (n) => {
      const [x, y] = view.tiles[ground[(n * 37) % ground.length]].heart;
      water.drop(x - view.left, y);
    };
    return { view, look, base, water, codes, fall, draw: () => paint(view, water, base, codes) };
  };
  it.each(real)("%s: only bare tiles and the lines between them change, and only to the three tones of the water", (...args) => {
    const s = scene(args);
    const seen = new Set();
    let wrong = 0;
    s.fall(1);
    s.fall(2);
    for (let f = 0; f < 60; f++) {
      run(s.water, 1);
      s.draw();
      for (let i = 0; i < s.codes.length; i++) {
        const [code, was] = [s.codes[i], s.base[i]];
        if (code === was) continue;
        const k = s.view.ids[i];
        if (k < 0 || !s.view.down[k] || ![0, F.SLAB, F.SPECK].includes(was) || (code === F.TROUGH && was === 0)) wrong++;
        seen.add(code);
      }
    }
    expect(wrong).toBe(0);
    expect([...seen].sort((a, b) => a - b)).toEqual([F.CREST, F.WAVE, F.TROUGH]);
  });
  it.each(real)("%s: no cell changes and goes back in less than WATER.hold frames, while three waves cross", (...args) => {
    const s = scene(args);
    const before = s.codes.slice(); // the code of a cell before its last change
    const since = new Int32Array(s.codes.length).fill(-99);
    let last = s.codes.slice();
    let quick = 0;
    let changes = 0;
    for (let f = 0; f < 200; f++) {
      if (f % 25 === 0 && f < 75) s.fall(f / 25);
      run(s.water, 1);
      s.draw();
      for (let i = 0; i < last.length; i++) {
        if (s.codes[i] === last[i]) continue;
        changes++;
        if (s.codes[i] === before[i] && f - since[i] < WATER.hold) quick++;
        before[i] = last[i];
        since[i] = f;
      }
      last = s.codes.slice();
    }
    expect(changes).toBeGreaterThan(10000);
    expect(quick).toBe(0);
  });
  it("a ring is one curve: no line of a tile cuts it", () => {
    const view = pond(140, 140);
    const base = new Uint8Array(140 * 140).fill(F.SLAB);
    for (let i = 0; i < base.length; i++) if (i % 9 === 0 || Math.floor(i / 140) % 11 === 0) base[i] = 0;
    const w = new Water(view);
    w.drop(70, 70);
    const codes = base.slice();
    for (let f = 0; f < 32; f++) {
      run(w, 1);
      paint(view, w, base, codes);
    }
    for (let turn = 0; turn < 360; turn += 2) {
      const [dx, dy] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
      const line = Array.from({ length: 40 }, (_, d) => codes[Math.floor(70 + (18 + d) * dy) * 140 + Math.floor(70 + (18 + d) * dx)]);
      const ring = line.map((c) => (c === F.WAVE || c === F.CREST ? "o" : ".")).join("");
      expect(ring, `${turn} degrees`).toMatch(/o{4,}/);
      expect(ring.match(/o+/g).length, `${turn} degrees`).toBe(1);
    }
  });
  it("still water gives the floor back, and draws nothing after that", () => {
    const s = scene(real[0]);
    s.fall(1);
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
  it("the snake, the fruit, the shore and the light of the season stay above the water", () => {
    const view = pond(48, 48);
    const w = new Water(view);
    const after = (h, code) => {
      w.h.fill(h);
      const base = new Uint8Array(48 * 48).fill(code);
      const codes = base.slice();
      w.state.fill(0);
      paint(view, w, base, codes);
      return codes[24 * 48 + 24];
    };
    for (const code of [F.LIPS, F.RIM, F.RAY, F.SHADE, F.ACCENT, F.SIGNAL, F.INK, F.SHINE]) expect([after(1, code), after(-1, code)]).toEqual([code, code]);
    for (const code of [F.SLAB, F.SPECK, F.LIT, F.ACCENT + F.PALE]) expect([after(1, code), after(0.2, code), after(-1, code)]).toEqual([F.CREST, F.WAVE, F.TROUGH]);
    expect([after(1, 0), after(0.2, 0), after(-1, 0)]).toEqual([F.CREST, F.WAVE, 0]);
  });
});

describe("the steps of a cell", () => {
  const [low, wave, crest] = WATER.steps;
  it("a cell needs less height to keep its step than to get it", () => {
    const at = (h) => [-1, 0, 1, 2].map((was) => level(WATER, h, was));
    expect(at(0)).toEqual([0, 0, 0, 0]);
    expect(at(wave * 0.99)).toEqual([0, 0, 1, 1]);
    expect(at(wave)).toEqual([1, 1, 1, 1]);
    expect(at(wave * WATER.stay * 0.99)).toEqual([0, 0, 0, 0]);
    expect(at(crest * 0.99)).toEqual([1, 1, 1, 2]);
    expect(at(crest)).toEqual([2, 2, 2, 2]);
    expect(at(crest * WATER.stay * 0.99)).toEqual([1, 1, 1, 1]);
    expect(at(-low)).toEqual([-1, -1, -1, -1]);
    expect(at(-low * 0.99)).toEqual([-1, 0, 0, 0]);
    expect(at(-low * WATER.stay * 0.99)).toEqual([0, 0, 0, 0]);
  });
  it("the water lifts a fruit by one cell at most, and it needs less height to keep it there", () => {
    const w = new Water(pond());
    const up = (h, was) => (w.h.fill(h), w.lift(60, 60, was));
    const f = WATER.float;
    expect([up(9, 0), up(-9, 0), up(0, 0), up(0, 1)]).toEqual([1, -1, 0, 0]);
    expect([up(f, 0), up(0.99 * f, 0), up(0.99 * f, 1), up(0.99 * f, -1), up(-0.99 * f, -1), up(0.99 * WATER.stay * f, 1)]).toEqual([1, 0, 1, 0, -1, 0]);
  });
});

describe("the water on the live floor", () => {
  const MS = 1000 * STEP;
  const live = (n = 1) => {
    const view = { ...pond(), left: -60 };
    view.tiles = [{ heart: [0.5, 60.5] }, { heart: [0, 0] }];
    const look = { order: Int16Array.of(-1, -1), food: Uint8Array.of(n, 0), up: new Int8Array(2) };
    const marked = [];
    return { view, look, marked, s: new Surface(view, (k) => marked.push(k)) };
  };
  it("still water plays no time", () => {
    const { s, look } = live();
    expect([s.moving, s.flow(look, 5000), s.water.steps]).toEqual([false, false, 0]);
  });
  it("a fruit falls on the heart of its tile, and its first step comes at once", () => {
    const { s, look, view } = live();
    s.splash(0, look, 9000);
    expect([s.moving, s.water.steps]).toEqual([true, 1]);
    const same = new Water(view);
    same.drop(60.5, 60.5);
    same.step();
    expect(s.water.h).toEqual(same.h);
  });
  it("a part of a fruit makes a wave with that part of the height, and the snake slows it", () => {
    const [whole, half] = [live(), live()];
    whole.s.splash(0, whole.look, 0);
    half.look.order[0] = 0;
    half.s.splash(0, half.look, 0, 0.5);
    const i = whole.s.water.at(60, 60);
    expect(half.s.water.h[i]).toBeCloseTo(whole.s.water.h[i] / 2, 9);
    expect(half.s.water.open[i]).toBe(WATER.snake);
    half.s.cover(Int16Array.of(-1, -1)); // the snake went away
    expect(half.s.water.open[i]).toBe(1);
  });
  it("it plays one step for each 1/60 s, and no more than 0.1 s after a long gap", () => {
    const { s, look } = live();
    s.splash(0, look, 1000);
    expect(s.flow(look, 1000 + 0.5 * MS)).toBe(false);
    expect(s.flow(look, 1000 + MS)).toBe(true);
    expect(s.water.steps).toBe(2);
    s.flow(look, 1000 + 4 * MS);
    expect(s.water.steps).toBe(5);
    s.flow(look, 60000);
    expect(s.water.steps).toBe(11);
    // A second fruit does not play the time again.
    s.splash(0, look, 60000);
    expect(s.water.steps).toBe(11);
  });
  it("the fruit goes up and down with the water, rests 8 steps first and after each move, and lies still at the end", () => {
    const { s, look, marked } = live();
    s.splash(0, look, 0);
    const moves = [];
    for (let f = 1, was = 0; s.moving; f++) {
      s.flow(look, f * MS);
      if (look.up[0] !== was) moves.push([s.water.steps, look.up[0]]);
      was = look.up[0];
    }
    expect(moves.length).toBeGreaterThan(3);
    expect(moves[0][0]).toBeGreaterThanOrEqual(8);
    expect(new Set(moves.map(([, up]) => up))).toEqual(new Set([-1, 0, 1]));
    moves.slice(1).forEach(([at], i) => expect(at - moves[i][0]).toBeGreaterThanOrEqual(8));
    expect(marked).toEqual(moves.map(() => 0));
    expect(look.up[0]).toBe(0);
  });
  it("a tile without a fruit has no lift", () => {
    const { s, look, marked } = live(0);
    look.up[0] = 1;
    s.splash(0, look, 0);
    expect([look.up[0], marked]).toEqual([0, []]);
  });
  it("when the visitor turns motion off, the water is still and the fruit is down at once", () => {
    const { s, look, marked } = live();
    s.splash(0, look, 0);
    for (let f = 1; !look.up[0]; f++) s.flow(look, f * MS);
    s.rest(look);
    expect([s.moving, look.up[0], top(s.water.h), marked.length]).toEqual([false, 0, 0, 2]);
  });
  it("it paints its waves over the floor", () => {
    const { s, look, view } = live();
    s.splash(0, look, 0);
    for (let f = 1; f < 20; f++) s.flow(look, f * MS);
    const base = new Uint8Array(view.ids.length).fill(F.SLAB);
    const codes = base.slice();
    expect(s.paint(base, codes)).toHaveLength(4);
    expect(codes.includes(F.CREST)).toBe(true);
  });
});

describe("golden pictures", () => {
  const sha = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);
  // The snake, a fruit and two waves that cross: after each part of a second, all cells.
  it.each(real.map((r, i) => [...r, ["b50fd8cc73942585", "a1479d655d5cb934"][i]]))("%s: the waves of two fruits around the snake", (name, view, layout, gold) => {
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
      if (k !== undefined) water.drop(view.tiles[k].heart[0] - view.left, view.tiles[k].heart[1]);
      seen.push(paint(view, water, base, codes), codes.join(""));
    }
    expect(sha(seen)).toBe(gold);
  });
  it("the settings", () => {
    expect(sha([WATER, STEP, LIMIT, F.WATER_STRENGTH])).toBe("4d4df642d4507c67");
  });
});
