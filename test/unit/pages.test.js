import { describe, it, expect } from "vitest";
import { middle, pinched, pressed } from "../../src/lib/pages.js";

describe("a press on a page of the resume", () => {
  it("makes the page as wide as its text needs, from 1.5 to 3 times", () => {
    expect(pressed(1, 430, 1000)).toBe(2);
    expect(pressed(1, 402, 1000)).toBeCloseTo(860 / 402);
    expect(pressed(1, 844, 1000)).toBe(1.5);
    expect(pressed(1, 200, 1000)).toBe(3);
  });
  it("shows the full width again from each larger size", () => {
    for (const zoom of [1.01, 1.5, 3, 4]) expect(pressed(zoom, 402, 1000)).toBe(1);
  });
  it("does nothing for the second press of a double tap", () => {
    expect(pressed(2, 402, 349)).toBe(2);
    expect(pressed(2, 402, 350)).toBe(1);
    expect(pressed(1, 430, Infinity)).toBe(2);
  });
});

describe("two fingers", () => {
  it("give a size in the ratio of their distances", () => {
    expect(pinched(1, [[0, 0], [30, 40]], [[0, 0], [60, 80]])).toBe(2);
    expect(pinched(3, [[10, 10], [110, 10]], [[35, 10], [85, 10]])).toBe(1.5);
    expect(pinched(1.5, [[5, 9], [5, 29]], [[7, 50], [7, 10]])).toBe(3);
  });
  it("stop at the full width and at 4 times", () => {
    expect(pinched(1, [[0, 0], [100, 0]], [[0, 0], [20, 0]])).toBe(1);
    expect(pinched(2, [[0, 0], [10, 0]], [[0, 0], [100, 0]])).toBe(4);
  });
  it("hold the point between them", () => {
    expect(middle([[10, 40], [30, 100]])).toEqual([20, 70]);
  });
});
