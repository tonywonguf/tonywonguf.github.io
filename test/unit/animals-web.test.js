// The web of the spider: src/lib/animals/web.js.
import { describe, it, expect } from "vitest";
import { T, at, grid } from "../../src/lib/animals/pixel.js";
import { COUNT, LAYOUT, ask, busy, createWeb, landed, nodeOf, paintWeb, ripple, skillAt, stepWeb } from "../../src/lib/animals/web.js";

const KINDS = ["wide", "narrow"];
const DT = 1 / 60;
const run = (w, s, each) => { for (let t = 0; t < s; t += DT) { stepWeb(w, DT); each?.(w); } return w; };
const flat = (hits = {}) => Array.from({ length: COUNT }, (_, i) => hits[i] ?? 0);
const paint = (w) => { const g = grid(w.L.w, w.L.h); paintWeb(w, g); return g; };
const near = (g, x, y, r, t) => { let n = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (at(g, Math.round(x) + i, Math.round(y) + j) === t) n++; return n; };
const diff = (a, b) => a.a.reduce((n, v, i) => n + (v !== b.a[i]), 0);
const slots = (w) => w.picks.filter((p) => !p.up).map((p) => p.slot);

describe.each(KINDS)("a new web (%s)", (kind) => {
  const w = createWeb(kind);
  it("has one place in the picture for each skill, and no place has two", () => {
    const seen = new Set();
    for (let i = 0; i < COUNT; i++) {
      const n = nodeOf(w, i);
      seen.add(n);
      expect(n.x > 0 && n.x < w.L.w && n.y > 0 && n.y < w.L.slotY, `skill ${i} at ${n.x},${n.y}`).toBe(true);
    }
    expect(seen.size).toBe(COUNT);
  });
  it("lies around its hub: as wide and as high as the layout says", () => {
    const far = Math.max(...w.nodes.map((n) => Math.hypot((n.x - w.L.hub[0]) / w.L.rx, (n.y - w.L.hub[1]) / w.L.ry)));
    expect(far).toBeGreaterThan(0.93);
    expect(far).toBeLessThanOrEqual(1);
    for (const s of [-1, 1]) {
      expect(w.nodes.some((n) => (n.x - w.L.hub[0]) * s > w.L.rx * 0.8)).toBe(true);
      expect(w.nodes.some((n) => (n.y - w.L.hub[1]) * s > w.L.ry * 0.8)).toBe(true);
    }
  });
  it("is the same each time, so a reload moves nothing", () => {
    expect(createWeb(kind).nodes).toEqual(w.nodes);
    expect(createWeb(kind).order).toEqual(w.order);
  });
  it("starts with the spider at the hub, at rest", () => {
    expect([w.sp.x, w.sp.y]).toEqual(w.L.hub);
    expect(busy(w)).toBe(false);
    expect(landed(w)).toEqual([]);
  });
});

describe("skillAt", () => {
  const w = createWeb("wide");
  it("gives the skill of the bundle at its own place", () => {
    for (let i = 0; i < COUNT; i++) { const n = nodeOf(w, i); expect(skillAt(w, n.x, n.y)).toBe(i); }
  });
  it("gives the nearest one, up to the reach, and -1 for a place with none", () => {
    const n = nodeOf(w, 7);
    const others = w.order.map((o, i) => [i, w.nodes[o]]).filter(([i]) => i !== 7);
    const d = Math.min(...others.map(([, q]) => Math.hypot(q.x - n.x, q.y - n.y)));
    expect(skillAt(w, n.x + d * 0.4, n.y)).toBe(7);
    expect(skillAt(w, 5, 200)).toBe(-1);
    const out = w.order.map((o, i) => [i, w.nodes[o]]).sort((a, b) => a[1].x - b[1].x)[0];
    expect(skillAt(w, out[1].x - 6, out[1].y)).toBe(out[0]);
    expect(skillAt(w, out[1].x - 9, out[1].y)).toBe(-1);
    expect(skillAt(w, out[1].x - 9, out[1].y, 11)).toBe(out[0]);
  });
});

describe("ripple", () => {
  it("shakes the threads near it first, then those far from it, and ends", () => {
    const w = createWeb("wide");
    const [x, y] = w.L.door;
    ripple(w, x, y, 3);
    const byWay = w.nodes.slice().sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
    const move = (n) => Math.hypot(n.dx, n.dy);
    run(w, 0.15);
    expect(move(byWay[0])).toBeGreaterThan(0.05);
    expect(move(byWay.at(-1))).toBe(0);
    expect(busy(w)).toBe(true);
    let most = 0;
    run(w, 1, () => { most = Math.max(most, move(byWay.at(-1))); });
    expect(most).toBeGreaterThan(0.5);
    expect(most).toBeLessThan(3.1);
    run(w, 0.6);
    expect(w.nodes.every((n) => move(n) === 0)).toBe(true);
    expect(busy(w)).toBe(false);
  });
  it("moves a thread across its own direction, not along it", () => {
    const w = createWeb("wide");
    ripple(w, ...w.L.hub, 3);
    run(w, 0.3);
    for (const n of w.nodes) expect(n.dx * Math.cos(n.a) + n.dy * Math.sin(n.a)).toBeCloseTo(0, 6);
  });
  it("is stronger with more force", () => {
    const most = (amp) => { const w = createWeb("wide"); let m = 0; ripple(w, ...w.L.hub, amp); run(w, 0.4, () => { m = Math.max(m, ...w.nodes.map((n) => Math.hypot(n.dx, n.dy))); }); return m; };
    expect(most(3)).toBeCloseTo(most(1) * 3, 5);
  });
  it("keeps the last five only, so fast typing stays cheap", () => {
    const w = createWeb("wide");
    for (let i = 0; i < 9; i++) ripple(w, i, 0, 1);
    expect(w.ripples.map((r) => r.x)).toEqual([4, 5, 6, 7, 8]);
  });
});

describe.each(KINDS)("ask with a jump (%s)", (kind) => {
  it("has each pick down at once, and nothing moves", () => {
    const w = createWeb(kind);
    ask(w, flat({ 3: 2, 9: 1 }), [3, 9], { jump: true });
    expect(landed(w)).toEqual([3, 9]);
    expect(busy(w)).toBe(false);
    expect([w.sp.x, w.sp.y]).toEqual(w.L.hub);
    const x = w.picks.map((p) => p.x);
    run(w, 0.5);
    expect(w.picks.map((p) => p.x)).toEqual(x);
  });
  it("puts one pick below the hub, and more side by side around it, inside the picture", () => {
    for (const picks of [[3], [3, 9], [3, 9, 27]]) {
      const w = createWeb(kind);
      ask(w, flat(), picks, { jump: true });
      const s = slots(w).sort((a, b) => a - b);
      expect(s.reduce((a, b) => a + b) / s.length).toBeCloseTo(w.L.hub[0], 6);
      for (let i = 1; i < s.length; i++) expect(s[i] - s[i - 1]).toBeGreaterThanOrEqual(w.L.slots);
      expect(s[0]).toBeGreaterThan(20);
      expect(s.at(-1)).toBeLessThan(w.L.w - 20);
    }
  });
  it("gives the places from left to right as the bundles are, so no two threads cross", () => {
    for (const picks of [[3, 9, 27], [80, 14, 141], [60, 61, 62]]) {
      const w = createWeb(kind);
      ask(w, flat(), picks, { jump: true });
      const byNode = picks.slice().sort((a, b) => nodeOf(w, a).x - nodeOf(w, b).x);
      const bySlot = w.picks.slice().sort((a, b) => a.slot - b.slot).map((p) => p.i);
      expect(bySlot).toEqual(byNode);
    }
  });
  it("takes the picks of the last prompt away at once", () => {
    const w = createWeb(kind);
    ask(w, flat(), [3, 9], { jump: true });
    ask(w, flat(), [9], { jump: true });
    expect(w.picks.map((p) => p.i)).toEqual([9]);
    ask(w, flat(), [], { jump: true });
    expect(w.picks).toEqual([]);
  });
});

describe("ask: the heat of the bundles", () => {
  it("is a part of the best score", () => {
    const w = createWeb("wide");
    ask(w, flat({ 0: 1, 5: 4, 155: 2 }), [], {});
    expect([w.heat[0], w.heat[5], w.heat[155], w.heat[1]]).toEqual([0.25, 1, 0.5, 0]);
  });
  it("is zero for all when nothing has a score, also after a prompt that had one", () => {
    const w = createWeb("wide");
    ask(w, flat({ 5: 4 }), [], {});
    ask(w, flat(), [], {});
    expect([...w.heat].every((v) => v === 0)).toBe(true);
    ask(w, [], [], { jump: true });
    expect([...w.heat].every((v) => v === 0)).toBe(true);
  });
});

describe.each(KINDS)("the spider gets the picks (%s)", (kind) => {
  it("goes to each bundle in the order of the picks, lets it down, and comes back to the hub", () => {
    const w = createWeb(kind);
    ask(w, flat({ 3: 3, 80: 2, 120: 1 }), [3, 80, 120]);
    expect(busy(w)).toBe(true);
    expect(landed(w)).toEqual([]);
    const got = [], where = {};
    run(w, 4, () => {
      for (const p of w.picks) if (!got.includes(p.i)) { got.push(p.i); where[p.i] = [w.sp.x, w.sp.y]; }
    });
    expect(got).toEqual([3, 80, 120]);
    for (const i of got) {
      const n = nodeOf(w, i);
      expect(Math.abs(where[i][0] - n.x)).toBeLessThan(1);
      expect(Math.abs(where[i][1] + 13 - n.y)).toBeLessThan(1);
    }
    expect(landed(w)).toEqual([3, 80, 120]);
    for (const p of w.picks) expect(p.x).toBeCloseTo(p.slot, 1);
    expect(Math.hypot(w.sp.x - w.L.hub[0], w.sp.y - w.L.hub[1])).toBeLessThan(0.01);
    expect(busy(w)).toBe(false);
  });
  it("shows a first name in less than 1.5 s and all three in less than 3 s, for each skill", () => {
    for (let i = 0; i < COUNT; i += 13) {
      const w = createWeb(kind);
      ask(w, flat(), [i, (i + 50) % COUNT, (i + 100) % COUNT]);
      run(w, 1.5);
      expect(landed(w).length, `from ${i}`).toBeGreaterThan(0);
      run(w, 1.5);
      expect(landed(w).length, `from ${i}`).toBe(3);
    }
  });
  it("runs around the hub, never out of the picture, and never faster than its speed", () => {
    const w = createWeb(kind);
    ask(w, flat(), [3, 80, 120]);
    let [x, y] = [w.sp.x, w.sp.y], fast = 0;
    run(w, 3, () => {
      const v = Math.hypot(w.sp.x - x, w.sp.y - y) / DT;
      fast = Math.max(fast, v);
      [x, y] = [w.sp.x, w.sp.y];
      expect(x > 0 && x < w.L.w && y > -14 && y < w.L.slotY).toBe(true);
    });
    expect(fast).toBeGreaterThan(200);
    expect(fast).toBeLessThanOrEqual(321);
  });
  it("holds the bundle that stays when the next prompt also picks it", () => {
    const w = createWeb(kind);
    ask(w, flat(), [3, 80]);
    run(w, 3);
    ask(w, flat(), [80, 120]);
    expect(landed(w)).toEqual([80]);
    expect(w.queue.map((q) => q.i)).toEqual([120]);
    const kept = w.picks.find((p) => p.i === 80);
    run(w, 0.1);
    expect(w.picks.find((p) => p.i === 3).up).toBe(true);
    run(w, 0.3);
    expect(w.picks.some((p) => p.i === 3)).toBe(false);
    run(w, 2.5);
    expect(landed(w)).toEqual([80, 120]);
    expect(w.picks[0]).toBe(kept);
    expect(kept.x).toBeCloseTo(kept.slot, 1);
  });
  it("takes a new prompt in the middle of a run: only the new picks come down", () => {
    const w = createWeb(kind);
    ask(w, flat(), [3, 80, 120]);
    run(w, 0.5);
    ask(w, flat(), [44]);
    run(w, 3);
    expect(landed(w)).toEqual([44]);
    expect(busy(w)).toBe(false);
  });
  it("goes home when the new prompt picks nothing", () => {
    const w = createWeb(kind);
    ask(w, flat(), [3]);
    run(w, 0.4);
    ask(w, flat(), []);
    run(w, 2.5);
    expect(landed(w)).toEqual([]);
    expect([w.sp.x, w.sp.y].map(Math.round)).toEqual(w.L.hub);
  });
  it("keeps four or more feet on the threads, and each foot near the body", () => {
    const w = createWeb(kind);
    ask(w, flat(), [3, 80, 120]);
    run(w, 3, () => {
      expect(w.sp.feet.filter((f) => f.u < 1).length).toBeLessThanOrEqual(4);
      for (const f of w.sp.feet) expect(Math.hypot(f.x - w.sp.x, f.y - w.sp.y)).toBeLessThan(75);
    });
    // At rest each foot is close to its own place again: four on each side.
    run(w, 1);
    w.sp.feet.forEach((f, k) => expect(Math.sign(f.x - w.sp.x)).toBe(k < 4 ? -1 : 1));
  });
  it("looks where it goes, and down at a bundle that it takes", () => {
    const w = createWeb(kind);
    const right = Array.from({ length: COUNT }, (_, i) => i).sort((a, b) => nodeOf(w, b).x - nodeOf(w, a).x)[0];
    ask(w, flat(), [right]);
    const looks = [];
    run(w, 1, () => looks.push([w.sp.grab, ...w.sp.look]));
    expect(looks.some(([g, x]) => g === null && x === 1)).toBe(true);
    for (const [g, x, y] of looks) if (g !== null) expect([x, y]).toEqual([0, 1]);
  });
});

describe("the eyes", () => {
  it("close for a short time, again and again, with different pauses", () => {
    const w = createWeb("wide");
    const shut = [];
    let was = false;
    run(w, 30, () => { const now = w.sp.blink < 0; if (now && !was) shut.push({ at: w.t, n: 0 }); if (now) shut.at(-1).n++; was = now; });
    expect(shut.length).toBeGreaterThan(5);
    expect(shut.length).toBeLessThan(16);
    for (const s of shut) expect(s.n * DT).toBeLessThan(0.16);
    const gaps = shut.slice(1).map((s, i) => Math.round((s.at - shut[i].at) * 4));
    expect(new Set(gaps).size).toBeGreaterThan(1);
  });
});

describe.each(KINDS)("paintWeb (%s)", (kind) => {
  it("changes nothing in the state and gives the same picture for the same state", () => {
    const w = createWeb(kind);
    ask(w, flat({ 3: 1 }), [3]);
    run(w, 0.3);
    const before = JSON.stringify({ ...w, bg: null });
    const a = paint(w), b = paint(w);
    expect(diff(a, b)).toBe(0);
    expect(JSON.stringify({ ...w, bg: null })).toBe(before);
  });
  it("draws each bundle at its place, and a hot one larger and in the accent", () => {
    const w = createWeb(kind);
    const cold = paint(w);
    // The spider covers the bundles near the hub.
    const clear = Array.from({ length: COUNT }, (_, i) => i).filter((i) => { const n = nodeOf(w, i); return Math.hypot(n.x - w.L.hub[0], n.y - w.L.hub[1]) > 45; });
    for (const i of clear) { const n = nodeOf(w, i); expect(near(cold, n.x, n.y, 3, T.silk), `skill ${i}`).toBeGreaterThan(4); }
    const i = clear[5], n = nodeOf(w, i);
    w.still = true;
    ask(w, flat({ [i]: 1 }), [], { jump: true });
    const hot = paint(w);
    expect(near(hot, n.x, n.y, 3, T.light)).toBeGreaterThan(6);
    expect(near(hot, n.x, n.y, 3, T.ink)).toBeGreaterThan(near(cold, n.x, n.y, 3, T.ink));
  });
  it("shows a waiting pick in the signal tone, then a cocoon on its thread at its place below the web", () => {
    const w = createWeb(kind);
    const none = paint(w);
    const i = Array.from({ length: COUNT }, (_, k) => k).find((k) => { const n = nodeOf(w, k); return n.y < w.L.hub[1] - 50; });
    const n = nodeOf(w, i);
    ask(w, flat({ [i]: 1 }), [i]);
    expect(near(paint(w), n.x, n.y, 4, T.mark)).toBeGreaterThan(6);
    run(w, 4);
    const g = paint(w);
    expect(near(g, n.x, n.y, 3, T.mark)).toBe(0);
    const { slot } = w.picks[0];
    let more = 0;
    for (let y = w.L.slotY; y < w.L.slotY + 10; y++) for (let x = slot - 4; x < slot + 4; x++) if (at(g, Math.round(x), y) !== at(none, Math.round(x), y)) more++;
    expect(more).toBeGreaterThan(30);
  });
  it("sends a pulse from the words to the web, for a short time", () => {
    const w = createWeb(kind);
    ask(w, flat(), []);
    stepWeb(w, 0.02);
    const [x, y] = w.L.door;
    expect(near(paint(w), x, y, 14, T.mark)).toBeGreaterThan(3);
    run(w, 0.5);
    expect(near(paint(w), x, y, 14, T.mark)).toBe(0);
  });
  it("shakes a hot bundle, but not in a still picture", () => {
    const shot = (still, t) => { const w = createWeb(kind); w.still = still; ask(w, flat({ 3: 1, 40: 0.6 }), [], { jump: true }); w.t = t; w.sp.blink = 2; return paint(w); };
    expect(diff(shot(true, 0.01), shot(true, 0.05))).toBe(0);
    expect(diff(shot(false, 0.01), shot(false, 0.05))).toBeGreaterThan(0);
  });
  it("draws the spider where it is", () => {
    const w = createWeb(kind);
    const home = paint(w);
    w.sp.x += 40; w.sp.feet.forEach((f) => { f.x += 40; });
    const away = paint(w);
    const [x, y] = w.L.hub;
    expect(near(home, x, y, 6, T.body)).toBeGreaterThan(60);
    expect(near(away, x + 40, y, 6, T.body)).toBeGreaterThan(60);
    expect(near(away, x, y, 6, T.body)).toBeLessThan(30);
  });
});

describe("the layouts", () => {
  it("have room for the names of the skills below the web", () => {
    for (const k of KINDS) expect(LAYOUT[k].h - LAYOUT[k].slotY).toBeGreaterThanOrEqual(24);
  });
});
