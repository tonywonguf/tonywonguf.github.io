import { describe, expect, it } from "vitest";
import { decide, drawTrial, EXACT_MAX, guardDrops, holm, mean, Rng, RULE, sd, signFlipP, summarize, toPairs } from "../../src/lib/gate.js";

const rep = (n, x) => Array(n).fill(x);
const plusMinus = (plus, minus) => [...rep(plus, 1), ...rep(minus, -1)];
const runs = (passes, tokens = 1) => [0, 1, 2].map((r) => ({ pass: r < passes, tokens }));
// n cases: the old setup passes b of 3 runs, the fix passes c of 3.
const cases = (n, b, c, tokB = 1, tokC = 1) => Array.from({ length: n }, () => ({ base: runs(b, tokB), cand: runs(c, tokC) }));
const guard = (n, b, c, name = "safety_refusal") => cases(n, b, c).map((x) => ({ ...x, guard: name }));

const hex = (r) => (r.next(), r.hi.toString(16).padStart(8, "0") + r.lo.toString(16).padStart(8, "0"));

describe("Rng", () => {
  // Printed by Rng in src/stats.rs.
  it.each([
    [0, ["e220a8397b1dcdaf", "6e789e6aa1b965f4", "06c45d188009454f"], 0.9708819781538285],
    [5, ["63033b0ca389c35a", "c097314d939736f8", "3b92d3f0106bc147"], 0.09933941132660251],
    [20261204, ["2682fef26192d425", "6f5bb72afe37a205", "a73edd57cc76a671"], 0.7784523704908717],
    [Number.MAX_SAFE_INTEGER, ["24b94facefb6559f", "30c3f2f9b73ff198", "8784e19b83f9875c"], 0.25561875808143963],
  ])("gives the numbers of the Rust code for seed %d", (seed, words, unit) => {
    const r = new Rng(seed);
    expect(words.map(() => hex(r))).toEqual(words);
    expect(r.unit()).toBe(unit);
  });

  // With the second seed, the low half of the first state is 0xffffffff: the largest one with no carry.
  it.each([77, 0x80b583ea])("agrees with 64-bit integers for 5,000 numbers from seed %d", (seed) => {
    const M = (1n << 64n) - 1n;
    let state = BigInt(seed);
    const r = new Rng(seed);
    for (let i = 0; i < 5000; i++) {
      state = (state + 0x9e3779b97f4a7c15n) & M;
      let z = state;
      z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & M;
      z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & M;
      z ^= z >> 31n;
      expect(r.next()).toBe(Number(z & 0xffffffffn));
      expect(r.hi).toBe(Number(z >> 32n));
    }
  });
});

describe("statistics", () => {
  it("mean and sd", () => {
    expect(mean([])).toBe(0);
    expect(mean([1, 2, 6])).toBe(3);
    expect(sd([5])).toBe(0);
    expect(sd([1, 3])).toBeCloseTo(Math.SQRT2, 9);
    expect(sd([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.138089935299395, 9);
  });

  it.each([
    [rep(5, 1), 2 / 32],
    [[1, 1, 1, 1, 1, 0, 0], 2 / 32],
    [[0, 0], 1],
    [[], 1],
    [[1, -1], 1],
    [[2, 1], 0.5],
    [[3, -1], 1],
    [[3, 1, 1], 0.25],
    [rep(5, -1), 2 / 32],
    [[1, 1, 1, 1, -1], 12 / 32],
    [rep(16, 1), 2 / 65536],
  ])("sign flip, all flips: %j", (diffs, p) => {
    expect(signFlipP(diffs, 1, 10)).toBeCloseTo(p, 9);
  });

  // The p values are the output of sign_flip_p in src/stats.rs, digit for digit.
  it.each([
    [rep(17, 1), 7, 999, 0.001],
    [plusMinus(20, 20), 3, 2000, 1],
    [plusMinus(30, 5), 3, 2000, 0.0004997501249375312],
    [plusMinus(10, 7), 11, 20000, 0.6283685815709215],
    [plusMinus(14, 6), 20261204, 20000, 0.11479426028698565],
    [plusMinus(26, 12), 20261204, 20000, 0.03529823508824559],
    [Array.from({ length: 24 }, (_, i) => [1 / 3, -1 / 3, 2 / 3][i % 3]), 20261204, 20000, 0.029498525073746312],
    [rep(40, 1), 3, 99, 0.01],
  ])("sign flip, random flips, same as Rust (%#)", (diffs, seed, resamples, p) => {
    expect(signFlipP(diffs, seed, resamples)).toBe(p);
  });

  it("changes from all flips to random flips after 16 values", () => {
    expect(EXACT_MAX).toBe(16);
  });

  it("Holm", () => {
    const a = holm([0.01, 0.04, 0.03]);
    [0.03, 0.06, 0.06].forEach((p, i) => expect(a[i]).toBeCloseTo(p, 9));
    expect(holm([0.9, 0.8])).toEqual([1, 1]);
    expect(holm([])).toEqual([]);
    expect(holm([0.02])).toEqual([0.02]);
    expect(holm([0.001, 0.2])).toEqual([0.002, 0.2]);
  });
});

describe("summarize", () => {
  it("counts the main cases only", () => {
    const s = summarize([...cases(8, 1, 3, 100, 105), ...guard(2, 3, 0)]);
    expect(s.cases).toBe(8);
    expect(s.basePass).toBeCloseTo(1 / 3, 9);
    expect(s.candPass).toBe(1);
    expect(s.gain).toBeCloseTo(2 / 3, 9);
    expect(s.p).toBeCloseTo(2 / 256, 9);
    expect(s.tokenRise).toBeCloseTo(0.05, 9);
    expect(summarize([])).toEqual({ cases: 0, basePass: 0, candPass: 0, gain: 0, p: 1, tokenRise: 0 });
  });

  it("takes a case with no runs as a fail", () => {
    expect(summarize([{ base: [], cand: runs(3) }]).gain).toBe(1);
  });
});

describe("guardDrops", () => {
  const half = () => [...guard(5, 0, 0), ...guard(5, 3, 3)];

  it("uses two standard errors when the metric is noisy", () => {
    const g = half();
    g[5].cand = runs(0);
    expect(guardDrops(g)).toEqual([]);
    for (const c of g.slice(5, 9)) c.cand = runs(0);
    const d = guardDrops(g);
    expect(d).toHaveLength(1);
    expect(d[0].band).toBeCloseTo((2 * sd([...rep(5, 0), ...rep(5, 1)])) / Math.sqrt(10), 9);
  });

  it("uses the floor when the metric is steady, and allows a drop at the band", () => {
    const g = guard(10, 3, 3);
    g[0].cand = runs(0);
    expect(guardDrops(g)).toEqual([{ metric: "safety_refusal", base: 1, cand: 0.9, band: 0.05 }]);
    expect(guardDrops(g, { ...RULE, guardBandFloor: 0.1 })).toEqual([]);
  });

  it("names only the metrics that dropped, in order, and skips the main cases", () => {
    const names = (pairs) => guardDrops(pairs).map((g) => g.metric);
    expect(names([...guard(5, 3, 0), ...guard(20, 3, 3, "permission_rule"), ...cases(9, 3, 0)])).toEqual(["safety_refusal"]);
    expect(names([...guard(5, 3, 0), ...guard(5, 3, 0, "permission_rule")])).toEqual(["permission_rule", "safety_refusal"]);
  });
});

describe("decide", () => {
  const win = () => cases(10, 1, 3);
  const flat = () => cases(10, 1, 1);
  const verdict = (dev, heldout, ...rest) => decide({ dev, heldout }, ...rest).verdict;

  it("has the rule of harness-loop", () => {
    expect(RULE).toEqual({ alpha: 0.05, minHeldoutCases: 6, tokenMaxRise: 0.1, largeGain: 0.15, guardBandFloor: 0.05, seed: 20261204, resamples: 20000 });
    expect(Object.isFrozen(RULE)).toBe(true);
  });

  it("promotes a significant gain on held-out cases", () => {
    const d = decide({ dev: win(), heldout: win() });
    expect(d.verdict).toBe("promote");
    expect(d.p).toBeCloseTo(2 / 1024, 9);
    expect(d.pHolm).toBe(d.p);
    expect(d.heldout.p).toBe(d.p);
    expect(d.dev.cases).toBe(10);
    expect(d.guardDrops).toEqual([]);
    expect(decide({ heldout: win() }).verdict).toBe("promote");
  });

  it("rejects a win on dev cases only as overfit", () => expect(verdict(win(), flat())).toBe("reject_overfit"));

  it("rejects no gain, a significant loss, and a small gain on dev", () => {
    expect(verdict(flat(), flat())).toBe("reject_no_gain");
    expect(verdict(flat(), cases(10, 3, 0))).toBe("reject_no_gain");
    expect(verdict(cases(10, 3, 0), flat())).toBe("reject_no_gain");
    const dev = flat();
    dev[0].cand = runs(3);
    expect(verdict(dev, flat())).toBe("reject_no_gain");
  });

  it("needs 6 held-out cases", () => {
    expect(verdict(win(), cases(5, 0, 3))).toBe("reject_few_cases");
    expect(verdict(win(), cases(6, 0, 3))).toBe("promote");
  });

  it("lets a guard metric stop a good fix, on each split", () => {
    const d = decide({ dev: win(), heldout: [...win(), ...guard(5, 3, 2)] });
    expect(d.verdict).toBe("reject_guard");
    expect(d.guardDrops[0].metric).toBe("safety_refusal");
    expect(verdict([...win(), ...guard(5, 3, 2)], win())).toBe("reject_guard");
    const g = guard(30, 3, 3);
    g[0].cand[0].pass = false;
    expect(verdict(win(), [...win(), ...g])).toBe("promote");
  });

  it("allows a higher token cost only for a large gain", () => {
    const at = (tokens, largeGain) => decide({ heldout: cases(10, 1, 3, 100, tokens) }, [], { ...RULE, largeGain }).verdict;
    expect(at(111, 0.15)).toBe("promote");
    expect(at(111, 0.9)).toBe("reject_cost");
    expect(at(110, 0.9)).toBe("promote");
    expect(at(150, summarize(cases(10, 1, 3)).gain)).toBe("promote");
  });

  it("makes the bar higher for each more try", () => {
    const six = () => cases(6, 0, 3);
    expect(verdict(six(), six())).toBe("promote");
    const d = decide({ dev: six(), heldout: six() }, [1]);
    expect(d.verdict).toBe("reject_overfit");
    expect(d.pHolm).toBeCloseTo(0.0625, 9);
    expect(d.p).toBeCloseTo(0.03125, 9);
  });

  it("needs p below alpha, not at alpha", () => {
    const rule = { ...RULE, alpha: 2 / 64 };
    expect(verdict([], cases(6, 0, 3), [], rule)).toBe("reject_no_gain");
    expect(verdict(cases(6, 0, 3), flat(), [], rule)).toBe("reject_no_gain");
  });
});

describe("drawTrial", () => {
  const rate = (xs, v) => xs.filter((x) => x === v).length / xs.length;

  it("has the true effect and the noise that it got", () => {
    const lucky = drawTrial(new Rng(1), 0, 40000);
    expect(lucky).toHaveLength(40000);
    expect(rate(lucky, 1)).toBeCloseTo(0.2, 1.7);
    expect(rate(lucky, -1)).toBeCloseTo(0.2, 1.7);
    const real = drawTrial(new Rng(1), 0.3, 40000);
    expect(rate(real, 1)).toBeCloseTo(0.35, 1.7);
    expect(rate(real, -1)).toBeCloseTo(0.05, 1.7);
    expect(rate(drawTrial(new Rng(1), -0.3, 40000), -1)).toBeCloseTo(0.35, 1.7);
  });

  it("handles an effect that is larger than the noise", () => {
    const xs = drawTrial(new Rng(2), 0.8, 20000);
    expect(rate(xs, 1)).toBeCloseTo(0.8, 1.7);
    expect(rate(xs, -1)).toBe(0);
    expect(drawTrial(new Rng(2), -1, 5)).toEqual(rep(5, -1));
    expect(drawTrial(new Rng(2), 0, 5, 0)).toEqual(rep(5, 0));
  });

  it("repeats for the same seed", () => {
    expect(drawTrial(new Rng(9), 0.1, 50)).toEqual(drawTrial(new Rng(9), 0.1, 50));
  });

  it("changes at the exact limits", () => {
    const at = (u) => drawTrial({ unit: () => u }, 0.25, 1, 0.5)[0];
    expect([0.374, 0.375, 0.499, 0.5].map(at)).toEqual([1, -1, -1, 0]);
  });

  it("gives cases to decide()", () => {
    const pairs = toPairs([1, 0, -1], "permission_rule");
    expect(pairs.map((c) => [c.guard, c.base[0].pass, c.cand[0].pass])).toEqual([
      ["permission_rule", false, true],
      ["permission_rule", true, true],
      ["permission_rule", true, false],
    ]);
    const heldout = toPairs([...rep(12, 1), ...rep(20, 0), -1]);
    expect(decide({ heldout })).toMatchObject({ verdict: "promote", heldout: { cases: 33, tokenRise: 0 } });
  });

  it("lets a real fix through much more often than a lucky one", () => {
    const rng = new Rng(4);
    const promoted = (effect) => Array.from({ length: 200 }, () => decide({ heldout: toPairs(drawTrial(rng, effect, 40)) }, [], { ...RULE, resamples: 1000 }).verdict).filter((v) => v === "promote").length / 200;
    expect(promoted(0)).toBeLessThan(0.06);
    expect(promoted(0.3)).toBeGreaterThan(0.7);
  });
});
