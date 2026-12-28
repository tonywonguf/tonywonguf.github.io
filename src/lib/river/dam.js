// The beaver and its dam: one log is one proposed fix. The rule of harness-loop (gate.js)
// decides if the log goes into the dam or over the edge.
import { Rng, decide, drawTrial, toPairs } from "../gate.js";
import text from "../../content/river.json" with { type: "json" };
import { STICKS } from "./layout.js";

export const MOST = 5; // logs above the base; after that a new log takes the place of an old one
// The chance that a case changes at all, by the fix or by luck.
const NOISE = 0.6;
// Each button has its own row of trials. These seeds show the normal case first: the first two real
// fixes pass (18 better, 0 worse), and the first two lucky ones do not (11 better, 4 worse).
// All later trials are as they come: a real fix can fail (the third one), and a lucky one can pass
// (about 1 of 50, here the tenth one).
export const SEEDS = { real: 1378, lucky: 5190 };
const rows = () => Object.fromEntries(Object.entries(SEEDS).map(([kind, seed]) => [kind, { rng: new Rng(seed), n: 0 }]));
/** old: the dam of the other page size. Its logs stay, and its rows of trials go on. */
export function createDam(L, { built = 0, row = rows() } = {}) {
  return { L, row, t: 0, built, level: built, mode: "wait", u: 0, marks: [], shown: 0, result: null, log: { x: L.start, y: L.up, a: 0 }, thump: -9, cheer: -9, drops: [] };
}
export const levelUp = (d) => d.L.up - d.level * 2.6;
export const topOf = (d) => d.L.up - 5 - d.level * 3;

/** Draw the test cases of the next fix of a kind ("real" or "lucky") and decide it. Nothing moves here. */
export function trial(d, kind) {
  const row = d.row[kind], fix = text.fixes[kind][row.n++ % text.fixes[kind].length];
  const marks = drawTrial(row.rng, fix.effect, STICKS, NOISE);
  const r = decide({ heldout: toPairs(marks) });
  const count = (v) => marks.filter((m) => m === v).length;
  return { name: fix.name, marks, better: count(1), worse: count(-1), p: r.pHolm, pass: r.verdict === "promote" };
}
export function send(d, kind) {
  if (d.mode !== "wait" && d.mode !== "come") return false;
  const result = trial(d, kind);
  Object.assign(d, { result, marks: result.marks, shown: 0, mode: "float", u: 0, wet: false });
  return true;
}
/** The result at once, for a page with reduced motion. */
export function settle(d) {
  if (d.result.pass) d.built = Math.min(MOST, d.built + 1);
  Object.assign(d, { shown: STICKS, level: d.built, mode: "wait", u: 0 });
  d.log = { x: d.L.start, y: levelUp(d), a: 0 };
}
const spray = (d, x, y, n) => { for (let i = 0; i < n; i++) d.drops.push({ x, y, vx: (((i * 29) % 21) - 10) * 4, vy: -(18 + ((i * 47) % 55)), end: y + 2 }); };

/** One step. Gives "result" and "next" at the moments when the text of the page changes. */
export function stepDam(d, dt) {
  const { L } = d, { dir, log } = { dir: d.L.dir, log: d.log };
  d.t += dt;
  d.u += dt;
  d.level += (d.built - d.level) * (1 - Math.exp(-dt * 4));
  for (const s of d.drops) { s.vy += 220 * dt; s.x += s.vx * dt; s.y += s.vy * dt; }
  d.drops = d.drops.filter((s) => s.y < s.end);
  const water = levelUp(d) + Math.sin(d.t * 2.6) * 0.8;
  let event = null;
  if (d.mode === "wait") Object.assign(log, { x: L.start + Math.sin(d.t * 0.9) * 2, y: water, a: Math.sin(d.t * 1.7) * 0.04 });
  else if (d.mode === "float") {
    const u = Math.min(1, d.u / 0.42), e = u * (2 - u);
    Object.assign(log, { x: L.start + (L.test - L.start) * e, y: water, a: 0 });
    if (u === 1) Object.assign(d, { mode: "test", u: 0 });
  } else if (d.mode === "test") {
    const n = Math.min(STICKS, Math.floor(d.u / 0.042) + 1);
    if (n > d.shown) { d.shown = n; if (n % 3 === 1) d.thump = d.t; }
    log.y = water + (d.t - d.thump < 0.06 ? 1 : 0);
    if (d.u > STICKS * 0.042 + 0.12) {
      event = "result";
      Object.assign(d, { mode: d.result.pass ? "build" : "over", u: 0 });
      if (d.result.pass) d.cheer = d.t;
    }
  } else if (d.mode === "build") {
    const u = Math.min(1, d.u / 0.5);
    const y1 = topOf(d) - 1;
    log.x = L.test + (L.dam - L.test) * u;
    log.y = water + (y1 - water) * u - Math.sin(u * Math.PI) * 24;
    log.a = dir * u * Math.PI;
    if (u === 1) { d.built = Math.min(MOST, d.built + 1); Object.assign(d, { mode: "gone", u: 0 }); spray(d, L.dam - dir * 28, water, 14); }
  } else if (d.mode === "over") {
    // Over the top of the dam, along the lower water, and down the last fall.
    const T1 = 0.6, T2 = 1.05, T3 = 1.75, u = d.u, end = dir > 0 ? L.last[0] + 6 : L.last[1] - 6;
    const crest = topOf(d) - 3;
    if (u < T1) {
      const e = u / T1;
      log.x = L.test + (L.dam - L.test) * e;
      log.y = water + (crest - water) * Math.min(1, e * 1.4) - Math.sin(e * Math.PI) * 5;
      log.a = -dir * Math.sin(e * Math.PI) * 0.5;
    } else if (u < T2) {
      const e = (u - T1) / (T2 - T1), was = log.y < L.down;
      log.x = L.dam + (end - L.dam) * e;
      log.y = Math.min(L.down, crest + (L.down - crest) * e * e * 2.6);
      log.a = dir * (1 - e) * 0.9 * Math.min(1, e * 4);
      if (was && log.y >= L.down) spray(d, log.x, L.down, 16);
    } else {
      const e = (u - T2) / (T3 - T2);
      log.x = end + dir * 13 * Math.min(1, e * 1.6);
      log.y = L.down + (L.h - L.down + 26) * e * e;
      log.a = dir * Math.min(1.5, e * 4.2);
      if (e >= 1) Object.assign(d, { mode: "gone", u: 0 });
    }
  } else if (d.mode === "gone" && d.u > 0.15) {
    event = "next";
    Object.assign(d, { mode: "come", u: 0 });
  } else if (d.mode === "come") {
    const u = Math.min(1, d.u / 0.5), x = (L.fall[0] + L.fall[1]) / 2, from = L.dir > 0 ? L.pool.top : L.up - 74;
    log.x = u < 0.6 ? x : x + (L.start - x) * ((u - 0.6) / 0.4);
    log.y = u < 0.6 ? from + (water - from) * (u / 0.6) ** 2 : water;
    log.a = u < 0.6 ? 1.4 : 1.4 * (1 - (u - 0.6) / 0.4) * -1;
    if (u >= 0.6 && !d.wet) { d.wet = true; spray(d, x, water, 14); }
    if (u === 1) Object.assign(d, { mode: "wait", u: 0, wet: false });
  }
  if (d.mode === "gone") log.y = L.h + 60;
  return event;
}
