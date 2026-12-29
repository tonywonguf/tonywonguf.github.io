// The web of the spider: src/lib/animals/web.js.
import { describe, it, expect } from "vitest";
import { T, at, grid } from "../../src/lib/animals/pixel.js";
import { COUNT, LAYOUT, ask, busy, createWeb, landed, nodeOf, paintWeb, ripple, skillAt, spot, stepWeb, tags } from "../../src/lib/animals/web.js";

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
      expect(n.x > 0 && n.x < w.L.w && n.y > 0 && n.y < w.L.h, `skill ${i} at ${n.x},${n.y}`).toBe(true);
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
    const a = JSON.stringify(w.picks);
    run(w, 0.5);
    expect(JSON.stringify(w.picks)).toBe(a);
  });
  it("puts the picks one below the other in their order, inside the picture", () => {
    for (const picks of [[3], [9, 3], [27, 3, 9]]) {
      const w = createWeb(kind);
      ask(w, flat(), picks, { jump: true });
      const s = slots(w);
      expect(w.picks.map((p) => p.i)).toEqual(picks);
      expect(new Set(s.map((p) => p.x)).size).toBe(1);
      // A cocoon is 9 cells high, so two never lie over each other.
      for (let i = 1; i < s.length; i++) expect(s[i].y - s[i - 1].y).toBeGreaterThan(9);
      for (const p of s) expect(p.x > 4 && p.x < w.L.w - 4).toBe(true);
      for (const p of s.slice(0, 2)) expect(p.y > 0 && p.y < w.L.h - 8, `${p.y}`).toBe(true);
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
    expect(slots(w)).toEqual([0, 1, 2].map((k) => spot(w, k)));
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
      expect(x > 0 && x < w.L.w && y > -14 && y < w.L.h).toBe(true);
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
    // It moves up to the first place, because it is the first pick now.
    expect(slots(w)).toEqual([spot(w, 0), spot(w, 1)]);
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
  it("shows a waiting pick in the signal tone, then a cocoon on its thread at its place", () => {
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
    for (let y = slot.y; y < slot.y + 10; y++) for (let x = slot.x - 4; x < slot.x + 4; x++) if (at(g, x, y) !== at(none, x, y)) more++;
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
  it("has the light of the season on the threads at the lower right, and more of it to the edge", () => {
    const w = createWeb(kind), { hub: [hx, hy], rx, ry } = w.L;
    w.sp.x = 40; w.sp.y = 40; w.sp.feet.forEach((f) => { f.x = 40; f.y = 40; });
    const g = paint(w);
    const bands = [[0, 0], [0, 0], [0, 0]]; // light and all threads: near the hub, in the middle, at the edge
    for (let y = 0; y < g.h; y++)
      for (let x = 0; x < g.w; x++) {
        const t = at(g, x, y), wood = at(w.bg, x, y);
        if (Math.abs(x - 40) < 48 && Math.abs(y - 40) < 48) continue;
        const u = ((x - hx) / rx + (y - hy) / ry) * Math.SQRT1_2;
        if (t !== T.ray) { if ([T.g3, T.g4].includes(t) && t !== wood && x >= hx && y >= hy) bands[Math.min(2, Math.max(0, Math.floor(u * 3)))][1]++; continue; }
        if (wood === T.ray) continue;
        expect(x >= hx && y >= hy && u > 0.05, `${x},${y}`).toBe(true);
        const n = bands[Math.min(2, Math.floor(u * 3))]; n[0]++; n[1]++;
      }
    const [a, b, c] = bands.map(([n, all]) => n / all);
    expect(a).toBeLessThan(0.45);
    expect(b).toBeGreaterThan(a + 0.15);
    expect(c).toBeGreaterThan(0.8); // the bundles have gray cells too
  });
  it("keeps each bundle, each pick and each mark free of the light", () => {
    const w = createWeb(kind);
    w.still = true;
    const low = Array.from({ length: COUNT }, (_, i) => i).filter((i) => { const n = nodeOf(w, i); return n.x > w.L.hub[0] + 40 && n.y > w.L.hub[1] + 20; });
    expect(low.length).toBeGreaterThan(5);
    ask(w, flat(Object.fromEntries(low.map((i) => [i, 1]))), low.slice(0, 2));
    const g = paint(w);
    for (const i of low) { const n = nodeOf(w, i); expect(near(g, n.x, n.y, 1, T.ray), `skill ${i}`).toBe(0); }
    for (const i of low.slice(0, 2)) { const n = nodeOf(w, i); expect(near(g, n.x, n.y, 4, T.mark)).toBeGreaterThan(6); }
  });
  it("has no light across the trunk where the next scene goes on with it", () => {
    const { bg } = createWeb(kind);
    for (let y = bg.h - 6; y < bg.h; y++) {
      let n = 0;
      for (let x = 0; x < bg.w; x++) if (at(bg, x, y) === T.ray) n++;
      expect(n, `row ${y}`).toBeLessThan(8);
    }
  });
  it("lights the side of each leg that looks to the right", () => {
    const w = createWeb(kind), g = paint(w);
    const [x, y] = w.L.hub;
    // The outer half of the legs: the cells left and right of the body.
    const legs = (x0, x1) => { let n = 0; for (let j = y - 30; j < y + 24; j++) for (let i = x0; i < x1; i++) if (at(g, i, j) === T.ray && at(g, i - 1, j) === T.body) n++; return n; };
    expect(legs(x + 14, x + 32)).toBeGreaterThan(12);
    expect(legs(x - 32, x - 14)).toBeGreaterThan(4);
    expect(legs(x + 14, x + 32)).toBeGreaterThan(legs(x - 32, x - 14));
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

describe("spot: the place of a picked bundle", () => {
  it("has room for a second name in the picture, and goes down by the same step each time", () => {
    for (const k of KINDS) {
      const w = createWeb(k), y = [0, 1, 2].map((i) => spot(w, i).y);
      expect(y[2] - y[1]).toBe(y[1] - y[0]);
      expect(y[1]).toBeLessThan(LAYOUT[k].h - 8);
    }
  });
  it("on a phone goes to the left for a long name, so bundle and name are in the middle, up to a limit", () => {
    const w = createWeb("narrow"), x = (chars) => spot(w, 0, chars).x;
    expect(x(3)).toBeLessThan(w.L.hub[0]);
    expect(x(20)).toBeLessThan(x(8));
    expect(x(60)).toBe(x(90));
    expect(x(90)).toBeGreaterThan(20);
    expect(spot(w, 0)).toEqual(spot(w, 0, 8));
  });
  it("on a desktop stays beside the words of the visitor", () => {
    const w = createWeb("wide");
    expect(spot(w, 0, 3)).toEqual(spot(w, 0, 60));
    expect(spot(w, 0).x).toBeLessThan(w.L.hub[0] - w.L.rx);
  });
});

describe.each(KINDS)("tags: names at their bundles (%s)", (kind) => {
  const names = Array.from({ length: COUNT }, (_, i) => `skill-${i}`);
  const all = names.map((_, i) => i);
  const most = kind === "wide" ? 5 : 4;
  const free = (w) => tags(w, names, all)[0].i;
  it("shows a few names, and none over another or over the spider", () => {
    const w = createWeb(kind);
    const list = tags(w, names, all);
    expect(list).toHaveLength(most);
    for (const [k, a] of list.entries()) {
      const n = nodeOf(w, a.i);
      expect(a.x).toBe(n.x);
      expect(a.y).toBeGreaterThan(n.y);
      expect(a.x - a.half > 0 && a.x + a.half < w.L.w && a.y < w.L.h, names[a.i]).toBe(true);
      expect(Math.abs(a.x - w.L.hub[0]) > a.half + 20 || Math.abs(a.y - w.L.hub[1]) > 20, names[a.i]).toBe(true);
      for (const b of list.slice(k + 1)) expect(Math.abs(a.x - b.x) > a.half + b.half || Math.abs(a.y - b.y) > 7).toBe(true);
    }
  });
  it("shows the best scores before the known ones, and each name one time", () => {
    const w = createWeb(kind);
    const [a, b, c] = tags(w, names, all, 3).map((t) => t.i);
    ask(w, flat({ [b]: 4, [c]: 3 }), [], { jump: true });
    expect(tags(w, names, [a, b, c]).map((t) => t.i)).toEqual([b, c, a]);
    // A weak score is no match, so its name does not come first.
    ask(w, flat({ [b]: 4, [c]: 1 }), [], { jump: true });
    expect(tags(w, names, [a]).map((t) => t.i)).toEqual([b, a]);
  });
  it("does not show a skill that is picked, one that waits, or one that is not in the list", () => {
    const w = createWeb(kind);
    const i = free(w);
    expect(tags(w, names, [-1, i]).map((t) => t.i)).toEqual([i]);
    ask(w, flat({ [i]: 1 }), [i]);
    expect(tags(w, names, [i])).toEqual([]);
    run(w, 3);
    expect(tags(w, names, [i])).toEqual([]);
    ask(w, flat(), []);
    expect(tags(w, names, [i]).map((t) => t.i)).toEqual([i]);
  });
  it("leaves out a name that is too long for its place", () => {
    const w = createWeb(kind);
    const i = free(w);
    const long = names.slice();
    long[i] = "x".repeat(120);
    expect(tags(w, long, [i])).toEqual([]);
  });
});
