// Pass 9: the geometry and the timing of the dive (src/lib/dive.js).
import { describe, it, expect } from "vitest";
import { ART, GROW_MS, SHRINK_MS, windowRect, bezier, easeSheet, lerpRect, artRect, viewArt, motion } from "../../src/lib/dive.js";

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
  it("the sheet curve starts at 0, ends at 1 and clamps", () => {
    expect(easeSheet(0)).toBeCloseTo(0, 8);
    expect(easeSheet(1)).toBeCloseTo(1, 8);
    expect(easeSheet(-1)).toBeCloseTo(0, 8);
    expect(easeSheet(2)).toBeCloseTo(1, 8);
  });
  it("bezier matches known points of CSS curves", () => {
    const linear = bezier(0, 0, 1, 1);
    for (const t of [0.1, 0.37, 0.5, 0.9]) expect(linear(t)).toBeCloseTo(t, 5);
    // CSS ease (0.25, 0.1, 0.25, 1) at x = 0.5 is about 0.8024.
    expect(bezier(0.25, 0.1, 0.25, 1)(0.5)).toBeCloseTo(0.8024, 3);
    // ease-in-out (0.42, 0, 0.58, 1) is symmetric.
    const io = bezier(0.42, 0, 0.58, 1);
    expect(io(0.5)).toBeCloseTo(0.5, 5);
    expect(io(0.2) + io(0.8)).toBeCloseTo(1, 5);
  });
  it("the sheet curve decelerates: fast start, soft landing", () => {
    expect(easeSheet(0.1)).toBeGreaterThan(0.2);
    expect(easeSheet(0.5)).toBeGreaterThan(0.85);
    expect(easeSheet(0.9)).toBeGreaterThan(0.995);
    expect(easeSheet(0.25)).toBeCloseTo(0.779, 3);
  });
  it("is monotonic, and the step per 1/60 of the move is bounded", () => {
    let prev = 0;
    for (let i = 1; i <= 120; i++) {
      const v = easeSheet(i / 120);
      expect(v).toBeGreaterThanOrEqual(prev);
      // The steepest part (near the start) moves at most 4.5 times the mean speed.
      expect(v - prev).toBeLessThanOrEqual(4.5 / 120);
      prev = v;
    }
  });
  it("solves x first: a curve with a slow x gives the y at that x", () => {
    // x(s) = s^3 shape (x1 = x2 = 0 is not that; use a known asymmetric curve): at t = 0.5,
    // ease-in (0.42, 0, 1, 1) is about 0.3155.
    expect(bezier(0.42, 0, 1, 1)(0.5)).toBeCloseTo(0.3155, 3);
    // ease-out (0, 0, 0.58, 1) at 0.5 is about 0.6845.
    expect(bezier(0, 0, 0.58, 1)(0.5)).toBeCloseTo(0.6845, 3);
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
    expect(motion(a, b, 0, easeSheet, 0).at(0)).toEqual({ rect: b, done: true });
  });
  it("a target function is read again at each frame (the card moved)", () => {
    let target = { x: 0, y: 0, w: 100, h: 100 };
    const m = motion(a, () => target, 400, (t) => t, 0);
    expect(m.at(400).rect).toEqual(target);
    target = { x: 50, y: 300, w: 100, h: 100 };
    expect(m.at(400).rect).toEqual(target);
    expect(m.at(200).rect).toEqual(lerpRect(a, target, 0.5));
  });
  it("the grow takes 420 ms and the return 360 ms", () => {
    expect(GROW_MS).toBe(420);
    expect(SHRINK_MS).toBe(360);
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
