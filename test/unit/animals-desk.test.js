// The desk of the saola: src/lib/animals/desk.js, and the first picture of each scene (stills.js).
import { describe, it, expect } from "vitest";
import { T, TONES, at, grid } from "../../src/lib/animals/pixel.js";
import { DESK, createDesk, hear, hit, paintDesk, stepDesk } from "../../src/lib/animals/desk.js";
import { HILL, bubbles, paintHill, working } from "../../src/lib/animals/hill.js";
import { first, known, names } from "../../src/lib/animals/first.js";
import { chosen, label, spoken } from "../../src/lib/animals/picks.js";
import { startBoard, startHill, startWeb, still } from "../../src/lib/animals/stills.js";
import { COUNT, LAYOUT, busy, landed, paintWeb, spot } from "../../src/lib/animals/web.js";
import { columnOf } from "../../src/lib/board.js";

const KINDS = ["wide", "narrow"];
const DT = 1 / 60;
const run = (d, s, each) => { for (let t = 0; t < s - 1e-9; t += DT) { stepDesk(d, DT); each?.(); } return d; };
const paint = (d) => { const g = grid(d.L.w, d.L.h); paintDesk(d, g); return g; };
const count = (g, t, x0 = 0, y0 = 0, x1 = g.w, y1 = g.h) => { let n = 0; for (let y = Math.round(y0); y < y1; y++) for (let x = Math.round(x0); x < x1; x++) if (at(g, x, y) === t) n++; return n; };
const diff = (a, b) => a.a.reduce((n, v, i) => n + (v !== b.a[i]), 0);
/** A desk some time after the start, when no hoof is on a key. */
const later = (kind) => { const d = createDesk(kind); run(d, 1); d.blink = d.flick = 2; return d; };

describe("hit: one letter goes in", () => {
  it("the hooves take turns", () => {
    const d = later("wide");
    hit(d, "a");
    const first = d.side;
    expect(d.hits[first]).toBe(d.t);
    run(d, 0.05);
    hit(d, "b");
    expect(d.side).toBe(1 - first);
    expect(d.hits[1 - first]).toBeGreaterThan(d.hits[first]);
    hit(d, "c");
    expect(d.side).toBe(first);
  });
  it.each([["q", "0,0"], ["p", "9,0"], ["a", "0,1"], ["L", "8,1"], ["z", "0,2"], ["M", "6,2"], [" ", "4,3"], [",", "4,3"], ["7", "4,3"]])("%j goes to its key; a sign with no key goes to the long one", (ch, key) => {
    const d = later("wide");
    hit(d, ch);
    expect([...d.keys.keys()]).toEqual([key]);
  });
  it("the key comes up again after a short time", () => {
    const d = later("wide");
    hit(d, "a");
    run(d, 0.12);
    expect(d.keys.size).toBe(1);
    run(d, 0.08);
    expect(d.keys.size).toBe(0);
  });
  it("a spark goes from the key to the text, only when the text has a place", () => {
    const d = later("wide");
    hit(d, "a");
    expect(d.sparks).toEqual([]);
    hit(d, "q", [300, 40]);
    hit(d, "p", [300, 40]);
    expect(d.sparks).toHaveLength(2);
    expect(d.sparks[1].x).toBeGreaterThan(d.sparks[0].x);
    for (const s of d.sparks) { expect(s.x).toBeGreaterThan(d.kb.x); expect(s.x).toBeLessThan(d.kb.x + 66); }
    run(d, 0.15);
    expect(d.sparks).toHaveLength(2);
    run(d, 0.08);
    expect(d.sparks).toEqual([]);
  });
  it("has 14 sparks at most", () => {
    const d = later("wide");
    for (let i = 0; i < 30; i++) hit(d, "a", [1, 1]);
    expect(d.sparks).toHaveLength(14);
  });
});

describe("the eyes and the ears", () => {
  it("close and turn for a short time, again and again, with different pauses", () => {
    const d = createDesk("wide");
    const log = { blink: [], flick: [] }, was = {};
    run(d, 40, () => { for (const k of ["blink", "flick"]) { const now = d[k] < 0; if (now && !was[k]) log[k].push({ t: d.t, n: 0 }); if (now) log[k].at(-1).n++; was[k] = now; } });
    for (const [k, most] of [["blink", 0.17], ["flick", 0.35]]) {
      expect(log[k].length, k).toBeGreaterThan(5);
      expect(log[k].length, k).toBeLessThan(22);
      for (const s of log[k]) expect(s.n * DT, k).toBeLessThan(most);
      expect(new Set(log[k].slice(1).map((s, i) => Math.round((s.t - log[k][i].t) * 4))).size, k).toBeGreaterThan(1);
    }
  });
});

describe.each(KINDS)("paintDesk (%s)", (kind) => {
  const [sx, sy, sw, sh] = DESK[kind].screen;
  it("changes nothing in the state and gives the same picture for the same state", () => {
    const d = later(kind);
    hit(d, "a", [100, 40]);
    const see = () => JSON.stringify([{ ...d, bg: null }, [...d.keys]]);
    const before = see();
    expect(diff(paint(d), paint(d))).toBe(0);
    expect(see()).toBe(before);
  });
  it("leaves the glass free for the text: one tone only, in each state", () => {
    const quiet = later(kind), listens = later(kind), types = later(kind);
    listens.listen = 1;
    hear(listens);
    hit(types, "a");
    for (const d of [quiet, listens, types]) {
      const g = paint(d);
      const own = count(g, T.g1, sx, sy, sx + sw, sy + sh) / (sw * sh);
      // The snout and the horns may go over the left edge, not over the text.
      expect(own).toBeGreaterThan(0.93);
      expect(count(g, T.g1, sx + 24, sy + 2, sx + sw - 2, sy + sh - 2)).toBe((sw - 26) * (sh - 4));
    }
  });
  it("shows a key that is down in the signal tone, also the long key", () => {
    const keys = (g, d) => count(g, T.mark, d.kb.x, d.kb.y - 5, d.kb.x + 66, d.kb.y + 13);
    const d = later(kind);
    expect(keys(paint(d), d)).toBe(0);
    d.keys.set("9,0", d.t); // the hooves do not cover this one
    const one = keys(paint(d), d);
    expect(one).toBeGreaterThan(2);
    d.keys.clear();
    d.keys.set("4,3", d.t);
    expect(keys(paint(d), d)).toBeGreaterThan(one);
  });
  it("looks to the visitor and draws arcs at the ears while it listens", () => {
    const d = later(kind);
    const side = paint(d);
    const ears = (g) => count(g, T.mark, d.L.x, d.L.floor - 105, d.L.x + 70, d.L.floor - 75);
    expect(ears(side)).toBe(0);
    d.listen = 1;
    const front = paint(d);
    expect(ears(front)).toBeGreaterThan(20);
    expect(diff(side, front)).toBeGreaterThan(400);
    // The arcs move.
    d.t += 0.3;
    expect(diff(front, paint(d))).toBeGreaterThan(20);
  });
  it("the head moves with a heard word", () => {
    const d = later(kind);
    d.listen = 1;
    const a = paint(d);
    hear(d);
    expect(diff(a, paint(d))).toBeGreaterThan(50);
  });
  it("lifts a hoof when it types", () => {
    const d = later(kind);
    const a = paint(d);
    d.hits = [d.t, d.t - 0.2];
    expect(diff(a, paint(d))).toBeGreaterThan(20);
    // Later it is at rest again.
    const e = later(kind);
    d.t = e.t = 2;
    expect(diff(paint(e), paint(d))).toBe(0);
  });
  it("moves the spark in a high curve from the key to the text", () => {
    const d = later(kind);
    const to = [sx + sw / 2, sy + sh / 2];
    hit(d, "p", to);
    d.keys.clear();
    const s = d.sparks[0];
    const spark = (u) => {
      s.u = u;
      const g = paint(d);
      d.sparks = [];
      const none = paint(d);
      d.sparks = [s];
      let x = 0, y = 0, n = 0;
      g.a.forEach((v, i) => { if (v !== none.a[i]) { x += i % g.w; y += Math.floor(i / g.w); n++; } });
      return n ? [x / n, y / n] : null;
    };
    const close = (a, b) => expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(2);
    close(spark(0), [s.x, s.y]);
    close(spark(1), to);
    const mid = spark(0.5);
    expect(mid[1]).toBeLessThan((s.y + to[1]) / 2 - 6);
  });
  it("closes its eyes, and turns an ear", () => {
    const d = later(kind);
    d.t = 1.02;
    const a = paint(d);
    d.blink = -0.05;
    const shut = diff(a, paint(d));
    expect(shut).toBeGreaterThan(3);
    expect(shut).toBeLessThan(30);
    d.blink = 2;
    let most = 0;
    for (let i = 0; i < 4; i++) { d.t = 1.02 + i * 0.04; d.flick = 2; const b = paint(d); d.flick = -0.1; most = Math.max(most, diff(b, paint(d))); }
    expect(most).toBeGreaterThan(10);
  });
});

describe("the first picture of each scene", () => {
  const PICKS = [3, 80];
  const SIZE = { kumodesu: LAYOUT, murmel: HILL, saola: DESK };
  const cases = Object.keys(SIZE).flatMap((id) => KINDS.map((k) => [id, k]));
  it.each(cases)("%s %s: is as large as the layout, with known tones, and each build gives the same one", (id, k) => {
    const g = still(id, k, first);
    expect([g.w, g.h]).toEqual([SIZE[id][k].w, SIZE[id][k].h]);
    expect(Math.max(...g.a)).toBeLessThanOrEqual(TONES.length);
    expect(count(g, 0) / g.a.length).toBeLessThan(0.9);
    expect(diff(g, still(id, k, first))).toBe(0);
  });
  it.each(KINDS)("is the picture that the browser starts from, so nothing jumps (%s)", (k) => {
    const w = startWeb(k, first.picks, first.score, first.chars);
    w.still = true;
    const web = grid(w.L.w, w.L.h);
    paintWeb(w, web);
    expect(diff(web, still("kumodesu", k, first))).toBe(0);
    const b = startBoard(), h = startHill(k, b), hill = grid(h.L.w, h.L.h);
    paintHill(h, b, hill);
    expect(diff(hill, still("murmel", k))).toBe(0);
    expect(diff(paint(createDesk(k)), still("saola", k))).toBe(0);
  });
  it("the web has the picks down, and the scores give the heat", () => {
    const w = startWeb("wide", PICKS, Array.from({ length: 156 }, (_, i) => (i === 3 ? 2 : i === 80 ? 1 : 0)));
    expect(landed(w)).toEqual(PICKS);
    expect(busy(w)).toBe(false);
    expect([w.heat[3], w.heat[80], w.heat[4]]).toEqual([1, 0.5, 0]);
    const n = startWeb("narrow", [3], [], 20);
    expect(n.picks[0].slot).toEqual(spot(n, 0, 20));
  });
  it("the first prompt has a pick, and each known skill is in the list", () => {
    expect(first.picks.length).toBeGreaterThan(0);
    expect(first.picks.map((i) => names[i])).toEqual(first.hits.map((h) => h.name));
    expect(first.chars).toBe(Math.max(...first.hits.map((h) => label(h).length)));
    expect(names).toHaveLength(COUNT);
    expect(known.length).toBeGreaterThan(3);
    for (const i of known) expect(i).toBeGreaterThanOrEqual(0);
  });
  it("the hill starts with one question, one marmot that works, and one that is free", () => {
    const b = startBoard();
    for (const k of KINDS) {
      const h = startHill(k, b);
      const cols = [0, 1, 2].map((i) => { const t = working(h, b, i); return t && columnOf(t); });
      expect(cols.slice().sort()).toEqual(["needs-you", null, "progress"]);
      expect(h.m.filter((m) => m.mode === "whistle")).toHaveLength(1);
      expect(h.m.filter((m) => m.mode === "work" && !m.moving)).toHaveLength(1);
      expect(bubbles(h, b).filter((t) => t && columnOf(t) === "needs-you")).toHaveLength(1);
      expect(h.dust).toEqual([]);
    }
  });
});

describe("the picks of the spider", () => {
  const hit = (name, index) => ({ name, index });
  it("takes the sure skills first, then the possible ones, three at most", () => {
    const r = { sure: [hit("a", 5), hit("b", 2)], possible: [hit("c", 9), hit("d", 1)] };
    expect(chosen(r)).toEqual([{ name: "a", index: 5, maybe: false }, { name: "b", index: 2, maybe: false }, { name: "c", index: 9, maybe: true }]);
    expect(chosen({ sure: [], possible: [] })).toEqual([]);
  });
  it("says maybe for a possible one, in the label and in the sentence for a screen reader", () => {
    const [a, c] = chosen({ sure: [hit("a", 5)], possible: [hit("c", 9)] });
    expect([label(a), label(c)]).toEqual(["a", "c maybe"]);
    expect(spoken([a, c])).toBe("Picked a, maybe c.");
    expect(spoken([])).toMatch(/nothing fits/i);
  });
});
