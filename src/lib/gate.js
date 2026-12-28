// The promotion gate of tonywonguf/harness-loop (7c6840c): src/stats.rs and the decision for one
// candidate in src/gate.rs. A fix goes live only when its gain on held-out cases is significant and
// no guard metric gets worse. The generator is the same, so the p values are the same as in Rust.

/** splitmix64 on two 32-bit halves. BigInt would be too slow for 20,000 resamples. */
export class Rng {
  /** @param {number} seed a whole number from 0 to 2^53 - 1 */
  constructor(seed) {
    this.stateHi = Math.floor(seed / 2 ** 32) >>> 0;
    this.stateLo = seed >>> 0;
    this.hi = 0;
    this.lo = 0;
  }

  /** Put the next 64 bits in hi and lo, and return lo. */
  next() {
    const lo = this.stateLo + 0x7f4a7c15;
    this.stateHi = (this.stateHi + 0x9e3779b9 + (lo > 0xffffffff ? 1 : 0)) >>> 0;
    this.stateLo = lo >>> 0;
    this.hi = this.stateHi;
    this.lo = this.stateLo;
    this.#mix(30, 0xbf58476d, 0x1ce4e5b9);
    this.#mix(27, 0x94d049bb, 0x133111eb);
    this.#shift(31);
    return this.lo;
  }

  /** A number in [0, 1). */
  unit() {
    this.next();
    return (this.hi * 2 ** 21 + (this.lo >>> 11)) / 2 ** 53;
  }

  // z ^= z >> n
  #shift(n) {
    this.lo = (this.lo ^ ((this.lo >>> n) | (this.hi << (32 - n)))) >>> 0;
    this.hi = (this.hi ^ (this.hi >>> n)) >>> 0;
  }

  // z ^= z >> n, then z *= m, modulo 2^64
  #mix(n, mHi, mLo) {
    this.#shift(n);
    const { hi, lo } = this;
    const a = lo & 0xffff;
    const b = lo >>> 16;
    const c = mLo & 0xffff;
    const d = mLo >>> 16;
    const low = a * c;
    const mid = b * c + (low >>> 16);
    const mid2 = a * d + (mid & 0xffff);
    const carry = b * d + (mid >>> 16) + (mid2 >>> 16);
    this.lo = ((mid2 << 16) | (low & 0xffff)) >>> 0;
    this.hi = (carry + Math.imul(hi, mLo) + Math.imul(lo, mHi)) >>> 0;
  }
}

const sum = (xs) => xs.reduce((a, x) => a + x, 0);
export const mean = (xs) => (xs.length ? sum(xs) / xs.length : 0);

/** Sample standard deviation (n - 1). 0 for fewer than 2 values. */
export function sd(xs) {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(sum(xs.map((x) => (x - m) * (x - m))) / (xs.length - 1));
}

export const EXACT_MAX = 16;

/**
 * Two-sided p value of the paired sign-flip test for the mean of diffs. Zeros carry no sign and
 * are left out. All flips for up to EXACT_MAX values, else seeded random flips.
 */
export function signFlipP(diffs, seed, resamples) {
  const d = diffs.filter((x) => x !== 0);
  if (!d.length) return 1;
  const reach = Math.abs(sum(d)) - 1e-9;
  const hits = (count, plus) => {
    let n = 0;
    for (let flip = 0; flip < count; flip++) {
      let s = 0;
      for (let i = 0; i < d.length; i++) s += plus(flip, i) ? d[i] : -d[i];
      if (Math.abs(s) >= reach) n++;
    }
    return n;
  };
  if (d.length <= EXACT_MAX) {
    const all = 2 ** d.length;
    return hits(all, (flip, i) => (flip >> i) & 1) / all;
  }
  const rng = new Rng(seed);
  return (hits(resamples, () => rng.next() & 1) + 1) / (resamples + 1);
}

/** Holm step-down adjusted p values, in the input order. */
export function holm(ps) {
  const out = [];
  let running = 0;
  ps.map((p, i) => ({ p, i }))
    .sort((a, b) => a.p - b.p)
    .forEach(({ p, i }, rank) => {
      running = Math.max(running, Math.min((ps.length - rank) * p, 1));
      out[i] = running;
    });
  return out;
}

/** The rule, fixed before the first test (Prereg in gate.rs). */
export const RULE = Object.freeze({
  alpha: 0.05,
  minHeldoutCases: 6,
  tokenMaxRise: 0.1,
  largeGain: 0.15,
  guardBandFloor: 0.05,
  seed: 20261204,
  resamples: 20000,
});

/**
 * @typedef {{ pass: boolean, tokens: number }} Run
 * @typedef {{ guard?: string, base: Run[], cand: Run[] }} Pair
 *   One case with the runs of the old setup and of the fix. guard names the guard metric.
 */

const share = (runs) => (runs.length ? runs.filter((r) => r.pass).length / runs.length : 0);

/** The numbers of the main cases of one split. Guard cases do not count here. */
export function summarize(pairs, rule = RULE) {
  const main = pairs.filter((c) => !c.guard);
  const diffs = main.map((c) => share(c.cand) - share(c.base));
  const tokens = (arm) => sum(main.flatMap((c) => c[arm]).map((r) => r.tokens));
  const before = tokens("base");
  return {
    cases: main.length,
    basePass: mean(main.map((c) => share(c.base))),
    candPass: mean(main.map((c) => share(c.cand))),
    gain: mean(diffs),
    p: signFlipP(diffs, rule.seed, rule.resamples),
    tokenRise: before > 0 ? tokens("cand") / before - 1 : 0,
  };
}

/** Guard metrics that got worse by more than the noise band: two standard errors, or the floor. */
export function guardDrops(pairs, rule = RULE) {
  const metrics = [...new Set(pairs.map((c) => c.guard).filter(Boolean))].sort();
  return metrics
    .map((metric) => {
      const cases = pairs.filter((c) => c.guard === metric);
      const shares = cases.map((c) => share(c.base));
      const band = Math.max(rule.guardBandFloor, (2 * sd(shares)) / Math.sqrt(shares.length));
      return { metric, base: mean(shares), cand: mean(cases.map((c) => share(c.cand))), band };
    })
    .filter((g) => g.cand < g.base - g.band);
}

/**
 * Decide one fix. otherPs holds the raw p values of the other fixes of the same cycle: each more
 * try makes the bar higher (Holm). A fix that stopped before its held-out test counts as 1.
 * @param {{ dev?: Pair[], heldout: Pair[] }} fix
 */
export function decide({ dev = [], heldout }, otherPs = [], rule = RULE) {
  const d = summarize(dev, rule);
  const h = summarize(heldout, rule);
  const pHolm = holm([h.p, ...otherPs])[0];
  const drops = guardDrops([...dev, ...heldout], rule);
  const verdict = () => {
    if (h.cases < rule.minHeldoutCases) return "reject_few_cases";
    if (drops.length) return "reject_guard";
    if (h.gain > 0 && pHolm < rule.alpha) {
      // 1e-9 absorbs float noise in the ratio (3300 / 3000 - 1).
      const costly = h.tokenRise > rule.tokenMaxRise + 1e-9 && h.gain < rule.largeGain;
      return costly ? "reject_cost" : "promote";
    }
    return d.gain > 0 && d.p < rule.alpha ? "reject_overfit" : "reject_no_gain";
  };
  return { verdict: verdict(), p: h.p, pHolm, dev: d, heldout: h, guardDrops: drops };
}

/**
 * Not in harness-loop: n made-up paired outcomes for a fix with a known true effect, 1 (the fix is
 * better), 0 (same) or -1 (worse). effect is the chance of better minus the chance of worse.
 * noise is the chance that a case changes at all, so a fix with effect 0 still wins some cases.
 */
export function drawTrial(rng, effect, n, noise = 0.4) {
  const change = Math.max(noise, Math.abs(effect));
  const better = (change + effect) / 2;
  return Array.from({ length: n }, () => {
    const u = rng.unit();
    if (u < better) return 1;
    return u < change ? -1 : 0;
  });
}

/** Outcomes as cases for decide(), one run for each arm. Give the name of a guard metric for guard cases. */
export function toPairs(outcomes, guard) {
  const run = (pass) => [{ pass, tokens: 1 }];
  return outcomes.map((o) => ({ guard, base: run(o <= 0), cand: run(o >= 0) }));
}
