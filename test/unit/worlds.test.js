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
  it("cuts a long gap to 0.1 s and ignores a negative dt", () => {
    expect(advance(5, 3)).toBeCloseTo(5.1, 9);
    expect(advance(5, 0.1)).toBeCloseTo(5.1, 9);
    expect(advance(5, -1)).toBe(5);
  });
  it("wraps at LOOP, so the travel never grows", () => {
    expect(advance(LOOP - 0.01, 0.05)).toBeCloseTo(0.04, 9);
    expect(advance(LOOP - 0.05, 0.05)).toBe(0);
  });
});

describe("frameDue", () => {
  it("draws at 30 fps for the travel and 40 fps while a card moves", () => {
    expect(FPS_TRAVEL).toBe(30);
    expect(FPS_MOVING).toBe(40);
    expect(frameDue(1000 / 30 - 2, false)).toBe(true);
    expect(frameDue(1000 / 30 - 2.5, false)).toBe(false);
    expect(frameDue(1000 / 40 - 2, true)).toBe(true);
    expect(frameDue(1000 / 40 - 2.5, true)).toBe(false);
    expect(frameDue(28, true)).toBe(true);
    expect(frameDue(28, false)).toBe(false);
  });
  it("draws the travel at 20 fps on a phone; a moving card still draws at 40", () => {
    expect(FPS_PHONE).toBe(20);
    expect(frameDue(1000 / 20 - 2, false, true)).toBe(true);
    expect(frameDue(1000 / 20 - 2.5, false, true)).toBe(false);
    expect(frameDue(40, false, true)).toBe(false);
    expect(frameDue(40, false, false)).toBe(true);
    expect(frameDue(1000 / 40 - 2, true, true)).toBe(true);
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
