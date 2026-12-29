// The pulse of the first screen: its way over the tiles, the steps of a tile, the picture, the end.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import * as F from "../../src/lib/floor.js";
import { LASTS, PULSE, Pulses, below, level, shape, ways } from "../../src/lib/pulse.js";
import { contrast, mix } from "../../src/lib/color.js";

const MS = 1000 / 60;
/** A row of square tiles, 10 x 10 cells, each beside the next one. down: 1 for floor, 0 for a tile below the words. */
const row = (n, down = Array(n).fill(1), rows = 200) => {
  const cols = 10 * n;
  const at = 100; // far from the bar and from the lower end
  const tiles = Array.from({ length: n }, (_, k) => ({
    poly: [[10 * k, at], [10 * k + 10, at], [10 * k + 10, at + 10], [10 * k, at + 10]],
    mid: [10 * k + 5, at + 5],
    adj: [k - 1, k + 1].filter((v) => v >= 0 && v < n),
  }));
  const ids = Int16Array.from({ length: cols * rows }, (_, i) => {
    const y = Math.floor(i / cols);
    return y >= at && y < at + 10 ? Math.floor((i % cols) / 10) : -1;
  });
  return { ids, cols, rows, left: 0, down: Uint8Array.from(down), under: Uint8Array.from(down, (v) => 1 - v), tiles };
};
const plain = (view) => {
  const look = F.newLook(view.tiles.length);
  return { view, look, p: new Pulses(view) };
};
/** Plays from one time to another, one frame of a usual screen after the other. */
const play = (s, from, to, each = () => {}) => {
  for (let t = from; t <= to; t += MS) {
    s.p.flow(s.look, t);
    each(t);
  }
};
const made = Object.entries(F.LAYOUTS).map(([name, layout]) => {
  const tiles = F.allTiles(layout);
  const rows = layout.ends.at(-1);
  const cols = name === "tall" ? 196 : 428;
  const left = -cols / 2;
  const down = F.lay(layout, tiles, rows);
  return [name, { ids: F.raster(tiles, left, cols, rows), cols, rows, left, down, under: below({ tiles, down, rows }), tiles }, layout];
});
const groundOf = (view) => F.playground(view.tiles, (k) => view.down[k] === 1 && F.inside(view.tiles[k], view.cols / 2)).nodes;
const baseOf = (view, look) => {
  const base = new Uint8Array(view.cols * view.rows);
  for (let y = 0, i = 0; y < view.rows; y++) for (let x = 0; x < view.cols; x++, i++) base[i] = F.cell(view, look, x, y);
  return base;
};
const picture = (p, base) => base.map((_, c) => p.code(c, base));

describe("the way of a pulse", () => {
  it("goes from middle to middle over the neighbors, and the shortest way wins", () => {
    const at = (x, y, ...adj) => ({ mid: [x, y], adj });
    // A square with a short and a long side to the far corner, and one tile that nobody reaches.
    const tiles = [at(0, 0, 1, 2), at(3, 4, 0, 3), at(0, 20, 0, 3), at(3, 14, 1, 2), at(9, 9)];
    expect([...ways(tiles, 0)]).toEqual([0, 5, 20, 15, Infinity]);
    // A way that comes later and is shorter.
    const late = [at(0, 0, 1, 2), at(100, 0, 0, 3), at(1, 0, 0, 4), at(101, 0, 1, 4), at(2, 0, 2, 3)];
    expect([...ways(late, 0)]).toEqual([0, 100, 1, 101, 2]);
  });
  it.each(made)("%s: it reaches each tile of the clearing and of the floor, nearly on a straight line", (_, view) => {
    const from = groundOf(view)[5];
    const far = ways(view.tiles, from);
    const [x, y] = view.tiles[from].mid;
    const seen = [...new Set(view.ids)].filter((k) => k !== from);
    expect(view.under.some(Boolean)).toBe(true);
    for (const k of seen) {
      const straight = Math.hypot(view.tiles[k].mid[0] - x, view.tiles[k].mid[1] - y);
      expect(far[k]).toBeGreaterThan(straight - 1e-9);
      expect(far[k]).toBeLessThan(1.5 * straight);
    }
  });
});

describe("the tiles below the words", () => {
  it.each(made)("%s: they are the tiles in the window that are not on the floor", (_, view, layout) => {
    const { tiles, down, under, rows } = view;
    under.forEach((v, k) => expect(v === 1).toBe(!down[k] && tiles[k].poly.every(([, y]) => y > 1 && y < rows)));
    // Each word has them below it, and no tile is in both groups.
    for (const [x0, y0, x1, y1] of layout.boxes) {
      const at = Math.round((y0 + y1) / 2) * view.cols + Math.round((x0 + x1) / 2) - view.left;
      expect(under[view.ids[at]]).toBe(1);
    }
  });
  it.each(made)("%s: their lines show only after a pulse found them, and no other cell changes", (_, view) => {
    const look = F.newLook(view.tiles.length);
    const none = baseOf({ ...view, under: undefined }, look);
    expect(baseOf(view, look)).toEqual(none);
    const k = view.under.findIndex((v, n) => v && view.tiles[n].adj.every((j) => view.under[j]));
    const under = view.under.slice();
    under[k] = F.FOUND;
    let lines = 0;
    baseOf({ ...view, under }, look).forEach((c, i) => {
      if (c === none[i]) return;
      lines++;
      expect([none[i], c]).toEqual([0, F.SEAM]);
      expect([view.ids[i], view.ids[i + 1], view.ids[i + view.cols]]).toContain(k);
      expect(new Set([view.ids[i], view.ids[i + 1], view.ids[i + view.cols]]).size).toBeGreaterThan(1);
    });
    expect(lines).toBeGreaterThan(30);
  });
});

describe("the height of a tile", () => {
  it("rises, falls below its place, rises a little and is still", () => {
    expect([shape(-1), shape(0), shape(LASTS), shape(9)]).toEqual([0, 0, 0, 0]);
    expect([shape(0.045), shape(0.09), shape(0.15), shape(0.26)].map((v) => +v.toFixed(6))).toEqual([0.5, 1, 1, 0.5]);
    expect([shape(0.32), shape(0.45), shape(0.64), shape(0.8)].map((v) => +v.toFixed(6))).toEqual([0, -0.62, 0, 0.5]);
    expect(LASTS).toBe(0.98);
  });
  it("a tile needs less height to keep its step than to get it", () => {
    const [low, up, high] = PULSE.steps;
    const at = (z) => [-1, 0, 1, 2].map((was) => level(z, was));
    expect(at(0)).toEqual([0, 0, 0, 0]);
    expect(at(up)).toEqual([1, 1, 1, 1]);
    expect(at(up * 0.99)).toEqual([0, 0, 1, 1]);
    expect(at(up * PULSE.stay * 0.99)).toEqual([0, 0, 0, 0]);
    expect(at(high)).toEqual([2, 2, 2, 2]);
    expect(at(high * 0.99)).toEqual([1, 1, 1, 2]);
    expect(at(high * PULSE.stay * 0.99)).toEqual([1, 1, 1, 1]);
    expect(at(-low)).toEqual([-1, -1, -1, -1]);
    expect(at(-low * 0.99)).toEqual([-1, 0, 0, 0]);
    expect(at(-low * PULSE.stay * 0.99)).toEqual([0, 0, 0, 0]);
  });
});

describe("the pulse on the tiles", () => {
  it("the fruit tile answers first, and each next one after its way at the speed of the settings", () => {
    const s = plain(row(30));
    const first = Array(30).fill(null);
    s.p.splash(0, s.look, 1000);
    play(s, 1000, 4500, (t) => s.p.moved.forEach((k) => (first[k] ??= t)));
    expect(first.every((t) => t !== null)).toBe(true);
    for (let k = 1; k < 30; k++) {
      const wait = (first[k] - first[0]) / 1000 - (10 * k) / PULSE.speed;
      expect(wait).toBeGreaterThan(-0.03);
      expect(wait).toBeLessThan(PULSE.jitter + 0.07); // the end of the way is lower, so it gets its step later
    }
  });
  it("a tile goes up, down and up again in whole steps, one after the other, and rests between two", () => {
    const s = plain(row(30));
    const list = [];
    s.p.splash(0, s.look, 0);
    play(s, 0, 3000, (t) => s.p.moved.includes(15) && list.push([t, s.p.step[15]]));
    expect(list.map((v) => v[1])).toEqual([1, 0, -1, 0, 1, 0]);
    list.slice(1).forEach(([t], i) => expect(t - list[i][0]).toBeGreaterThanOrEqual(1000 * PULSE.hold - 1e-6));
  });
  it("only the tiles near the fruit get high by themselves, and a tap on the snake is lower", () => {
    const most = (part) => {
      const s = plain(row(30));
      const top = Array(30).fill(0);
      s.p.splash(15, s.look, 0, part);
      play(s, 0, 3000, () => s.p.step.forEach((v, k) => (top[k] = Math.max(top[k], v))));
      return top;
    };
    const whole = most();
    expect(whole[15]).toBe(2);
    expect([whole[5], whole[25]]).toEqual([1, 1]);
    expect(Math.max(...most(0.5))).toBe(1);
  });
  it("two pulses add up where their crests meet, and a crest and a low place cancel", () => {
    const run = (falls) => {
      const s = plain(row(41));
      const steps = [];
      play(s, 0, 3000, (t) => {
        for (const f of falls) if (!f.done && t >= f.at) (f.done = true), s.p.splash(f.k, s.look, t);
        steps.push(s.p.step[20]);
      });
      return steps;
    };
    const one = run([{ k: 0, at: 0 }]);
    expect(Math.max(...one)).toBe(1);
    expect(Math.max(...run([{ k: 0, at: 0 }, { k: 40, at: 0 }]))).toBe(2);
    // The second crest comes when the first pulse is low there.
    const both = run([{ k: 0, at: 0 }, { k: 40, at: 330 }]);
    const count = (list, v) => list.filter((x) => x === v).length;
    expect(count(both, -1)).toBeLessThan(count(one, -1));
  });
  it("it is lower near the top bar and near the lower end of the floor, and not at the clearing", () => {
    for (const [, view] of made) {
      const { p } = plain(view);
      const mid = (k) => view.tiles[k].mid[1];
      const shown = [...new Set(view.ids)];
      const of = (want) => shown.filter(want).map((k) => p.much[k]);
      expect(Math.max(...of((k) => view.tiles[k].poly.some(([, y]) => y < F.EAVES - 10)))).toBe(0);
      expect(Math.max(...of((k) => view.down[k] && view.tiles[k].poly.some(([, y]) => y > view.rows - 8)))).toBeLessThan(0.1);
      expect(Math.min(...of((k) => mid(k) > F.EAVES + 30 && mid(k) < view.rows - 70))).toBe(1);
      expect(Math.min(...of((k) => view.under[k]))).toBeGreaterThan(0.5);
    }
  });
  it("the snake holds its tiles down, and the tile that its head comes to; a tile that it leaves waits", () => {
    const s = plain(row(20));
    s.look.order[6] = 0;
    s.look.order[5] = 1;
    s.look.tail = { tile: 4 };
    s.look.route[7] = 1;
    s.look.route[9] = 1;
    const seen = new Set();
    s.p.splash(0, s.look, 0);
    play(s, 0, 900, () => s.p.step.forEach((v, k) => v && seen.add(k)));
    expect([4, 5, 6, 7].filter((k) => seen.has(k))).toEqual([]);
    expect([3, 8, 9].every((k) => seen.has(k))).toBe(true);
    // The snake comes to a raised tile: it is flat at once.
    const t = plain(row(20));
    t.p.splash(0, t.look, 0);
    play(t, 0, 200);
    expect(t.p.step[0]).toBeGreaterThan(0);
    t.look.order[0] = 0;
    t.p.flow(t.look, 210);
    expect([t.p.step[0], t.p.moved.includes(0)]).toEqual([0, true]);
    // The snake goes away in the middle of the pulse.
    const free = plain(row(20));
    free.look.order[1] = 0;
    free.p.splash(0, free.look, 0);
    play(free, 0, 99);
    const left = 5 * MS;
    free.look.order[1] = -1;
    let rose = 0;
    play(free, left + MS, 400, (now) => free.p.step[1] && (rose ||= now));
    expect(rose - left).toBeGreaterThanOrEqual(1000 * PULSE.hold);
  });
  it("food beside the head stays down, and food far from it rises", () => {
    const s = plain(row(20));
    s.look.order[6] = 0;
    s.look.food[7] = 1;
    s.look.food[12] = 1;
    const seen = new Set();
    s.p.splash(0, s.look, 0);
    play(s, 0, 1500, () => s.p.step.forEach((v, k) => v && seen.add(k)));
    expect([seen.has(7), seen.has(12)]).toEqual([false, true]);
  });
});

describe("the end of a pulse", () => {
  it("a floor without a fruit does nothing", () => {
    const { p, look } = plain(row(5));
    expect([p.moving, p.flow(look, 500), p.moved, p.raised]).toEqual([false, false, [], 0]);
  });
  it.each(made)("%s: five fruits stop in less than 6 s, and the floor is the same as before", (_, view) => {
    const s = plain(view);
    const ground = groundOf(view);
    const base = baseOf(view, s.look);
    for (let n = 0; n < 5; n++) s.p.splash(ground[(n * 37) % ground.length], s.look, 100 * n);
    let end = 0;
    let raised = 0;
    play(s, 400, 8000, (t) => {
      if (!end && !s.p.moving) end = t;
      raised = Math.max(raised, s.p.raised);
      expect(s.p.raised).toBe(s.p.step.filter(Boolean).length);
    });
    expect(raised).toBeGreaterThan(40);
    expect(end).toBeGreaterThan(2000);
    expect(end).toBeLessThan(6000);
    expect(s.p.runs).toEqual([]);
    expect(picture(s.p, base)).toEqual(base);
  });
  it("when the visitor turns motion off, all tiles are in their place at once, and the picture knows which moved", () => {
    const s = plain(row(20));
    s.p.splash(0, s.look, 0);
    play(s, 0, 300);
    const out = [...s.p.step.keys()].filter((k) => s.p.step[k]);
    expect(out.length).toBeGreaterThan(2);
    s.p.rest();
    expect([s.p.moving, s.p.raised, s.p.moved, s.p.step.some(Boolean)]).toEqual([false, 0, out, false]);
    expect(s.p.flow(s.look, 320)).toBe(false);
  });
});

describe("the picture", () => {
  const draw = (step, codes = {}, down) => {
    const view = row(3, down);
    const { p } = plain(view);
    p.step.set(step);
    const base = new Uint8Array(view.ids.length);
    for (let i = 0; i < base.length; i++) if (p.face[i]) base[i] = F.SLAB;
    for (const [i, code] of Object.entries(codes)) base[i] = code;
    const at = (x, y) => p.code(y * 30 + x, base);
    return { at, column: (x) => Array.from({ length: 14 }, (_, y) => at(x, 97 + y)), base, p };
  };
  it("a face has no line in it: the last column and row of a tile are the line to the next one", () => {
    const { p } = draw([0, 0, 0]);
    const cell = (x, y) => p.face[y * 30 + x];
    expect([cell(0, 100), cell(8, 108), cell(9, 104), cell(4, 109), cell(4, 99), cell(29, 104)]).toEqual([1, 1, 0, 0, 0, 1]);
  });
  it("a raised tile stands one cell higher and a high one two, with the front side below", () => {
    const { column, at } = draw([1, 2, -1]);
    const [o, U, H, L, S, R] = [0, F.UP, F.HIGH, F.LOW, F.SIDE, F.RAY];
    expect(column(4)).toEqual([o, o, U, U, U, U, U, U, U, U, U, S, o, o]);
    expect(column(14)).toEqual([o, H, H, H, H, H, H, H, H, H, R, R, o, o]);
    expect(column(24)).toEqual([o, o, o, L, L, L, L, L, L, L, L, L, o, o]);
    expect([at(9, 104), at(19, 104)]).toEqual([0, 0]); // the line at the side stays
  });
  it("a tile below the words does not rise: it only gets lighter, and its lines stay", () => {
    const { column } = draw([1, 2, -1], {}, [0, 0, 0]);
    const nine = (v) => [0, 0, 0, ...Array(9).fill(v), 0, 0];
    expect([column(4), column(14), column(24)]).toEqual([nine(F.UNDER_UP), nine(F.UNDER_HIGH), nine(0)]);
  });
  it("the fruit, the light of the season and the route rise with their tile and keep their color", () => {
    for (const code of [F.SIGNAL, F.RAY, F.SHADE, F.ACCENT, F.INK, F.SHINE]) {
      const { at } = draw([1, 2, 0], { [104 * 30 + 4]: code, [104 * 30 + 14]: code });
      expect([at(4, 103), at(14, 102)]).toEqual([code, code]);
    }
    for (const code of [F.SLAB, F.SPECK, F.LIT, F.ACCENT + F.PALE]) expect(draw([1, 0, 0], { [104 * 30 + 4]: code }).at(4, 103)).toBe(F.UP);
  });
  it("the first and the last rows of the window are safe", () => {
    const view = { ...row(1), ids: new Int16Array(10 * 6).fill(0), cols: 10, rows: 6 };
    const { p } = plain(view);
    p.step[0] = 2;
    const base = new Uint8Array(60).fill(F.SLAB);
    expect(p.face.every(Boolean)).toBe(true);
    expect([p.code(5, base), p.code(35, base), p.code(45, base), p.code(55, base)]).toEqual([F.HIGH, F.HIGH, F.RAY, F.RAY]);
  });
  it.each(made)("%s: a cell does not change and go back in less than 4 frames while three pulses cross", (_, view) => {
    const s = plain(view);
    const ground = groundOf(view);
    const base = baseOf(view, s.look);
    let last = base.slice();
    const before = last.slice();
    const since = new Int32Array(base.length).fill(-99);
    let quick = 0;
    let changes = 0;
    const tones = new Set();
    for (let f = 0; f < 240; f++) {
      if (f % 25 === 0 && f < 75) s.p.splash(ground[((f / 25) * 37) % ground.length], s.look, f * MS);
      else s.p.flow(s.look, f * MS);
      if (!s.p.moved.length) continue;
      const now = picture(s.p, base);
      for (let i = 0; i < now.length; i++) {
        if (now[i] === last[i]) continue;
        changes++;
        tones.add(now[i]);
        if (now[i] === before[i] && f - since[i] < 4) quick++;
        before[i] = last[i];
        since[i] = f;
      }
      last = now;
    }
    expect(changes).toBeGreaterThan(20000);
    expect(quick).toBeLessThan(changes / 10000); // a cell at a line belongs to two tiles
    for (const code of [F.HIGH, F.UP, F.LOW, F.SIDE, F.RAY, F.UNDER_UP]) expect(tones.has(code), `${code}`).toBe(true);
  });
  it.each(made)("%s: the pulse of the owner's choice (a change of a setting changes this)", (name, view) => {
    const s = plain(view);
    const ground = groundOf(view);
    const sum = createHash("sha256");
    s.p.splash(ground[3], s.look, 0);
    play(s, 0, 5000, (t) => {
      if (Math.round(t / MS) === 40) s.p.splash(ground.at(-3), s.look, t);
      sum.update(Buffer.from(s.p.step));
    });
    expect({ [name]: sum.digest("hex").slice(0, 16) }).toMatchSnapshot();
  });
});

describe("the words over the pulse", () => {
  const palettes = JSON.parse(readFileSync(new URL("../../src/content/palettes.json", import.meta.url), "utf8"));
  const sets = Object.entries(palettes).filter(([, modes]) => modes.dark).flatMap(([season, modes]) => ["light", "dark"].map((mode) => [`${season} ${mode}`, modes[mode]]));
  const strength = (code) => F.PULSE_STRENGTH[code - F.HIGH] / 255;
  it.each(sets)("%s: the quiet words have 4.5 to 1 or more on each tone below them", (_, t) => {
    for (const code of [F.UNDER_UP, F.UNDER_HIGH, F.SEAM]) {
      const ground = mix(t.surface, t.accent, strength(code));
      expect(contrast(mix(t.muted, t.content, 0.4), ground)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.content, ground)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it.each(sets)("%s: a raised tile shows against its place, on the floor and below the words", (_, t) => {
    const tone = (a) => mix(t.surface, t.accent, a);
    expect(contrast(tone(strength(F.UNDER_UP)), t.surface)).toBeGreaterThan(1.2);
    expect(contrast(tone(strength(F.UP)), tone(F.STRENGTH[F.SLAB] / 255))).toBeGreaterThan(1.18);
  });
});
