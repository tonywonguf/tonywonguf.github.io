// Pass 9: the geometry and the timing of the dive (src/lib/dive.js).
import { describe, it, expect } from "vitest";
import { ART, GROW_MS, SHRINK_MS, windowRect, easeOut, easeInOut, lerpRect, artRect, viewArt, motion } from "../../src/lib/dive.js";

describe("windowRect", () => {
  it("maps the window box in plate units to CSS px on the canvas", () => {
    // A canvas of 464 CSS px for 2 * 1.16 plate units: 200 CSS px per plate unit.
    const r = windowRect({ left: 100, top: 50, width: 464, height: 300 }, [-0.95, -0.45, 0.95, 0.4], 1.16);
    expect(r.x).toBeCloseTo(100 + 232 - 190, 6);
    expect(r.y).toBeCloseTo(50 + 150 - 80, 6);
    expect(r.w).toBeCloseTo(380, 6);
    expect(r.h).toBeCloseTo(170, 6);
  });
  it("a box with the full plate width fills the plate, not the canvas", () => {
    const r = windowRect({ left: 0, top: 0, width: 232, height: 100 }, [-1, -0.2, 1, 0.2], 1.16);
    expect(r.w).toBeCloseTo(200, 6);
    expect(r.x).toBeCloseTo(16, 6);
  });
});

describe("easing", () => {
  it("starts at 0, ends at 1 and clamps", () => {
    for (const e of [easeOut, easeInOut]) {
      expect(e(0)).toBe(0);
      expect(e(1)).toBe(1);
      expect(e(-1)).toBe(0);
      expect(e(2)).toBe(1);
    }
  });
  it("ease out is fast at the start; ease in and out is symmetric", () => {
    expect(easeOut(0.5)).toBeCloseTo(0.875, 6);
    expect(easeInOut(0.25)).toBeCloseTo(0.0625, 6);
    expect(easeInOut(0.5)).toBeCloseTo(0.5, 6);
    expect(easeInOut(0.75)).toBeCloseTo(0.9375, 6);
  });
  it("both are monotonic", () => {
    for (const e of [easeOut, easeInOut]) {
      let prev = -1;
      for (let i = 0; i <= 100; i++) {
        const v = e(i / 100);
        expect(v).toBeGreaterThanOrEqual(prev);
        prev = v;
      }
    }
  });
});

describe("lerpRect and motion", () => {
  const a = { x: 10, y: 20, w: 100, h: 50 };
  const b = { x: 0, y: 0, w: 1000, h: 800 };
  it("lerpRect gives a at 0, b at 1 and the middle at 0.5", () => {
    expect(lerpRect(a, b, 0)).toEqual(a);
    expect(lerpRect(a, b, 1)).toEqual(b);
    expect(lerpRect(a, b, 0.5)).toEqual({ x: 5, y: 10, w: 550, h: 425 });
  });
  it("motion runs from a to b over its time, then reports done", () => {
    const m = motion(a, b, 400, (t) => t, 1000);
    expect(m.at(1000)).toEqual({ rect: a, done: false });
    expect(m.at(1200).rect).toEqual(lerpRect(a, b, 0.5));
    expect(m.at(1200).done).toBe(false);
    expect(m.at(1400)).toEqual({ rect: b, done: true });
    expect(m.at(1399.9).done).toBe(false);
    expect(m.at(5000).done).toBe(true);
  });
  it("a motion of 0 ms is done at once at b", () => {
    expect(motion(a, b, 0, easeOut, 0).at(0)).toEqual({ rect: b, done: true });
  });
  it("the grow is longer than the return, and both are short", () => {
    expect(GROW_MS).toBeGreaterThan(SHRINK_MS);
    expect(GROW_MS).toBeLessThanOrEqual(600);
    expect(SHRINK_MS).toBeGreaterThanOrEqual(200);
  });
});

describe("art pixels", () => {
  it("one art pixel is 2 CSS px, as on the card", () => {
    expect(ART).toBe(2);
    expect(artRect({ x: 101, y: 50.9, w: 380, h: 171 }, 720, 450)).toEqual({ ax: 51, ay: 25, aw: 190, ah: 86 });
  });
  it("the size stays inside 1 x 1 and the view", () => {
    expect(artRect({ x: 0, y: 0, w: 0.2, h: 0.1 }, 720, 450)).toEqual({ ax: 0, ay: 0, aw: 1, ah: 1 });
    expect(artRect({ x: -4, y: -4, w: 5000, h: 5000 }, 720, 450)).toEqual({ ax: -2, ay: -2, aw: 720, ah: 450 });
  });
  it("viewArt covers the whole view", () => {
    expect(viewArt(1440, 900)).toEqual([720, 450]);
    expect(viewArt(391, 845)).toEqual([196, 423]);
    expect(viewArt(0, 0)).toEqual([1, 1]);
  });
});
