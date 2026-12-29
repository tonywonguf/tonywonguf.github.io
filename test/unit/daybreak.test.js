import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as D from "../../src/lib/daybreak.js";
import * as F from "../../src/lib/floor.js";
import * as S from "../../src/lib/spectre.js";
import { contrast } from "../../src/lib/color.js";

const palettes = JSON.parse(readFileSync("src/content/palettes.json", "utf8"));
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const sha = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);
const round = (list) => Array.from(list, (v) => Math.round(v * 100) / 100);

// A phone at the top of the page: 196 by 423 cells.
const BOX = [-98, -12, 98, 411];
const tiles = D.cover(F.LAYOUTS.tall, BOX);
const SPOT = [72, 6];
const plans = Object.fromEntries(["light", "dark"].map((to) => [to, D.plan(tiles, SPOT, to, BOX)]));
const away = ({ mid: [x, y] }) => Math.hypot(Math.max(BOX[0], Math.min(BOX[2], x)) - SPOT[0], Math.max(BOX[1], Math.min(BOX[3], y)) - SPOT[1]);

describe("the tiles of the window", () => {
  it.each(Object.entries(F.LAYOUTS))("%s: they are the tiles of the floor, and they go on below it with no hole", (name, layout) => {
    const floor = F.allTiles(layout);
    const rows = layout.ends.at(-1);
    const cols = 2 * Math.ceil(layout.width / 4);
    const deep = D.cover(layout, [-cols / 2, 0, cols / 2, 900]);
    const ids = F.raster(deep, -cols / 2, cols, 900);
    expect(ids.includes(-1)).toBe(false);
    // The lines between the tiles are at the same cells as on the floor.
    const same = F.raster(floor, -cols / 2, cols, rows);
    const line = (list, i) => [list[i] !== list[i + 1], list[i] !== list[i + cols]];
    let off = 0;
    for (let i = 0; i < same.length - cols - 1; i++) if (String(line(ids, i)) !== String(line(same, i))) off++;
    expect(off).toBe(0);
  });
  it("gives no tile that is far away, and no tile two times", () => {
    for (const { mid: [x, y] } of tiles) {
      expect(x).toBeGreaterThan(BOX[0] - 60);
      expect(x).toBeLessThan(BOX[2] + 60);
      expect(y).toBeGreaterThan(BOX[1] - 60);
      expect(y).toBeLessThan(BOX[3] + 60);
    }
    expect(new Set(tiles.map(({ mid }) => String(round(mid)))).size).toBe(tiles.length);
  });
});

describe("the tiling below it", () => {
  it("has the place, the turn and the mirror of each tile of a patch", () => {
    // The sum of all numbers of a patch: a wrong walk, a wrong product or a wrong place changes it.
    const list = S.tiles(3);
    expect([list.length, sha(list.map(({ M, g1, g2 }) => [round(M), g1, g2]))]).toMatchSnapshot();
    for (const { M } of list) expect(Math.abs(S.det(M))).toBeCloseTo(1, 9);
    expect(S.det([2, 3, 0, 5, 7, 0])).toBe(-1);
    expect(round(S.CENTER)).toMatchSnapshot();
  });
});

describe("the times", () => {
  it("to light, the front goes away from the button, and to dark it comes back to it", () => {
    const order = (to) => tiles.map((_, k) => k).sort((a, b) => plans[to].at[a] - plans[to].at[b]);
    const mean = (list) => list.reduce((s, k) => s + away(tiles[k]), 0) / list.length;
    const n = Math.floor(tiles.length / 4);
    for (const [to, sign] of [["light", 1], ["dark", -1]]) {
      const o = order(to);
      const parts = [0, 1, 2, 3].map((i) => sign * mean(o.slice(i * n, (i + 1) * n)));
      expect(parts).toEqual([...parts].sort((a, b) => a - b));
    }
  });
  it("the front is no circle: tiles at the same distance change at different times", () => {
    const ring = tiles.map((t, k) => [away(t), plans.light.at[k]]).filter(([d]) => d > 195 && d < 205).map(([, at]) => at);
    expect(ring.length).toBeGreaterThan(5);
    expect(Math.max(...ring) - Math.min(...ring)).toBeGreaterThan(45);
  });
  it("it starts at once, ends in 1.4 s, and is fast at the start and soft at the end", () => {
    for (const [to, { at, end, glow }] of Object.entries(plans)) {
      const { wait, travel } = D.DAY[to];
      expect(Math.min(...at)).toBeGreaterThanOrEqual(wait);
      expect(Math.min(...at)).toBeLessThan(wait + 10);
      expect(Math.max(...at)).toBeLessThanOrEqual(wait + travel);
      expect(Math.max(...at)).toBeGreaterThan(wait + travel - 40);
      expect(end).toBeLessThan(1400);
      expect(end).toBeGreaterThan(900);
      expect(end).toBe(Math.max(...at.map((t, k) => t + glow[k])));
    }
    const way = [...plans.light.at].map((t, k) => [t, away(tiles[k])]);
    const reach = (ms) => Math.max(...way.filter(([t]) => t < ms).map(([, d]) => d));
    expect(reach(90 + 380)).toBeGreaterThan(0.55 * reach(Infinity));
  });
  it("to dark, the tiles near the button stay warm for longer, and to light none does", () => {
    const near = tiles.findIndex((t) => away(t) < 12);
    const far = tiles.findIndex((t) => away(t) > 300);
    expect(plans.dark.near[near]).toBeGreaterThan(0.8);
    expect(plans.dark.near[far]).toBe(0);
    expect(plans.dark.glow[near]).toBeGreaterThan(plans.dark.glow[far] + 250);
    expect(plans.light.glow[near]).toBe(plans.light.glow[far]);
  });
  it("the entrance goes out from the name, and is over in 1.2 s", () => {
    const { at, end } = D.plan(tiles, [0, 100], "first", BOX);
    const away = tiles.map(({ mid: [x, y] }) => Math.hypot(x, y - 100));
    const mean = (test) => at.filter((_, k) => test(away[k])).reduce((a, b, _, { length }) => a + b / length, 0);
    expect(mean((d) => d < 40)).toBeLessThan(mean((d) => d > 100 && d < 140) - 80);
    expect(Math.min(...at)).toBeLessThan(60);
    expect(end).toBeGreaterThan(800);
    expect(end).toBeLessThanOrEqual(1200);
  });
  it("the picture of the times (a change of a setting changes this)", () => {
    expect(["light", "dark"].map((to) => sha([round(plans[to].at), round(plans[to].glow), round(plans[to].near), round([plans[to].end])]))).toMatchSnapshot();
  });
});

describe("the front", () => {
  it.each(["light", "dark"])("to %s: each tile changes one time, in its order", (to) => {
    const front = new D.Front(plans[to]);
    const seen = [];
    expect(front.done).toBe(false);
    while (!front.done) seen.push(...front.move(16));
    expect(seen.length).toBe(tiles.length);
    expect(new Set(seen).size).toBe(tiles.length);
    expect(front.open.every((v) => v === 1)).toBe(true);
    const steps = seen.map((k) => Math.max(1, Math.ceil(plans[to].at[k] / 16)));
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(front.time).toBe(plans[to].end);
    expect(front.move(16)).toEqual([]);
  });
  it("a turn in the middle goes back from there with no jump, and a second turn goes on", () => {
    const front = new D.Front(plans.light);
    const went = [];
    while (front.time < 400) went.push(...front.move(10));
    const open = front.open.slice();
    front.back = true;
    expect(front.done).toBe(false);
    const first = front.move(10);
    expect(front.time).toBe(390);
    for (const k of first) expect(plans.light.at[k]).toBeGreaterThan(390);
    expect(front.open.filter((v, k) => v !== open[k]).length).toBe(first.length);
    front.back = false;
    expect(new Set(front.move(10))).toEqual(new Set(first));
    expect(front.open).toEqual(open);
    front.back = true;
    const back = [];
    while (!front.done) back.push(...front.move(10));
    expect(new Set(back)).toEqual(new Set(went));
    expect(back.length).toBe(went.length);
    expect(front.time).toBe(0);
    expect(front.open.some(Boolean)).toBe(false);
  });
  it("at the time 0 no tile is open, also when it changes at 0", () => {
    const front = new D.Front({ ...plans.dark, at: plans.dark.at.map(() => 0) });
    front.move(0);
    expect(front.open.some(Boolean)).toBe(false);
    expect(front.move(1).length).toBe(tiles.length);
  });
});

describe("the tones", () => {
  const at = (to, k, u, words) => {
    const front = new D.Front(plans[to]);
    front.time = plans[to].at[k] + u;
    return front.tone(k, words);
  };
  const far = tiles.findIndex((t) => away(t) > 300);
  const near = tiles.findIndex((t) => away(t) < 12);
  const none = { mix: 0, tint: 0, ray: 0, joint: 0 };
  it("a tile that waits and a tile that is done have no tone", () => {
    for (const to of ["light", "dark"]) {
      expect(at(to, far, -400)).toEqual(none);
      expect(at(to, far, plans[to].glow[far])).toEqual(none);
      expect(at(to, near, plans[to].glow[near])).toEqual(none);
    }
  });
  it("the light is in the joints before the stone has a tone", () => {
    const { joint, lead } = D.DAY.light;
    const early = at("light", far, -(lead + 20));
    expect(early.mix).toBe(0);
    expect(early.joint).toBeGreaterThan(0);
    expect(at("light", far, -joint).joint).toBe(0);
    expect(at("light", far, -1).joint).toBe(1);
    expect(at("light", far, D.DAY.cool / 2).joint).toBeCloseTo(0.5, 5);
    expect(at("light", far, D.DAY.cool).joint).toBe(0);
  });
  it("the tone grows to the middle between the modes and falls again, with no jump when the tile changes", () => {
    for (const to of ["light", "dark"]) {
      const line = Array.from({ length: 60 }, (_, i) => at(to, far, -300 + 10 * i));
      const top = Math.max(...line.map((t) => t.mix));
      expect(top).toBe(0.5);
      expect(at(to, far, -0.01).mix).toBe(at(to, far, 0).mix);
      expect(at(to, far, -0.01).tint).toBe(at(to, far, 0).tint);
      for (let i = 1; i < line.length; i++) expect(Math.abs(line[i].mix - line[i - 1].mix)).toBeLessThan(0.11);
    }
  });
  it("only the stones near the button are warm at nightfall, and the light goes out slowly", () => {
    expect(at("dark", near, 10).ray).toBeGreaterThan(0.35);
    expect(at("dark", near, 10).ray).toBeGreaterThan(at("dark", near, 400).ray);
    expect(at("dark", near, 400).ray).toBeGreaterThan(0);
    expect(at("dark", near, 400).joint).toBeGreaterThan(0);
    expect(at("dark", far, 10).ray).toBe(0);
    expect(at("light", near, 10).ray).toBe(0);
  });
  it("a tile below words takes a part of each tone", () => {
    const [all, some] = [at("dark", near, 0), at("dark", near, 0, 1)];
    for (const part of Object.keys(none)) expect(some[part]).toBeCloseTo(all[part] * D.DAY.words, 9);
  });
  it("words keep a contrast of 3 to 1 or more at each moment, in all 8 sets", () => {
    let least = Infinity;
    for (const { light, dark } of ["winter", "spring", "summer", "autumn"].map((s) => palettes[s]))
      for (const [to, mine, other] of [["light", dark, light], ["light", light, dark], ["dark", light, dark], ["dark", dark, light]]) {
        const dye = { accent: D.over(rgb(mine.accent), rgb(other.accent), 0.5), ray: rgb(mine.ray) };
        for (const k of [near, far])
          for (let u = mine === (to === "light" ? dark : light) ? -320 : 0; u < 700; u += 12) {
            const [r, g, b, a] = D.veil(rgb(other.surface), dye, at(to, k, u, 1));
            const see = (c) => hex(D.over(rgb(c), [r, g, b], a));
            for (const ink of [mine.content, mine.muted]) least = Math.min(least, contrast(see(ink), see(mine.surface)));
          }
      }
    expect(least).toBeGreaterThan(3);
  });
});

describe("the colors", () => {
  const dye = { accent: [0, 200, 100], ray: [250, 0, 50] };
  it("a cell of the floor goes from its color to the other mode, then to the accent and the light", () => {
    const go = (tone) => D.blend([10, 20, 30], [110, 120, 130], dye, { mix: 0, tint: 0, ray: 0, ...tone });
    expect(go({})).toEqual([10, 20, 30]);
    expect(go({ mix: 0.5 })).toEqual([60, 70, 80]);
    expect(go({ mix: 0.5, tint: 0.5 })).toEqual([30, 135, 90]);
    expect(go({ ray: 0.5 })).toEqual([130, 10, 40]);
  });
  it("the color for a cell of the page does the same on the ground of the page", () => {
    const [mine, other] = [[10, 20, 30], [110, 120, 130]];
    for (const tone of [{ mix: 0.5, tint: 0, ray: 0 }, { mix: 0.3, tint: 0.2, ray: 0 }, { mix: 0.2, tint: 0.3, ray: 0.4 }, { mix: 0, tint: 0, ray: 0.7 }]) {
      const [r, g, b, a] = D.veil(other, dye, tone);
      const want = D.blend(mine, other, dye, tone);
      D.over(mine, [r, g, b], a).forEach((v, i) => expect(v).toBeCloseTo(want[i], 6));
    }
    expect(D.veil(other, dye, { mix: 0, tint: 0, ray: 0 })).toEqual([0, 0, 0, 0]);
  });
});

describe("the path of the open tiles", () => {
  // Draws the path in cells: each part is a box.
  const boxes = (p, c = 1) => [...p.matchAll(/M(-?[\d.]+) (-?[\d.]+)h([\d.]+)v([\d.]+)h-([\d.]+)z/g)].map((m) => m.slice(1, 5).map((v) => Number(v) / c));
  it("has exactly the cells of the open tiles, each one time", () => {
    const [cols, rows] = [196, 423];
    const ids = F.raster(tiles.map(({ poly }) => ({ poly: poly.map(([x, y]) => [x, y + 12]) })), -98, cols, rows);
    const front = new D.Front(plans.light);
    for (const time of [0, 200, 450, 700, plans.light.end]) {
      front.move(time - front.time);
      const seen = new Uint8Array(cols * rows);
      for (const [x, y, w, h] of boxes(D.path(ids, cols, front.open, 1, 0, 0))) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) seen[j * cols + i]++;
      expect(seen).toEqual(Uint8Array.from(ids, (k) => front.open[k]));
    }
  });
  it("joins equal rows, and has the size and the place that you give", () => {
    //  1 1 0
    //  1 1 0
    //  0 1 1
    const ids = Int16Array.from([1, 1, 0, 1, 1, 0, 0, 1, 1]);
    expect(D.path(ids, 3, [0, 1], 2, 10, 20)).toBe("M10 20h4v4h-4zM12 24h4v2h-4z");
    expect(D.path(ids, 3, [1, 0], 1, 0, 0)).toBe("M2 0h1v2h-1zM0 2h1v1h-1z");
    expect(D.path(ids, 3, [0, 0], 1, 0, 0)).toBe("M0 0z");
    expect(D.path(ids, 3, [1, 1], 1, 0, 0)).toBe("M0 0h3v3h-3z");
  });
});

describe("the sparks", () => {
  const free = (k) => k % 3 > 0;
  const some = D.sparks(plans.dark, tiles, free, BOX, 16);
  it("come on one after the other, in tiles that are dark, and never on words", () => {
    expect(some).toHaveLength(16);
    expect(new Set(some.map((s) => Math.round(s.at))).size).toBeGreaterThan(12);
    expect(some.map((s) => s.at)).toEqual(some.map((s) => s.at).sort((a, b) => a - b));
    for (const { x, y, at } of some) {
      const k = tiles.findIndex(({ mid }) => Math.round(mid[0]) === x && Math.round(mid[1]) === y);
      expect(free(k)).toBe(true);
      expect(at).toBeGreaterThanOrEqual(plans.dark.at[k] + 120);
      expect(x > BOX[0] + 3 && x < BOX[2] - 3 && y > BOX[1] + 3 && y < BOX[3] - 3).toBe(true);
    }
    expect(D.sparks(plans.dark, tiles, () => false, BOX, 16)).toEqual([]);
  });
  it("each one is a point, a star and a point again", () => {
    const at = (u) => D.twinkle({ at: 100 }, 100 + 520 * u);
    expect([at(-0.01), at(1)]).toEqual([[], []]);
    expect([0, 0.13, 0.25, 0.4, 0.5, 0.7, 0.9].map((u) => at(u).length)).toEqual([1, 5, 9, 13, 9, 5, 1]);
    expect(at(0.13).map(String).sort()).toEqual(["-1,0", "0,-1", "0,0", "0,1", "1,0"]);
  });
});
