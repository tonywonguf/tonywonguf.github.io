// Pass 8: the logic of the card worlds (src/lib/worlds.js).
import { describe, it, expect } from "vitest";
import {
  SCENES,
  sceneOf,
  LAYERS,
  SPEED,
  STEER_X,
  STEER_Y,
  REPEAT,
  LOOP,
  STILL_TIME,
  FPS_TRAVEL,
  FPS_MOVING,
  FPS_PHONE,
  layerOffsets,
  advance,
  frameDue,
  backoff,
  BACKOFF_MS,
  BACKOFF_WARMUP,
  BACKOFF_STILL_MS,
  BACKOFF_WARMUP_MS,
  worldBox,
  worldSize,
  FWD_SPEED,
  forward,
} from "../../src/lib/worlds.js";

describe("scenes", () => {
  it("maps each card visual to its own world, and others to scene 0", () => {
    expect(sceneOf("network-graph")).toBe(0);
    expect(sceneOf("flow-columns")).toBe(1);
    expect(sceneOf("waveform")).toBe(2);
    expect(sceneOf("loop-ring")).toBe(0);
    expect(sceneOf(undefined)).toBe(0);
    expect(Object.keys(SCENES)).toHaveLength(3);
  });
});

describe("parallax layers", () => {
  it("has 6 layers; a nearer layer moves faster and steers more", () => {
    expect(LAYERS).toBe(6);
    for (const a of [SPEED, STEER_X, STEER_Y]) expect(a).toHaveLength(LAYERS);
    for (let i = 1; i < LAYERS; i++) {
      expect(SPEED[i]).toBeGreaterThan(SPEED[i - 1]);
      expect(STEER_X[i]).toBeGreaterThan(STEER_X[i - 1]);
      expect(STEER_Y[i]).toBeGreaterThanOrEqual(STEER_Y[i - 1]);
    }
    // The sky drifts (slowly) but does not steer: it is at the far end.
    expect(SPEED[0]).toBeGreaterThan(0);
    expect(STEER_X[0]).toBe(0);
    expect(STEER_Y[0]).toBe(0);
    // The nearest layer moves at least 20 times faster than the sky.
    expect(SPEED[5] / SPEED[0]).toBeGreaterThanOrEqual(20);
  });
  it("every speed is a multiple of 0.5, so the world repeats after LOOP seconds", () => {
    expect(REPEAT).toBe(2048);
    expect(LOOP).toBe(4096);
    for (const s of SPEED) expect(Number.isInteger(s * 2)).toBe(true);
    for (const s of SPEED)
      expect(Number.isInteger((LOOP * s) / REPEAT)).toBe(true);
  });
});

describe("layerOffsets", () => {
  it("gives whole art pixels: the travel times the speed, wrapped at REPEAT", () => {
    const o = layerOffsets(10.3);
    expect(o).toBeInstanceOf(Float32Array);
    expect(o).toHaveLength(LAYERS * 2);
    for (let i = 0; i < LAYERS; i++) {
      expect(o[i * 2]).toBe(Math.floor((10.3 * SPEED[i]) % REPEAT));
      expect(o[i * 2 + 1]).toBe(0);
    }
  });
  it("wraps: the offsets at t and at t + LOOP are the same, and stay in 0..REPEAT", () => {
    for (const t of [0, 1.7, 99.9, 1234.5, 4000]) {
      const a = [...layerOffsets(t)];
      const b = [...layerOffsets(t + LOOP)];
      expect(b).toEqual(a);
      for (let i = 0; i < LAYERS; i++) {
        expect(a[i * 2]).toBeGreaterThanOrEqual(0);
        expect(a[i * 2]).toBeLessThan(REPEAT);
      }
    }
    // A negative travel wraps into the range too.
    expect(layerOffsets(-1)[10]).toBe(REPEAT - SPEED[5]);
  });
  it("adds the steer: x by STEER_X, y by STEER_Y (rounded)", () => {
    const o = layerOffsets(0, 1, -1);
    for (let i = 0; i < LAYERS; i++) {
      expect(o[i * 2]).toBe(STEER_X[i]);
      expect(o[i * 2 + 1] + 0).toBe(Math.round(-STEER_Y[i]) + 0);
    }
    const h = layerOffsets(0, 0.5, 0.5);
    expect(h[10]).toBe(Math.floor(0.5 * STEER_X[5]));
    expect(h[11]).toBe(Math.round(0.5 * STEER_Y[5]));
  });
  it("writes into the given array (no new array per frame)", () => {
    const out = new Float32Array(LAYERS * 2);
    expect(layerOffsets(3, 0, 0, out)).toBe(out);
    expect(out[10]).toBe(3 * SPEED[5]);
  });
});

describe("advance", () => {
  it("travels by dt while the card is on screen", () => {
    expect(advance(5, 0.033)).toBeCloseTo(5.033, 9);
    expect(advance(5, 0.033, { visible: true })).toBeCloseTo(5.033, 9);
  });
  it("stops while the card is off screen", () => {
    expect(advance(5, 0.033, { visible: false })).toBe(5);
  });
  it("shows the still frame with reduced motion", () => {
    expect(advance(5, 0.033, { reduced: true })).toBe(STILL_TIME);
    expect(advance(5, 0.033, { reduced: true, visible: false })).toBe(
      STILL_TIME,
    );
  });
  it("adds the real time up to 1 s (no step cap); a longer gap is a pause; a negative dt adds nothing", () => {
    expect(advance(5, 0.25)).toBeCloseTo(5.25, 9);
    expect(advance(5, 1)).toBeCloseTo(6, 9);
    expect(advance(5, 1.001)).toBe(5);
    expect(advance(5, 3)).toBe(5);
    expect(advance(5, -1)).toBe(5);
  });
  it("wraps at LOOP, so the travel never grows", () => {
    expect(advance(LOOP - 0.01, 0.05)).toBeCloseTo(0.04, 9);
    expect(advance(LOOP - 0.05, 0.05)).toBe(0);
  });
});

describe("frameDue", () => {
  it("level 0 draws each browser frame (the display rate), on desktop and phone", () => {
    for (const phone of [false, true])
      for (const moving of [false, true]) {
        expect(frameDue(0, moving, phone, 0)).toBe(true);
        expect(frameDue(1, moving, phone)).toBe(true);
        expect(frameDue(16.7, moving, phone, 0)).toBe(true);
      }
  });
  it("level 1 draws the travel at 30 fps (20 on a phone) and a moving card at 40", () => {
    expect(FPS_TRAVEL).toBe(30);
    expect(FPS_MOVING).toBe(40);
    expect(FPS_PHONE).toBe(20);
    expect(frameDue(1000 / 30 - 2, false, false, 1)).toBe(true);
    expect(frameDue(1000 / 30 - 2.5, false, false, 1)).toBe(false);
    expect(frameDue(1000 / 20 - 2, false, true, 1)).toBe(true);
    expect(frameDue(1000 / 20 - 2.5, false, true, 1)).toBe(false);
    expect(frameDue(40, false, true, 1)).toBe(false);
    expect(frameDue(40, false, false, 1)).toBe(true);
    expect(frameDue(1000 / 40 - 2, true, true, 1)).toBe(true);
    expect(frameDue(1000 / 40 - 2.5, true, false, 1)).toBe(false);
  });
  it("level 2 stops the travel; a card that tilts or lifts still draws at 40 fps", () => {
    expect(frameDue(1e9, false, false, 2)).toBe(false);
    expect(frameDue(1e9, false, true, 2)).toBe(false);
    expect(frameDue(1000 / 40 - 2, true, false, 2)).toBe(true);
    expect(frameDue(1000 / 40 - 2.5, true, false, 2)).toBe(false);
  });
});

describe("backoff", () => {
  const run = (s, dt, n) => { for (let i = 0; i < n; i++) backoff(s, dt); return s.level; };
  it("stays at level 0 while the page keeps 60 fps or 30 fps", () => {
    expect(BACKOFF_MS).toBe(50);
    expect(BACKOFF_WARMUP).toBe(20);
    expect(run({ level: 0, ema: 0, n: 0, w: 0 }, 16.7, 500)).toBe(0);
    expect(run({ level: 0, ema: 0, n: 0, w: 0 }, 33.4, 500)).toBe(0);
    expect(run({ level: 0, ema: 0, n: 0, w: 0 }, 49, 500)).toBe(0);
  });
  it("skips the warm-up frames (the page load)", () => {
    const s = { level: 0, ema: 0, n: 0, w: 0 };
    expect(run(s, 45, BACKOFF_WARMUP)).toBe(0); // 900 ms, 20 frames
    expect(s.ema).toBe(0);
    expect(backoff(s, 500)).toBe(1);
  });
  it("ends the warm-up after BACKOFF_WARMUP_MS on a slow page", () => {
    expect(BACKOFF_WARMUP_MS).toBe(1000);
    const s = { level: 0, ema: 0, n: 0, w: 0 };
    expect(run(s, 400, 2)).toBe(0); // 800 ms
    expect(s.ema).toBe(0);
    expect(backoff(s, 400)).toBe(1); // 1200 ms: the measure counts
    expect(s).toEqual({ level: 1, ema: 0, n: 0, w: 0 });
    const t = { level: 0, ema: 0, n: 0, w: 0 };
    expect(run(t, 999, 1)).toBe(0);
    expect(backoff(t, 1)).toBe(0); // 1000 ms exactly: the measure counts
    expect(t.ema).toBe(1);
  });
  it("steps down one level at a time, with a new warm-up after each step", () => {
    const s = { level: 0, ema: 0, n: 0, w: 0 };
    // 120 ms frames: the warm-up ends at 1000 ms, at the 9th frame (1080 ms)
    expect(run(s, 120, 8)).toBe(0);
    expect(backoff(s, 120)).toBe(1);
    expect(s).toEqual({ level: 1, ema: 0, n: 0, w: 0 });
    expect(run(s, 120, 8)).toBe(1);
    expect(backoff(s, 120)).toBe(2);
    expect(s).toEqual({ level: 2, ema: 0, n: 0, w: 0 });
    expect(run(s, 1000, 200)).toBe(2);
  });
  it("smooths the frame time: one slow frame does not back off", () => {
    const s = { level: 0, ema: 0, n: 0, w: 0 };
    run(s, 16, BACKOFF_WARMUP + 10);
    expect(backoff(s, 150)).toBe(0); // 16*0.8 + 150*0.2 = 42.8
    expect(s.ema).toBeCloseTo(16 * 0.8 + 150 * 0.2, 6);
    expect(run(s, 16, 30)).toBe(0);
  });
  it("backs off when the smoothed time goes above the limit", () => {
    const s = { level: 0, ema: 0, n: 0, w: 0 };
    run(s, 16, BACKOFF_WARMUP + 10);
    run(s, 80, 3); // 16 -> 28.8 -> 39.0 -> 47.2
    expect(s.level).toBe(0);
    expect(backoff(s, 80)).toBe(1); // 53.8 > 50
  });
  it("ignores a zero, negative or missing frame time", () => {
    const s = { level: 0, ema: 0, n: 0, w: 0 };
    run(s, 0, 100); run(s, -5, 100); run(s, NaN, 100);
    expect(s).toEqual({ level: 0, ema: 0, n: 0, w: 0 });
  });
  it("goes to the still frame only when level 1 stays above the higher limit", () => {
    expect(BACKOFF_STILL_MS).toBe(100);
    const s = { level: 1, ema: 0, n: 0, w: 0 };
    expect(run(s, 99, 500)).toBe(1);
    run(s, 16, 100); // ema back near 16
    run(s, 120, 1); // 16*0.8 + 120*0.2 = 36.8
    expect(s.level).toBe(1);
    const t = { level: 1, ema: 0, n: BACKOFF_WARMUP, w: 0 };
    expect(backoff(t, 101)).toBe(2);
    const u = { level: 1, ema: 0, n: BACKOFF_WARMUP, w: 0 };
    expect(backoff(u, 100)).toBe(1);
    const v = { level: 0, ema: 0, n: BACKOFF_WARMUP, w: 0 };
    expect(backoff(v, 50)).toBe(0);
    const w = { level: 0, ema: 0, n: BACKOFF_WARMUP, w: 0 };
    expect(backoff(w, 50.5)).toBe(1);
  });
  it("does not go above level 2", () => {
    const s = { level: 2, ema: 0, n: 0, w: 0 };
    expect(run(s, 10000, 100)).toBe(2);
  });
});

describe("worldBox and worldSize", () => {
  it("is the window inside the frame, between the bands", () => {
    expect(worldBox(0.05, 0.4, -0.45)).toEqual([-0.95, -0.45, 0.95, 0.4]);
  });
  it("counts whole art pixels (2 CSS px each)", () => {
    expect(worldSize([-0.95, -0.45, 0.95, 0.4], 0.01)).toEqual([95, 42]);
    expect(worldSize([0, 0, 0.999, 0.5], 0.005)).toEqual([99, 50]);
  });
});

describe("forward", () => {
  it("moves the camera FWD_SPEED units per second, wrapped at REPEAT", () => {
    expect(FWD_SPEED).toBe(2.5);
    expect(forward(0)).toBe(0);
    expect(forward(10)).toBe(25);
    expect(forward(1000)).toBe(2500 - REPEAT);
    expect(forward(-1)).toBe(REPEAT - 2.5);
  });
  it("one LOOP of travel is a whole number of floor repeats: no seam", () => {
    expect(Number.isInteger((LOOP * FWD_SPEED) / REPEAT)).toBe(true);
    for (const t of [0, 3.3, 1500, 4000]) expect(forward(t + LOOP)).toBeCloseTo(forward(t), 9);
    for (const t of [0, 1, 819.1, 4095.9]) {
      expect(forward(t)).toBeGreaterThanOrEqual(0);
      expect(forward(t)).toBeLessThan(REPEAT);
    }
  });
});

describe("frameDue default device (pass 9)", () => {
  it("is a desktop when the caller does not say: level 1 travels at FPS_TRAVEL, not FPS_PHONE", () => {
    const since = 1000 / FPS_TRAVEL;
    expect(frameDue(since, false, undefined, 1)).toBe(true);
    expect(frameDue(since, false, true, 1)).toBe(false);
  });
});
