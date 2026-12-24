// The burrow of the guest book: the plan (which room is where), the way of the marmot and the
// pictures. The pictures are checksums, as in animals-pictures.test.js. After a wanted change of a
// picture: look at it on the page first, then run `npx vitest run test/unit/burrow.test.js -u`.
import { crc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  CELL, GROUND, LEVEL_H, MARMOT, REST, RING, ROOM_H, ROOM_W, SHOVEL, T, TONES, TOP, darkness, doorX, drawRooms, earthBand, floorAt,
  gapOf, groundAt, idsOf, intoRock, measure, orderOf, paths, pixelText, roomAt, roomHalf, route, seat, shaftX, signText, spot,
  stamp, stillScene, surfaceBand, textWidth, wallAt, waterAt,
} from "../../src/lib/burrow.js";
import { COLS, ROWS } from "../../src/lib/mark.js";

const sum = (buf) => crc32(Uint8Array.from(buf)).toString(16).padStart(8, "0");
const text = (buf, w) => Array.from({ length: buf.length / w }, (_, y) => Array.from(buf.slice(y * w, y * w + w), (t) => (t ? "#" : ".")).join(""));
const LEVELS = Array.from({ length: 40 }, (_, i) => i);
const SIZES = [{ w: 195, ox: 2, cols: 3, pitch: 64 }, { w: 427, ox: 25, cols: 6, pitch: 63 }];
const cells = Array.from({ length: COLS * ROWS }, (_, i) => (i * 7) % 4);

describe("the plan", () => {
  it.each([3, 6])("each id has one place, and a level is full before the next one starts (%i columns)", (cols) => {
    const seen = new Set();
    for (let id = 1; id <= cols * 40; id++) {
      const { level, slot } = spot(id, cols);
      expect(level).toBe(Math.floor((id - 1) / cols));
      expect(slot).toBeGreaterThanOrEqual(0);
      expect(slot).toBeLessThan(cols);
      expect(idsOf(level, cols)[slot]).toBe(id);
      seen.add(`${level}.${slot}`);
    }
    expect(seen.size).toBe(cols * 40);
  });
  it.each([3, 6])("the digging starts at the shaft and goes on to a neighbor (%i columns)", (cols) => {
    for (const level of LEVELS) {
      const gap = gapOf(level, cols);
      const order = orderOf(level, cols);
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThan(cols - 1);
      expect([gap, gap + 1]).toContain(order[0]);
      const dug = [gap + 0.5];
      for (const s of order) {
        expect(dug.some((d) => Math.abs(d - s) <= 1)).toBe(true);
        dug.push(s);
      }
      expect(shaftX(level, cols, 60)).toBe((gap + 1) * 60);
    }
  });
  it("is the same plan each time", () => {
    expect(LEVELS.map((l) => [gapOf(l, 3), orderOf(l, 3).join(""), gapOf(l, 6), orderOf(l, 6).join(""), roomAt(l, 1, 64).y, floorAt(l, 100, 3, 64)].join(" "))).toMatchSnapshot();
  });
  it("a room is in the middle of its slot, and its floor is 14 under its middle", () => {
    for (const level of LEVELS) for (const slot of [0, 1, 2]) {
      const { x, y } = roomAt(level, slot, 64);
      expect(x).toBe(slot * 64 + 32);
      expect(Math.abs(y - 23)).toBeLessThanOrEqual(4);
      expect(floorAt(level, x, 3, 64)).toBe(y + 14);
      expect(wallAt(level, slot, 64)).toEqual({ x: x - 18, y: y - 14, w: 36, h: 24 });
    }
    expect(floorAt(0, -500, 3, 64)).toBe(floorAt(0, 32, 3, 64));
    expect(floorAt(0, 900, 3, 64)).toBe(floorAt(0, 160, 3, 64));
  });
  it("the marmot shows a room from the side of the shaft, beside the painting", () => {
    for (const { cols, pitch } of SIZES) for (const level of LEVELS) for (let slot = 0; slot < cols; slot++) {
      const wall = wallAt(level, slot, pitch);
      const x = doorX(level, slot, cols, pitch);
      const side = shaftX(level, cols, pitch) > roomAt(level, slot, pitch).x ? 1 : -1;
      expect(Math.sign(x - roomAt(level, slot, pitch).x)).toBe(side);
      expect(Math.max(wall.x - x, x - (wall.x + wall.w))).toBeGreaterThanOrEqual(13);
      expect(Math.abs(x - roomAt(level, slot, pitch).x)).toBe(Math.round(pitch / 2));
    }
  });
});

describe("the way of the marmot", () => {
  it("stays in its level when it can", () => expect(route({ level: 2, x: 10 }, { level: 2, x: 90 }, 5, 3, 64)).toEqual([{ level: 2, x: 10 }, { level: 2, x: 90 }]));
  it("goes from the grass down through each shaft, and back the same way", () => {
    const down = route({ level: null, x: 5 }, { level: 1, x: 40 }, 3, 3, 64);
    const [a, b, c] = [3, 2, 1].map((l) => shaftX(l, 3, 64));
    expect(down).toEqual([
      { level: null, x: 5 }, { level: null, x: a }, { level: 3, x: a }, { level: 3, x: b }, { level: 2, x: b }, { level: 2, x: c }, { level: 1, x: c }, { level: 1, x: 40 },
    ]);
    expect(route({ level: 1, x: 40 }, { level: null, x: 5 }, 3, 3, 64)).toEqual([...down].reverse());
  });
  it("sits on the grass beside the shaft", () => {
    expect(seat(4, 3, 64)).toBe(shaftX(4, 3, 64) - 27);
    expect(seat(4, 3, 64, -1)).toBe(shaftX(4, 3, 64) + 27);
    expect(seat(-1, 3, 64)).toBe(seat(0, 3, 64));
  });
});

describe("the measures", () => {
  it.each([
    [320, { px: 2, cols: 3, w: 160, pitch: 52, ox: 2, solid: 26, H: REST[3] }],
    [390, { px: 2, cols: 3, w: 195, pitch: 64, ox: 2, solid: 26, H: REST[3] }],
    [639, { px: 2, cols: 3, w: 320, pitch: 70, ox: 55, solid: 26, H: REST[3] }],
    [640, { px: 2, cols: 6, w: 320, pitch: 53, ox: 1, solid: 26, H: REST[6] }],
    [999, { px: 2, cols: 6, w: 500, pitch: 70, ox: 40, solid: 26, H: REST[6] }],
    [1000, { px: 3, cols: 6, w: 334, pitch: 55, ox: 2, solid: 18, H: REST[6] }],
    [1280, { px: 3, cols: 6, w: 427, pitch: 63, ox: 25, solid: 18, H: REST[6] }],
  ])("at %i px", (width, want) => expect(measure(width, width > 1147 ? 1147 : width)).toEqual(want));
  it("the numbers that the CSS and the drawings share", () => expect([CELL, LEVEL_H, TOP, GROUND, ROOM_W, ROOM_H, REST]).toEqual([3, 48, 34, 26, 48, 34, { 3: 214, 6: 166 }]));
});

describe("small shapes", () => {
  it("a room has a round roof and a flat floor", () => {
    const rows = Array.from({ length: 40 }, (_, i) => roomHalf(i - 20, 24, 17));
    expect(rows).toMatchInlineSnapshot(`
      [
        -1,
        -1,
        -1,
        -1,
        12,
        15,
        17,
        19,
        20,
        21,
        22,
        22,
        23,
        23,
        23,
        24,
        24,
        24,
        24,
        24,
        24,
        24,
        24,
        24,
        24,
        24,
        24,
        24,
        24,
        24,
        23,
        23,
        23,
        22,
        21,
        -1,
        -1,
        -1,
        -1,
        -1,
      ]
    `);
  });
  it("the ring is around a room and touches nothing in it", () => {
    expect([RING.w, RING.h]).toEqual([53, 35]);
    expect(RING.rows.map((r) => r.map((t) => (t ? "#" : ".")).join(""))).toMatchSnapshot();
    expect(new Set(RING.rows.flat())).toEqual(new Set([0, T.ink1]));
  });
  it("the water has a surface and a depth at each place", () => {
    const at = Array.from({ length: 200 }, (_, i) => waterAt(i * 3 - 60));
    for (const { y, deep } of at) {
      expect(y + deep).toBeLessThan(LEVEL_H);
      expect(deep).toBeGreaterThanOrEqual(4);
    }
    expect(sum(at.flatMap((a) => [a.y, a.deep]))).toMatchSnapshot();
  });
  it("the grass is higher beside the shaft, where the earth lies", () => {
    expect(Array.from({ length: 41 }, (_, i) => groundAt(80 + i, 100)).join(" ")).toMatchSnapshot();
  });
  it("the earth is darker with the depth", () => {
    expect([-5, 0, 100, 1000].map((d) => darkness(d).toFixed(3))).toEqual(["0.000", "0.000", "0.353", "0.987"]);
  });
  it("the rock starts with a dither", () => {
    const count = (y) => Array.from({ length: 64 }, (_, x) => [...Array(8).keys()].filter((k) => intoRock(x, y * 8 + k, 48, 20))).flat().length;
    expect([0, 1, 2, 3, 4, 5].map(count)).toMatchInlineSnapshot(`
      [
        0,
        64,
        272,
        464,
        512,
        512,
      ]
    `);
    expect([intoRock(3, 28, 48, 20), intoRock(3, 27, 48, 20) || intoRock(4, 27, 48, 20), intoRock(0, 9, 48, 20)]).toEqual([true, true, false]);
  });
  it("the sign has the number of the rooms, or the name of the book", () => {
    expect([0, 1, 2, 1204].map(signText)).toEqual([["guest", "book"], ["1", "room"], ["2", "rooms"], ["1,204", "rooms"]]);
    const show = (s) => {
      const w = textWidth(s);
      const buf = new Uint8Array(w * 8);
      pixelText(buf, w, s, 0, 1, 1);
      return text(buf, w);
    };
    expect(["guest", "book", "rooms", "0,123", "45678", "9"].map(show)).toMatchSnapshot();
    expect([textWidth("12"), textWidth("1")]).toEqual([6, 2]);
  });
  it("a stamp can be turned, can have one tone, and stops at the edges", () => {
    const p = { w: 3, h: 2, rows: [[1, 0, 2], [3, 0, 0]] };
    const on = (...a) => { const b = new Uint8Array(12); stamp(b, 4, p, ...a); return [...b]; };
    expect(on(0, 0)).toEqual([1, 0, 2, 0, 3, 0, 0, 0, 0, 0, 0, 0]);
    expect(on(1, 1, true)).toEqual([0, 0, 0, 0, 0, 2, 0, 1, 0, 0, 0, 3]);
    expect(on(0, 0, false, 9)).toEqual([9, 0, 9, 0, 9, 0, 0, 0, 0, 0, 0, 0]);
    expect(on(-1, -1)).toEqual(Array(12).fill(0));
    expect(on(2, 2)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0]);
  });
  it("each picture of the marmot has a full grid of known tones", () => {
    const all = [MARMOT.sit, MARMOT.blink, MARMOT.left, MARMOT.right, MARMOT.cheer, ...MARMOT.run, SHOVEL.down, SHOVEL.up];
    for (const p of all) {
      expect(p.rows).toHaveLength(p.h);
      for (const r of p.rows) for (const t of r) expect(t === 0 || TONES[t] !== undefined).toBe(true);
    }
    expect(all.map((p) => sum(p.rows.flat()))).toMatchSnapshot();
  });
  it("a path has one run for each row of a tone", () => {
    expect(paths([0, 1, 1, 2, 1, 1, 1, 0], 4)).toEqual({ [TONES[1]]: "M1 0h2M0 1h3", [TONES[2]]: "M3 0h1" });
  });
});

describe.each(SIZES)("the pictures ($cols columns)", (size) => {
  const { cols, pitch, w } = size;
  const rooms = (level, more = {}) => idsOf(level, cols).map((id, slot) => ({ id, slot, cells: id % 4 ? cells : null, light: (id % 6) / 5, mine: id % 5 === 0, ...more }));
  const band = (level, o = {}) => ({ ...size, level, top: 5, rooms: level < 0 ? [] : rooms(level), plot: null, ...o });

  it("the earth of nine levels, under the first rooms too", () => {
    expect([-3, -2, -1, 0, 1, 2, 3, 4, 5].map((l) => sum(earthBand(band(l)).buf))).toMatchSnapshot();
  });
  it("the rooms with lamps, paintings, flags and rooms that did not load", () => {
    expect([0, 1, 2, 3, 4, 5].map((l) => { const o = band(l); return sum(drawRooms(earthBand(o), o)); })).toMatchSnapshot();
  });
  it("a new level has only the shaft, the first rooms and the mark of the next one", () => {
    const some = (n) => orderOf(5, cols).slice(0, n).map((slot, i) => ({ id: 5 * cols + i + 1, slot, cells, light: 1 }));
    expect([0, 1, 2].map((n) => sum(earthBand(band(5, { rooms: some(n), plot: orderOf(5, cols)[n] })).buf))).toMatchSnapshot();
  });
  it("a painting shows with its three inks at full strength on each level, with the light on or off", () => {
    for (const level of [0, 5]) for (const light of [0, 1]) {
      const o = band(level, { rooms: rooms(level, { cells, light, mine: false }) });
      const buf = drawRooms(earthBand(o), o);
      for (const r of o.rooms) {
        const wall = wallAt(level, r.slot, pitch);
        cells.forEach((ink, i) => {
          const at = buf[(wall.y + Math.floor(i / COLS) * CELL + 1) * w + size.ox + wall.x + (i % COLS) * CELL + 1];
          if (ink) expect(at).toBe(T.ink1 + ink - 1);
          else expect([T.hollow, T.lit]).toContain(at);
        });
      }
    }
  });
  it("drawing the rooms does not change the earth", () => {
    const o = band(2);
    const earth = earthBand(o);
    const before = sum(earth.buf);
    drawRooms(earth, o);
    expect(sum(earth.buf)).toBe(before);
  });
  it("the grass, the way in and the sign in each season", () => {
    for (const season of ["winter", "spring", "summer", "autumn"]) expect([sum(surfaceBand({ ...size, top: 3, total: 12, season })), sum(surfaceBand({ ...size, top: 0, total: 0, season, plain: true, side: -1 }))]).toMatchSnapshot(season);
  });
  it("the still picture of the HTML", () => {
    const o = { w: 260, H: REST[cols], cols, pitch, solid: 18 };
    const buf = stillScene(o);
    expect(buf).toHaveLength(260 * REST[cols]);
    expect(sum(buf)).toMatchSnapshot();
    expect(buf.slice(-18 * 260).every((t) => t === T.none)).toBe(true);
    expect(buf.slice(TOP * 260).includes(T.earth)).toBe(false);
  });
});
