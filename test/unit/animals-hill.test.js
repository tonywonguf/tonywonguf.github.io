// The hill of the marmots: src/lib/animals/hill.js. The board decides, the hill shows it.
import { describe, it, expect } from "vitest";
import { T, at, grid } from "../../src/lib/animals/pixel.js";
import { HILL, bubbles, createHill, home, idle, paintHill, puff, stepHill, working } from "../../src/lib/animals/hill.js";
import { accept, addTask, answer, columnOf, createBoard, tick } from "../../src/lib/board.js";

const KINDS = ["wide", "narrow"];
const DT = 1 / 60;
const NAMES = ["one", "two", "three"];
const board = (...tasks) => createBoard({ agents: NAMES, tasks });
/** Board and hill go on together, as in the browser. */
const run = (h, b, s, each) => { for (let t = 0; t < s - 1e-9; t += DT) { tick(b, DT * 1000); stepHill(h, b, DT); each?.(); } };
/** The dust beside a place. A free marmot that digs makes dust in its own hole. */
const near = (h, x, far = 20) => h.dust.filter((p) => Math.abs(p.x - x) < far);
/** Only the picture goes on. The board stands still. */
const rest = (h, b, s, each) => { for (let t = 0; t < s - 1e-9; t += DT) { stepHill(h, b, DT); each?.(); } };
const paint = (h, b) => { const g = grid(h.L.w, h.L.h); paintHill(h, b, g); return g; };
const count = (g, t, x0 = 0, y0 = 0, x1 = g.w, y1 = g.h) => { let n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (at(g, x, y) === t) n++; return n; };
const diff = (a, b) => a.a.reduce((n, v, i) => n + (v !== b.a[i]), 0);

describe.each(KINDS)("a new hill (%s)", (kind) => {
  const h = createHill(kind);
  it("has a marmot for each hole, from left to right, inside the picture", () => {
    expect(h.m.map((m) => m.x)).toEqual(HILL[kind].xs);
    for (const m of h.m) expect(m.x > 30 && m.x < h.L.w - 30 && m.up > 40 && m.room < h.L.h - 8, `${m.x}`).toBe(true);
  });
  it("starts with each marmot in its shaft: below the grass, above its room", () => {
    for (const m of h.m) { expect(m.y).toBeGreaterThan(m.up); expect(m.y).toBeLessThan(m.room); expect(m.hold).toBe(null); }
  });
  it("turns the last marmot to the left, so its slip stays in the picture", () => {
    expect(h.m.map((m) => m.dir)).toEqual([1, 1, -1]);
  });
  it("has the light of the season on the left wall and the ceiling of each hole, not on the right wall or the bed", () => {
    const [rw, rh] = h.L.room;
    for (const m of h.m) {
      const ry = m.up + h.L.deep;
      const left = count(h.bg, T.ray, m.x - rw - 6, m.up + 5, m.x, ry + rh - 4), right = count(h.bg, T.ray, m.x + rw - 6, ry - rh + 6, m.x + rw + 4, ry + rh + 4);
      expect(left, `${m.x}`).toBeGreaterThan(60);
      expect(right, `${m.x}`).toBeLessThan(4);
      expect(count(h.bg, T.ray, m.x - rw + 8, ry + rh - 1, m.x + rw - 8, ry + rh + 6), `${m.x}`).toBe(0);
    }
  });
  it("has whole numbers for the ground", () => {
    for (let x = 0; x < h.L.w; x += 7) expect(Number.isInteger(h.ground(x))).toBe(true);
  });
});

describe("working", () => {
  it("gives the task of a marmot, or null", () => {
    const b = board({ title: "a", parts: 3 });
    expect(working(null, b, 0)).toBe(null);
    tick(b, 1000);
    expect(working(null, b, 0)).toBe(b.tasks[0]);
    expect(working(null, b, 1)).toBe(null);
  });
});

describe("home: the hole at which a task lies", () => {
  it("is the hole of the agent that has it", () => {
    const b = board({ title: "a" }, { title: "b" });
    tick(b, 1000);
    b.tasks[0].agent = "three";
    expect(home(createHill("wide"), b, b.tasks[0])).toBe(2);
    expect(home(createHill("wide"), b, b.tasks[1])).toBe(1);
  });
  it("goes to the free marmots first, one for each, then to the first of them again", () => {
    const h = createHill("wide"), b = board();
    const at = [];
    for (const title of ["a", "b", "c", "d"]) { const t = addTask(b, { title }); stepHill(h, b, 0.001); at.push(h.slips.get(t.id).i); }
    expect(at).toEqual([0, 1, 2, 0]);
  });
  it("goes past a marmot that works", () => {
    const h = createHill("wide"), b = board({ title: "a", parts: 3 });
    tick(b, 1000);
    stepHill(h, b, 0.001);
    const t = addTask(b, { title: "b" });
    expect(home(h, b, t)).toBe(1);
  });
  it("stays the same until a marmot takes it", () => {
    const h = createHill("wide"), b = board();
    const x = addTask(b, { title: "x" });
    stepHill(h, b, 0.001);
    b.agents[0].task = 99;
    expect(home(h, b, x)).toBe(0);
    b.agents[0].task = null;
    x.agent = "two";
    b.agents[1].task = x.id;
    stepHill(h, b, 0.001);
    expect(h.slips.get(x.id).i).toBe(1);
    expect(Math.abs(h.slips.get(x.id).x - h.m[1].x)).toBeLessThan(30);
  });
});

describe("bubbles", () => {
  it("shows one for each marmot: a question, then finished work, then a new task", () => {
    const h = createHill("wide"), b = board();
    expect(bubbles(h, b)).toEqual([null, null, null]);
    const mk = (title, o) => Object.assign(addTask(b, { title }), { agent: "one", ...o });
    const work = mk("work");
    h.m[0].hold = work.id;
    expect(bubbles(h, b)[0]).toBe(null);
    const r1 = mk("review 1", { review: true }), r2 = mk("review 2", { review: true });
    expect(bubbles(h, b)[0]).toBe(r1);
    r1.accepted = true;
    expect(bubbles(h, b)[0]).toBe(r2);
    work.ask = "Really?";
    expect(bubbles(h, b)).toEqual([work, null, null]);
    work.ask = null;
    r2.accepted = true;
    expect(bubbles(h, b)[0]).toBe(null);
  });
  it("shows a new task until its marmot has the slip", () => {
    const h = createHill("wide"), b = board({ title: "new" });
    expect(bubbles(h, b)[0]).toBe(b.tasks[0]);
    tick(b, 1000);
    expect(columnOf(b.tasks[0])).toBe("progress");
    expect(bubbles(h, b)[0]).toBe(b.tasks[0]);
    h.m[0].hold = b.tasks[0].id;
    expect(bubbles(h, b)[0]).toBe(null);
  });
});

describe.each(KINDS)("the way of a task (%s)", (kind) => {
  it("falls on the grass beside the hole, with dust", () => {
    const h = createHill(kind), b = board({ title: "a" });
    stepHill(h, b, 0.001);
    const s = h.slips.get(1);
    expect(s.y).toBeLessThan(0);
    expect(s.show).toBe(true);
    expect(s.x - h.m[0].x).toBeGreaterThanOrEqual(20);
    expect(s.x - h.m[0].x).toBeLessThan(28);
    let last = s.y, dust = 0;
    rest(h, b, 1.2, () => { expect(s.y).toBeGreaterThanOrEqual(last); last = s.y; dust = Math.max(dust, near(h, s.x).length); });
    expect(s.y).toBe(h.ground(s.x) + 1);
    expect(dust).toBe(5);
    expect(near(h, s.x)).toEqual([]);
  });
  it("then the marmot climbs out, takes the slip, and works on it in its room", () => {
    const h = createHill(kind), b = board({ title: "a", parts: 3 });
    const m = h.m[0], seen = [];
    let out = 1e9, held = null;
    run(h, b, 3.6, () => {
      if (seen.at(-1) !== m.mode) seen.push(m.mode);
      out = Math.min(out, m.y);
      if (m.hold !== null && !held) held = { y: m.y, dx: m.dx, slip: h.slips.get(1).y };
    });
    expect(seen).toEqual(["peek", "fetch", "work"]);
    expect(out).toBe(m.up);
    // It takes the slip when it stands on the grass, went to it, and the slip lies there.
    expect(held).toEqual({ y: m.up, dx: 7, slip: h.ground(h.slips.get(1).x) + 1 });
    expect(m.hold).toBe(1);
    expect([m.y, m.dx, m.moving]).toEqual([m.room, 0, false]);
    expect(h.slips.get(1).show).toBe(false);
  });
  it("a question brings it up; it whistles again and again until the answer, then goes down", () => {
    const h = createHill(kind), b = board({ title: "a", parts: 2, ask: "Which one?" });
    run(h, b, 5);
    const m = h.m[0];
    expect(columnOf(b.tasks[0])).toBe("needs-you");
    expect([m.mode, m.y, m.moving]).toEqual(["whistle", m.up, false]);
    const blows = new Set();
    run(h, b, 6, () => blows.add(m.blow));
    expect(blows.size).toBeGreaterThanOrEqual(4);
    expect(blows.size).toBeLessThanOrEqual(5);
    answer(b, 1, "yes");
    run(h, b, 0.9);
    expect([m.mode, m.y]).toEqual(["work", m.room]);
  });
  it("finished work: it lays the slip on the grass, is glad, and looks out of its hole", () => {
    const h = createHill(kind), b = board({ title: "a", parts: 1 });
    const m = h.m[0], seen = [];
    run(h, b, 4.4, () => { if (seen.at(-1) !== m.mode) seen.push(m.mode); });
    expect(seen).toEqual(["peek", "fetch", "work", "lay", "peek"]);
    expect(columnOf(b.tasks[0])).toBe("review");
    expect(m.hold).toBe(null);
    expect(m.cheer).toBeGreaterThan(2);
    expect(h.slips.get(1).show).toBe(true);
    expect([m.y, m.dx]).toEqual([m.up + 20, 0]);
  });
  it("each accepted task grows one flower beside the hole, each at its own place", () => {
    const h = createHill(kind), b = board(...Array.from({ length: 6 }, (_, i) => ({ title: `t${i}`, parts: 1 })));
    b.agents[1].free = b.agents[2].free = 1e9; // one marmot does all of them
    run(h, b, 16);
    expect(h.flowers).toEqual([]);
    for (const t of b.tasks) expect(accept(b, t.id)).toBe(true);
    run(h, b, 1);
    expect(h.flowers).toHaveLength(6);
    expect(new Set(h.flowers.map((f) => f.x)).size).toBe(6);
    for (const f of h.flowers) { expect(f.i).toBe(0); expect(Math.abs(f.x - h.m[0].x)).toBeGreaterThan(26); expect(Math.abs(f.x - h.m[0].x)).toBeLessThan(36); }
    expect([...h.slips.values()].some((s) => s.show)).toBe(false);
  });
  it("the marmots work at the same time, each in its own room", () => {
    const h = createHill(kind), b = board({ title: "a", parts: 3 }, { title: "b", parts: 3 }, { title: "c", parts: 3 });
    run(h, b, 3.6);
    expect(h.m.map((m) => [m.mode, m.hold])).toEqual([["work", 1], ["work", 2], ["work", 3]]);
  });
});

describe("a marmot in its shaft", () => {
  it("moves in even steps, never past its goal", () => {
    const h = createHill("wide"), b = board({ title: "a", parts: 3 });
    const m = h.m[0];
    let y = m.y;
    run(h, b, 4, () => {
      expect(Math.abs(m.y - y)).toBeLessThan(62 * 2.2 * DT + 0.51);
      expect(m.y).toBeGreaterThanOrEqual(m.up);
      expect(m.y).toBeLessThanOrEqual(m.room);
      y = m.y;
    });
  });
  it("goes slowly when it only looks out", () => {
    const h = createHill("wide"), b = board();
    const m = h.m[0];
    m.y = m.up + 60;
    rest(h, b, 0.5);
    const slow = m.up + 60 - m.y;
    expect(slow).toBeGreaterThan(15);
    expect(slow).toBeLessThan(30);
  });
});

describe("a marmot with no task", () => {
  it("looks out, digs, waves, and looks out again; the three do not do the same", () => {
    const seen = [];
    for (let t = 0; t < 22; t += 0.05) if (seen.at(-1) !== idle(t, 0)) seen.push(idle(t, 0));
    expect(seen).toEqual(["peek", "dig", "wave", "peek", "dig", "wave", "peek"]);
    let same = 0;
    for (let t = 0; t < 22; t += 0.05) same += idle(t, 0) === idle(t, 1) && idle(t, 1) === idle(t, 2);
    expect(same / 440).toBeLessThan(0.2);
  });
  it("digs on the floor of its room with dust to both sides, and waves on the grass", () => {
    const h = createHill("wide"), b = board();
    const m = h.m[0], at = {}, sides = new Set();
    rest(h, b, 11, () => { if (!m.moving) at[m.mode] = m.y; if (m.mode === "dig") for (const p of near(h, m.x, 40)) sides.add(Math.sign(p.vx)); });
    expect(at).toEqual({ peek: m.up + 20, dig: m.room, wave: m.up });
    expect([...sides].sort()).toEqual([-1, 1]);
  });
  it("looks to both sides only while it looks out, and to the front at its work", () => {
    const h = createHill("wide"), b = board();
    const m = h.m[0], looks = {};
    rest(h, b, 11, () => (looks[m.mode] ??= new Set()).add(m.look));
    expect([...looks.peek].sort()).toEqual([-1, 0, 1]);
    expect([...looks.dig, ...looks.wave]).toEqual([0, 0]);
    addTask(b, { title: "a", parts: 4 });
    run(h, b, 3, () => { if (working(h, b, 0)) expect(m.look).toBe(0); });
    expect(m.mode).toBe("work");
  });
  it("leaves its hole for a new task at once", () => {
    const h = createHill("wide"), b = board();
    run(h, b, 7);
    expect(h.m[0].mode).toBe("dig");
    addTask(b, { title: "a", parts: 4 });
    run(h, b, 0.1);
    expect(h.m[0].mode).toBe("fetch");
  });
});

describe("a jump", () => {
  it("gives the state at the end of the way, with no dust", () => {
    for (const [ms, mode] of [[1500, "work"], [4000, "whistle"]]) {
      const b = tick(board({ title: "a", parts: 2, ask: "Which one?" }), ms), h = createHill("wide");
      for (let i = 0; i < 4; i++) stepHill(h, b, 0.001, { jump: true });
      const slow = createHill("wide");
      rest(slow, b, 4);
      for (const k of ["mode", "y", "dx", "hold", "moving"]) expect(h.m[0][k], k).toBe(slow.m[0][k]);
      expect(h.m[0].mode).toBe(mode);
      expect(h.dust).toEqual([]);
      expect(h.slips.get(1).y).toBe(slow.slips.get(1).y);
    }
  });
  it("shows a flower at its full height at once", () => {
    const b = tick(board({ title: "a", parts: 1 }), 3000), h = createHill("wide");
    accept(b, 1);
    const bare = createHill("wide");
    stepHill(bare, board(), 0.001, { jump: true });
    stepHill(h, b, 0.001, { jump: true });
    const [f] = h.flowers;
    const g = paint(h, b), g0 = paint(bare, board());
    let n = 0;
    for (let y = h.ground(f.x) - 14; y <= h.ground(f.x); y++) for (let x = f.x - 3; x < f.x + 4; x++) if (at(g, x, y) !== at(g0, x, y)) n++;
    expect(n).toBeGreaterThan(10);
  });
});

describe("dust", () => {
  it("goes out to both sides and up, then falls and ends", () => {
    const h = createHill("wide"), b = board();
    puff(h, 100, 50, 5);
    expect(h.dust).toHaveLength(5);
    expect(h.dust.map((p) => Math.sign(p.vx))).toEqual([-1, -1, 0, 1, 1]);
    expect(h.dust.every((p) => p.vy < 0 && p.c === T.g5)).toBe(true);
    const p = h.dust[4];
    rest(h, b, 0.1);
    expect(p.x).toBeGreaterThan(100);
    expect(p.y).toBeLessThan(50);
    const top = p.y;
    rest(h, b, 0.3);
    expect(p.y).toBeGreaterThan(top - 6);
    rest(h, b, 0.1);
    expect(h.dust).toEqual([]);
  });
  it("takes a color, and one grain is no fault", () => {
    const h = createHill("wide");
    puff(h, 1, 1, 1, T.mark);
    expect(h.dust[0].c).toBe(T.mark);
    expect(Number.isFinite(h.dust[0].vx)).toBe(true);
  });
  it("flies from the work in the room", () => {
    const h = createHill("wide"), b = board({ title: "a", parts: 3 });
    run(h, b, 3);
    let most = 0;
    const m = h.m[0];
    run(h, b, 0.8, () => { most = Math.max(most, near(h, m.x, 40).length); });
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThan(4);
  });
});

describe("the eyes of the marmots", () => {
  it("close for a short time, each at its own times", () => {
    const h = createHill("wide"), b = board();
    const shut = [0, 0, 0];
    let all = 0, n = 0;
    rest(h, b, 20, () => { const c = h.m.map((m) => m.blink < 0); c.forEach((v, i) => { shut[i] += v; }); all += c.every(Boolean); n++; });
    for (const s of shut) { expect(s / n).toBeGreaterThan(0.015); expect(s / n).toBeLessThan(0.12); }
    expect(all / n).toBeLessThan(0.01);
  });
});

describe.each(KINDS)("paintHill (%s)", (kind) => {
  const states = () => {
    const b = board({ title: "a", parts: 2, ask: "Which one?" }, { title: "b", parts: 3 });
    tick(b, 4000);
    b.tasks[1].since = 1e9;
    const h = createHill(kind);
    for (let i = 0; i < 4; i++) stepHill(h, b, 0.001, { jump: true });
    return { h, b };
  };
  it("changes nothing in the state and gives the same picture for the same state", () => {
    const { h, b } = states();
    const see = () => JSON.stringify([{ ...h, bg: null }, [...h.slips], b]);
    const before = see();
    const one = paint(h, b), two = paint(h, b);
    expect(diff(one, two)).toBe(0);
    expect(see()).toBe(before);
  });
  it("shows the one with the question on the grass, the worker in its lit room, the free one in its hole", () => {
    const { h, b } = states();
    const g = paint(h, b);
    // The light of the season lies on a part of the coat.
    const coat = (m, y0, y1) => [T.body, T.ray].reduce((n, t) => n + count(g, t, m.x - 14, y0, m.x + 14, y1), 0);
    const [ask, work, free] = h.m;
    expect(coat(ask, ask.up - 28, ask.up)).toBeGreaterThan(120);
    expect(coat(work, work.up - 28, work.up)).toBe(0);
    expect(coat(work, work.room - 30, work.room)).toBeGreaterThan(50);
    expect(coat(free, free.up - 14, free.up)).toBeGreaterThan(30);
    expect(coat(free, free.up - 28, free.up)).toBeLessThan(coat(ask, ask.up - 28, ask.up));
    // The lamp is on in the room of the worker only.
    const lamp = (m) => { const [rw] = h.L.room; return count(g, T.light, m.x - rw + 5, m.room - 26, m.x - rw + 12, m.room - 12); };
    expect(lamp(work)).toBeGreaterThan(3);
    expect(lamp(free)).toBe(0);
  });
  it("draws arcs beside the head while a marmot whistles", () => {
    const { h, b } = states();
    const m = h.m[0];
    const arcs = () => count(paint(h, b), T.mark, m.x - 34, m.up - 32, m.x - 13, m.up) + count(paint(h, b), T.mark, m.x + 13, m.up - 32, m.x + 34, m.up);
    expect(arcs()).toBe(0);
    m.blow = h.t;
    h.t += 0.35;
    expect(arcs()).toBeGreaterThan(20);
    h.t += 0.5;
    expect(arcs()).toBe(0);
  });
  it("marks a slip that waits for the person, and shows no slip that a marmot holds", () => {
    const b = tick(board({ title: "a", parts: 1 }), 3000), h = createHill(kind);
    for (let i = 0; i < 4; i++) stepHill(h, b, 0.001, { jump: true });
    const s = h.slips.get(1);
    const strip = () => count(paint(h, b), T.mark, Math.round(s.x) - 7, s.y - 14, Math.round(s.x) + 8, s.y + 1);
    expect(strip()).toBeGreaterThan(10);
    const lies = paint(h, b);
    h.m[0].hold = 1;
    expect(strip()).toBe(0);
    h.m[0].hold = null;
    s.show = false;
    const away = paint(h, b);
    expect(diff(lies, away)).toBeGreaterThan(40);
    accept(b, 1);
    expect(strip()).toBe(0);
  });
  it("a glad marmot hops", () => {
    const b = board(), h = createHill(kind);
    for (let i = 0; i < 60; i++) stepHill(h, b, DT);
    const m = h.m[1];
    const topOf = (g) => { for (let y = 0; y < g.h; y++) if (count(g, T.shade, m.x - 8, y, m.x + 8, y + 1) > 3) return y; return -1; };
    const low = topOf(paint(h, b));
    m.cheer = h.t - 0.25;
    expect(low - topOf(paint(h, b))).toBe(5);
    m.cheer = h.t - 0.6;
    expect(topOf(paint(h, b))).toBe(low);
  });
  it("a flower grows from the ground", () => {
    const { h, b } = states();
    const x = h.m[1].x + 34;
    const tall = (age) => { h.flowers = [{ i: 1, x, t: h.t - age }]; const g = paint(h, b); h.flowers = []; return diff(g, paint(h, b)); };
    expect(tall(0)).toBe(0);
    expect(tall(0.15)).toBeGreaterThan(0);
    expect(tall(1)).toBeGreaterThan(tall(0.15));
    expect(tall(5)).toBe(tall(1));
  });
  it("draws the dust in its color", () => {
    const { h, b } = states();
    h.dust = [{ x: 100, y: 5, c: T.mark }];
    expect(at(paint(h, b), 100, 5)).toBe(T.mark);
  });
});
