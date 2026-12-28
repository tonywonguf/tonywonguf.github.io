import { crc32 } from "node:zlib";
import { describe, it, expect } from "vitest";
import { T, at, grid } from "../../src/lib/animals/pixel.js";
import { FROG, REST, frogPose, paintFrog } from "../../src/lib/animals/frog.js";

const sum = (g) => crc32(g.a).toString(16).padStart(8, "0");
const poses = (from, to, touched) => Array.from({ length: Math.round((to - from) * 28) }, (_, i) => frogPose(from + i / 28 + 0.001, touched));

describe("the throat after a touch", () => {
  it("answers in the first step, is full three times, and is empty in the end", () => {
    const sacs = poses(5, 7, 5).map((p) => p.sac);
    expect(sacs.filter((_, i) => i % 2 === 0).slice(0, 17)).toEqual([0.4, 0.8, 1, 1, 0.8, 0.5, 0.8, 1, 0.8, 0.5, 0.8, 1, 1, 0.7, 0.4, 0.2, 0]);
    const full = sacs.filter((v, i) => v === 1 && sacs[i - 1] < 1).length;
    expect(full).toBe(3);
    expect(sacs.findLastIndex((v) => v > 0)).toBe(31); // 16 steps of a fourteenth of a second
    expect(Math.max(...sacs)).toBe(1);
  });
  it("does not blink or breathe while it croaks", () => {
    for (const p of poses(6.2, 7.2, 6.2)) expect(p).toMatchObject({ breath: 0, blink: false });
  });
  it("without a touch it breathes and blinks", () => {
    const all = poses(0, 6.2, -9);
    expect(all.every((p) => p.sac === 0)).toBe(true);
    const part = (f) => all.filter(f).length / all.length;
    expect(part((p) => p.breath === 1)).toBeCloseTo(0.45, 1);
    expect(part((p) => p.blink)).toBeGreaterThan(0.02);
    expect(part((p) => p.blink)).toBeLessThan(0.08);
    expect(new Set(all.map((p) => p.breath))).toEqual(new Set([0, 1]));
  });
});

describe("the picture", () => {
  it("fits on its surface, with the feet and the eyes at the given rows", () => {
    const g = paintFrog();
    const filled = (y) => Array.from({ length: g.w }, (_, x) => at(g, x, y)).some(Boolean);
    expect([g.w, g.h]).toEqual([FROG.w, FROG.h]);
    for (let y = 0; y < g.h; y++) expect(at(g, 0, y) || at(g, g.w - 1, y)).toBe(0);
    expect(filled(0)).toBe(false);
    const rows = Array.from({ length: g.h }, (_, y) => y).filter(filled);
    expect(FROG.h - 1 - FROG.foot - FROG.head).toBeGreaterThanOrEqual(rows[0]);
    expect(rows.at(-1)).toBeLessThan(FROG.h);
  });
  it("a new picture takes the place of the old one", () => {
    const g = grid(FROG.w, FROG.h);
    g.a.fill(T.mark);
    expect(paintFrog(REST, g)).toBe(g);
    expect(sum(g)).toBe(sum(paintFrog()));
  });
  // After a wanted change: look at the page first, then run this file with -u.
  it("rest, breath, blink and each size of the throat", () => {
    const list = [REST, { ...REST, breath: 1 }, { ...REST, blink: true }, ...[0.2, 0.4, 0.5, 0.7, 0.8, 1].map((sac) => ({ ...REST, sac }))];
    expect(new Set(list.map((s) => sum(paintFrog(s)))).size).toBe(list.length);
    expect(list.map((s) => sum(paintFrog(s))).join(" ")).toMatchSnapshot();
  });
});
