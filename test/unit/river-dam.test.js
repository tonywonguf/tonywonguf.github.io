// The beaver and its dam: the rule of gate.js decides each log, and the log goes where the rule says.
import { describe, it, expect } from "vitest";
import text from "../../src/content/river.json" with { type: "json" };
import { decide, toPairs } from "../../src/lib/gate.js";
import { RIVER, STICKS } from "../../src/lib/river/layout.js";
import { MOST, createDam, levelUp, send, settle, stepDam, topOf, trial } from "../../src/lib/river/dam.js";

const KINDS = ["wide", "narrow"];
const DT = 1 / 60;
/** Steps until an event or a mode comes. Gives the seconds and the places of the log. */
function until(d, want, max = 6) {
  const way = [];
  for (let s = 0; s < max; s += DT) {
    const e = stepDam(d, DT);
    way.push({ mode: d.mode, ...d.log });
    if (e === want || d.mode === want) return { s, way };
  }
  throw new Error(`no ${want} in ${max} s`);
}

describe("trial", () => {
  it("the first presses show the normal case: real fixes pass, lucky ones do not", () => {
    const d = createDam(RIVER.wide);
    const pick = ({ name, better, worse, pass }) => [name, better, worse, pass];
    expect(pick(trial(d, "lucky"))).toEqual(["say please", 11, 4, false]);
    expect(pick(trial(d, "real"))).toEqual(["run the tests first", 18, 0, true]);
    expect(trial(d, "real").pass).toBe(true);
    expect(trial(d, "lucky").pass).toBe(false);
  });
  it("each kind has its own row, so the order of the buttons changes nothing", () => {
    const a = createDam(RIVER.wide), b = createDam(RIVER.wide);
    const real = [1, 2, 3].map(() => trial(a, "real"));
    trial(b, "lucky");
    expect([1, 2, 3].map(() => trial(b, "real"))).toEqual(real);
  });
  it("the rule of harness-loop decides, so a real fix can fail and a lucky one can pass", () => {
    const d = createDam(RIVER.wide);
    const seen = { real: new Set(), lucky: new Set() };
    for (const kind of ["real", "lucky"])
      for (let i = 0; i < 12; i++) {
        const r = trial(d, kind);
        const rule = decide({ heldout: toPairs(r.marks) });
        expect(r.marks).toHaveLength(STICKS);
        expect([r.pass, r.p]).toEqual([rule.verdict === "promote", rule.pHolm]);
        expect(r.name).toBe(text.fixes[kind][i % 3].name);
        seen[kind].add(r.pass);
      }
    expect(seen).toEqual({ real: new Set([true, false]), lucky: new Set([true, false]) });
  });
});

describe.each(KINDS)("the way of a log (%s)", (kind) => {
  const L = RIVER[kind];
  it("a real fix: it floats to the beaver, all cases show, and it goes into the dam", () => {
    const d = createDam(L);
    expect(send(d, "real")).toBe(true);
    expect([d.mode, d.shown, d.result.pass]).toEqual(["float", 0, true]);
    expect(send(d, "real")).toBe(false);
    const { s } = until(d, "result");
    expect(s).toBeGreaterThan(1);
    expect(s).toBeLessThan(1.8);
    expect([d.shown, d.mode, d.built]).toEqual([STICKS, "build", 0]);
    const { way } = until(d, "next");
    expect(d.built).toBe(1);
    const last = way.findLast((w) => w.mode === "build");
    expect(Math.abs(last.x - L.dam)).toBeLessThan(5);
    until(d, "wait");
    expect(Math.abs(d.log.x - L.start)).toBeLessThan(4);
    expect(levelUp(d)).toBeLessThan(L.up);
  });
  it("a lucky one: over the dam, down the last fall, and the dam stays as it was", () => {
    const d = createDam(L);
    send(d, "lucky");
    until(d, "result");
    expect([d.mode, d.result.pass]).toEqual(["over", false]);
    const over = until(d, "next").way.filter((w) => w.mode === "over");
    expect(Math.min(...over.map((w) => w.y))).toBeLessThan(topOf(d) - 3);
    const end = over.at(-1);
    expect(end.x).toBeGreaterThan(L.last[0] - 14);
    expect(end.x).toBeLessThan(L.last[1] + 14);
    expect(end.y).toBeGreaterThan(L.h - 10);
    expect(d.built).toBe(0);
    until(d, "wait");
  });
  it("reduced motion: the result at once", () => {
    const d = createDam(L);
    send(d, "real");
    settle(d);
    expect(d).toMatchObject({ shown: STICKS, built: 1, level: 1, mode: "wait", u: 0, log: { x: L.start, a: 0 } });
    expect(d.log.y).toBe(levelUp(d));
    send(d, "lucky");
    settle(d);
    expect(d.built).toBe(1);
  });
});

it("the dam has a top: more logs than that take the place of old ones", () => {
  const d = createDam(RIVER.wide, { built: MOST });
  send(d, "real");
  settle(d);
  expect(d.built).toBe(MOST);
  send(d, "real");
  until(d, "next");
  expect(d.built).toBe(MOST);
});

it("the other page size keeps the logs and goes on in the rows of trials", () => {
  const a = createDam(RIVER.wide), same = createDam(RIVER.wide);
  trial(a, "lucky");
  trial(same, "lucky");
  const b = createDam(RIVER.narrow, a);
  expect([b.L, b.built, b.mode]).toEqual([RIVER.narrow, a.built, "wait"]);
  expect(trial(b, "lucky")).toEqual(trial(same, "lucky"));
});
