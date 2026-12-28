import { describe, it, expect } from "vitest";
import { luck, verdict } from "../../src/lib/river/words.js";

describe("luck: a p value in words", () => {
  it.each([
    [0, "less than 1 time in 1,000"],
    [0.0009999, "less than 1 time in 1,000"],
    [0.001, "1 time in 1,000"],
    [0.0023, "1 time in 430"],
    [0.01, "1 time in 100"],
    [0.0101, "1 time in 99"],
    [1 / 100.7, "1 time in 100"],
    [0.04995, "1 time in 20"],
    [0.1185, "1 time in 8"],
    [0.6, "1 time in 2"],
    [2 / 3, "1 time in 2"],
    [0.67, "almost every time"],
    [1, "almost every time"],
  ])("%f", (p, words) => expect(luck(p)).toBe(words));
});

describe("verdict", () => {
  it("a fix that stays", () => {
    expect(verdict({ better: 18, worse: 0, p: 0.0001, pass: true })).toEqual({ word: "Stays.", why: "18 better, 0 worse. Luck does that less than 1 time in 1,000." });
  });
  it("a lucky one", () => {
    expect(verdict({ better: 11, worse: 4, p: 0.1185, pass: false })).toEqual({ word: "Thrown out.", why: "11 better, 4 worse. Luck does that 1 time in 8." });
  });
  it("no word of luck when it did not get better", () => {
    expect(verdict({ better: 6, worse: 9, p: 0.6, pass: false }).why).toBe("6 better, 9 worse.");
    expect(verdict({ better: 6, worse: 6, p: 1, pass: false }).why).toBe("6 better, 6 worse.");
  });
});
