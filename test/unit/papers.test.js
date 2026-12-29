import { crc32 } from "node:zlib";
import { describe, it, expect } from "vitest";
import { T, at, grid } from "../../src/lib/animals/pixel.js";
import { between, paintGator, POSES } from "../../src/lib/animals/gator.js";
import { HAND, PAPERS, TOTAL, blow, bump, byHand, createPapers, finished, lively, paintPapers, places, runScript, settle, sheet, sheetAt, stepPapers } from "../../src/lib/animals/papers.js";

const sum = (g) => crc32(g.a).toString(16).padStart(8, "0");
const rows = (list) => Array.from({ length: Math.ceil(list.length / 8) }, (_, i) => list.slice(i * 8, i * 8 + 8).join(" "));
const picture = (s) => { const g = grid(s.L.w, s.L.h); paintPapers(s, g); return g; };
const play = (s, seconds, each = () => {}) => { for (let f = 0; f < Math.round(seconds * 30); f++) { stepPapers(s, 1 / 30); each(f); } };
const marks = (s) => s.sheets.filter((p) => p.mark).length;

describe.each(["wide", "narrow"])("the hill (%s)", (kind) => {
  const L = PAPERS[kind];
  it("has 600 sheets on the picture, with the big ones in front", () => {
    const list = places(L);
    expect(list).toHaveLength(TOTAL);
    expect(TOTAL).toBe(600);
    for (const p of list) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x + p.w).toBeLessThanOrEqual(L.w);
      expect(p.y - p.h).toBeGreaterThan(L.ridge);
    }
    const sizes = L.rows.map(([, w]) => w);
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
  });
  it("leaves air between the lowest row and the head of the gator, also when it lifts the stamp", () => {
    const g = grid(L.w, L.h);
    paintGator(g, L.x, L.floor + 1, POSES.lift, { breath: 0, shut: false, wag: 0, held: true });
    const first = g.a.findIndex(Boolean), cols = [L.x - 10, L.x + 40];
    const foot = Math.max(...places(L).filter((p) => p.x > cols[0] && p.x < cols[1]).map((p) => p.y));
    expect(Math.floor(first / L.w) - foot).toBeGreaterThanOrEqual(3);
  });
  it("the slips in the back have one flat tone, and the sheets in front have lines", () => {
    const [back, front] = [L.rows[0], L.rows.at(-1)].map(([, w, h]) => new Set(sheet(w, h, 0, false).a));
    expect(back.size).toBe(2); // the tone and the free cells
    expect(front.size).toBeGreaterThan(3);
  });
  // After a wanted change: look at the page first, then run this file with -u.
  it("the pictures of a full play", () => {
    const s = createPapers(kind), out = [sum(picture(s))];
    const shot = (f) => { if (f % 5 === 0) out.push(sum(picture(s))); };
    byHand(s);
    play(s, 2.4, shot);
    byHand(s, sheetAt(s, L.w / 2, 100));
    byHand(s);
    play(s, 1.2, shot);
    runScript(s);
    play(s, 3, shot);
    bump(s, L.w / 2, 100);
    play(s, 0.4, shot);
    s.light = true;
    out.push(sum(picture(s)));
    expect(rows(out)).toMatchSnapshot();
  });
});

describe("by hand", () => {
  it("one sheet gets its mark when the stamp comes down, and the first one is a tick", () => {
    const s = createPapers("narrow"), p = s.sheets.at(-10);
    p.no = true;
    expect(byHand(s, p)).toBe(true);
    expect(p.jump).toBe(0);
    play(s, HAND.slam + 0.03);
    expect(s.pose).toBe("slam");
    expect([s.done, p.mark]).toEqual([0, 0]);
    play(s, 0.1);
    expect([s.done, p.mark, marks(s)]).toEqual([1, 1, 1]);
    expect(s.dust.length).toBe(12);
    play(s, 1.2);
    expect([s.cur, s.pose, s.dust.length]).toEqual([null, "wait", 0]);
  });
  it("the gator looks, lifts, stamps and waits, in this order", () => {
    const s = createPapers("wide"), seen = [];
    byHand(s);
    play(s, 2.2, () => { if (seen.at(-1) !== s.pose) seen.push(s.pose); });
    expect(seen).toEqual(["look", "lift", "slam", "wait"]);
  });
  it("a later sheet with an error gets a cross", () => {
    const s = createPapers("narrow"), p = s.sheets[5];
    byHand(s);
    play(s, 2);
    p.no = true;
    byHand(s, p);
    play(s, 2);
    expect(p.mark).toBe(2);
  });
  it("takes the lowest row first, from the gator to the sides", () => {
    const s = createPapers("wide"), last = s.L.rows.length - 1;
    for (let i = 0; i < 4; i++) byHand(s);
    expect(s.queue.map((p) => p.row)).toEqual([last, last, last, last]);
    const far = s.queue.map((p) => Math.abs(p.x - s.L.x - 30));
    expect(far).toEqual([...far].sort((a, b) => a - b));
    expect(new Set(s.queue).size).toBe(4);
  });
  it("keeps four sheets in its queue, and not more", () => {
    const s = createPapers("narrow");
    expect([1, 2, 3, 4, 5].map(() => byHand(s))).toEqual([true, true, true, true, false]);
    play(s, 9);
    expect(s.done).toBe(4);
  });
  it("does nothing when no sheet is left", () => {
    const s = createPapers("narrow");
    runScript(s);
    settle(s);
    s.run = null;
    expect(byHand(s)).toBe(false);
  });
});

describe("a touch on the hill", () => {
  it("finds the near sheet, not a graded one and not one that waits", () => {
    const s = createPapers("narrow"), p = s.sheets[300];
    const spot = [p.x + p.w / 2, p.y - p.h / 2];
    expect(sheetAt(s, ...spot)).toBe(p);
    byHand(s, p);
    expect(sheetAt(s, ...spot)).not.toBe(p);
    play(s, 0.2);
    expect(s.cur).toBe(p);
    expect(sheetAt(s, ...spot)).not.toBe(p);
    play(s, 2);
    expect(p.mark).toBe(1);
    expect(sheetAt(s, ...spot)).not.toBe(p);
  });
  it("finds nothing 14 cells away from the last row", () => {
    const s = createPapers("narrow"), low = Math.max(...s.sheets.map((p) => p.y - p.h / 2));
    expect(sheetAt(s, 100, low + 15)).toBe(null);
  });
  it("lets the sheets around it jump", () => {
    const s = createPapers("wide");
    s.t = 3;
    bump(s, 230, 80);
    const up = s.sheets.filter((p) => p.jump === 3);
    expect(up.length).toBeGreaterThan(10);
    for (const p of s.sheets) expect(p.jump === 3).toBe(Math.hypot(p.x + p.w / 2 - 230, p.y - p.h / 2 - 80) < 17);
  });
});

describe("the script", () => {
  it("grades all sheets in a wave from the gator to the far corners, in about two seconds", () => {
    const s = createPapers("wide");
    byHand(s);
    play(s, 0.5);
    const half = s.cur;
    expect(runScript(s)).toBe(true);
    expect(half.mark).toBe(1); // the sheet on the stump is done first
    expect([s.queue.length, s.cur, s.pose]).toEqual([0, null, "rest"]);
    play(s, 1);
    const some = s.done;
    expect(some).toBeGreaterThan(20);
    expect(some).toBeLessThan(500);
    const far = (p) => Math.hypot(p.x - s.L.x - 33, (p.y - s.L.floor) * 1.5);
    const mean = (list) => list.reduce((a, p) => a + far(p), 0) / list.length;
    expect(mean(s.sheets.filter((p) => p.mark))).toBeLessThan(mean(s.sheets.filter((p) => !p.mark)));
    expect(finished(s)).toBe(false);
    play(s, 1);
    expect(finished(s)).toBe(true);
    expect([s.done, marks(s)]).toEqual([600, 600]);
    const crosses = s.sheets.filter((p) => p.mark === 2).length;
    expect(crosses).toBeGreaterThan(40);
    expect(crosses).toBeLessThan(140);
  });
  it("starts one time, and takes no hand work after that", () => {
    const s = createPapers("narrow");
    expect([runScript(s), runScript(s), byHand(s)]).toEqual([true, false, false]);
  });
});

describe("the result at once", () => {
  it("gives the end state of the hand and of the script", () => {
    const s = createPapers("narrow");
    byHand(s);
    byHand(s);
    settle(s);
    expect([s.done, s.queue.length, s.turn]).toEqual([2, 0, 1]);
    expect(s.sheets.every((p) => p.at === -9 && p.jump === -9)).toBe(true);
    runScript(s);
    settle(s);
    expect(finished(s)).toBe(true);
  });
});

describe("when it must draw at the full rate", () => {
  it("while something moves, not at rest", () => {
    const s = createPapers("narrow");
    expect(Boolean(lively(s))).toBe(false);
    byHand(s);
    expect(Boolean(lively(s))).toBe(true);
    play(s, 0.1);
    expect(Boolean(lively(s))).toBe(true);
    play(s, 3);
    expect(Boolean(lively(s))).toBe(false);
    runScript(s);
    play(s, 1);
    expect(Boolean(lively(s))).toBe(true);
    play(s, 2);
    expect(Boolean(lively(s))).toBe(false);
  });
});

describe("a sheet", () => {
  it("draws each size, mark, wind and light set", () => {
    const out = [];
    for (const [w, h] of [[3, 3], [4, 5], [5, 7], [6, 8], [7, 10], [8, 11], [16, 20]])
      for (const mark of [0, 1, 2]) for (const lean of [false, true]) for (const light of [false, true]) out.push(sum(sheet(w, h, mark, lean, light)));
    expect(rows(out)).toMatchSnapshot();
    expect([...sheet(4, 5, 2, false).a]).toContain(T.mark);
  });
  it("is drawn one time", () => {
    expect(sheet(7, 10, 1, false)).toBe(sheet(7, 10, 1, false));
  });
});

describe("the gator", () => {
  it("moves each joint between two poses, and changes its head in the middle", () => {
    expect(between(POSES.wait, POSES.slam, 0)).toEqual(POSES.wait);
    expect(between(POSES.wait, POSES.slam, 1)).toEqual(POSES.slam);
    const mid = between(POSES.wait, POSES.rest, 0.5);
    expect(mid.hip).toEqual([2, -10]);
    expect(mid.tilt).toBeCloseTo(0.06);
    expect(mid.lazy).toBe(1);
    expect(between(POSES.wait, POSES.rest, 0.49).lazy).toBe(undefined);
  });
  it("draws each pose with its breath, its eyes, its tail and the stamp", () => {
    const out = [];
    for (const pose of Object.values(POSES))
      for (const o of [{ breath: 0, shut: false, wag: 0, held: true }, { breath: 1, shut: true, wag: 1, held: false }]) {
        const g = grid(120, 90);
        paintGator(g, 56, 84, pose, o);
        out.push(sum(g));
      }
    expect(rows(out)).toMatchSnapshot();
    expect(new Set(out).size).toBe(out.length);
  });
  // The shape alone must say what animal it is: a long flat snout, eyes on top, a tail on the floor.
  const shape = (pose, o = {}) => { const g = grid(130, 90); paintGator(g, 66, 84, pose, { breath: 0, shut: false, wag: 0, held: false, ...o }); return g; };
  const row = (g, y, from = 0, to = g.w) => Array.from({ length: to - from }, (_, i) => at(g, from + i, y)).filter(Boolean).length;
  it("has a flat snout that is much longer than it is high, and eyes above it", () => {
    const g = shape(POSES.wait), [hx, hy] = [66 + POSES.wait.head[0], 84 + POSES.wait.head[1]];
    const end = hx + 34; // the column of the nose
    const top = Array.from({ length: g.h }, (_, y) => y).find((y) => at(g, hx + 24, y));
    let high = 0;
    while (at(g, hx + 24, top + high)) high++;
    expect(high).toBeLessThanOrEqual(12);
    expect(at(g, end, hy + 7)).not.toBe(0);
    expect(end + 2 - (hx + 14)).toBeGreaterThan(1.75 * high);
    for (let y = hy; y < hy + 4; y++) { expect(row(g, y, hx, hx + 16), `eye ${y}`).toBeGreaterThan(4); expect(row(g, y, hx + 18, hx + 28), `over the snout ${y}`).toBe(0); }
  });
  it("has a thick tail on the floor behind it, and the tail wags", () => {
    const [g, up] = [shape(POSES.wait), shape(POSES.wait, { wag: 1 })];
    const thick = (x) => Array.from({ length: g.h }, (_, y) => at(g, x, y)).filter(Boolean).length;
    expect(thick(66 - 18)).toBeGreaterThanOrEqual(10);
    expect(thick(66 - 36)).toBeLessThan(thick(66 - 18));
    expect([...g.a]).not.toEqual([...up.a]);
  });
  it("the snout goes down to the sheet to read, and up when it lifts the stamp", () => {
    const nose = (pose) => { const g = shape(pose), x = 66 + pose.head[0] + 34; return Array.from({ length: g.h }, (_, y) => y).find((y) => at(g, x, y)) - (84 + pose.head[1]); };
    expect(nose(POSES.look)).toBeGreaterThan(nose(POSES.wait));
    expect(nose(POSES.lift)).toBeLessThan(nose(POSES.wait));
  });
});

describe("the flag on the hill", () => {
  it("waves all the time, and faster after a gust, then slower again", () => {
    const wave = (hit) => { const s = createPapers("wide"), out = []; if (hit) blow(s); let old = s.wave; play(s, 6, () => { out.push(s.wave - old); old = s.wave; }); return out; };
    const [calm, gust] = [wave(false), wave(true)];
    expect(Math.min(...calm)).toBeGreaterThan(0);
    expect(gust[3]).toBeGreaterThan(calm[3] * 1.5);
    expect(gust.at(-1)).toBeCloseTo(calm.at(-1));
  });
  it("needs the full rate during a gust only", () => {
    const s = createPapers("narrow");
    blow(s);
    expect(Boolean(lively(s))).toBe(true);
    play(s, 6);
    expect(Boolean(lively(s))).toBe(false);
  });
});
