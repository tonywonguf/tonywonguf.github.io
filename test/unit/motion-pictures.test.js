// The pictures of the place behind the page, and the last place at the lake, as checksums. After
// a wanted change: look at the page first, then `npx vitest run test/unit/motion-pictures.test.js -u`.
import { crc32 } from "node:zlib";
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { grid } from "../../src/lib/animals/pixel.js";
import { tones } from "../../src/lib/animals/tones.js";
import { DESK } from "../../src/lib/animals/desk.js";
import { PAPERS } from "../../src/lib/animals/papers.js";
import { RIVER } from "../../src/lib/river/layout.js";
import { FALL, IDS, INTO, PIECES, SHARDS, WIDTH, inPiece, piece } from "../../src/lib/motion/deep.js";
import { END, createEnd, gaze, paintEnd, ring, scare, send, stepEnd } from "../../src/lib/motion/end.js";

const KINDS = ["wide", "narrow"];
const sum = (g) => crc32(g.a).toString(16).padStart(8, "0");
const lowest = (g, x) => { let y = g.h - 1; while (y >= 0 && !g.a[y * g.w + x]) y--; return y; };

describe.each(KINDS)("the place (%s)", (kind) => {
  it.each(IDS)("%s", (id) => {
    const g = piece(id, kind);
    if (PIECES[id]) expect([g.w, g.h]).toEqual([WIDTH[kind], PIECES[id][kind].h]);
    expect(g.a.some((v) => v)).toBe(true);
    expect(sum(g)).toMatchSnapshot();
  });
  it("the middle of a piece is the middle of its scene", () => {
    expect(inPiece(kind, DESK[kind].w / 2)).toBe(WIDTH[kind] / 2);
  });
  it("the pieces follow the layouts of the scenes", () => {
    const P = (id) => PIECES[id][kind];
    expect(P("ledge").y + 6).toBe(DESK[kind].floor);
    expect(P("shore").y + P("shore").h).toBe(RIVER[kind].h + (kind === "wide" ? 36 : 40));
    if (kind === "wide") expect(P("deep").y + P("deep").h).toBe(PAPERS.wide.h + INTO.wide);
  });
  it("the earth ends above the words of the last place", () => {
    const g = piece("deep", kind), over = g.h - INTO[kind], first = kind === "wide" ? 44 : 20;
    for (let x = 0; x < g.w; x++) expect(lowest(g, x) - over).toBeLessThan(first - 2);
  });
});

it("falling water has no seam: it repeats after one period", () => {
  const g = piece("fall", "wide"), row = (y) => [...g.a.slice(y * g.w, (y + 1) * g.w)].join();
  expect([g.w, g.h]).toEqual([FALL.w, FALL.period * FALL.times]);
  for (let y = 0; y < g.h - FALL.period; y++) expect(row(y)).toBe(row(y + FALL.period));
  expect(new Set(Array.from({ length: FALL.period }, (_, y) => row(y))).size).toBeGreaterThan(FALL.period / 2);
});
it("there is one picture for each tile that falls", () => {
  expect(IDS.filter((id) => id.startsWith("tile"))).toHaveLength(SHARDS);
  expect(new Set(IDS.filter((id) => id.startsWith("tile")).map((id) => sum(piece(id, "wide")))).size).toBe(SHARDS);
});

describe.each(KINDS)("the last place (%s)", (kind) => {
  const L = END[kind];
  const film = (s, frames, act = () => {}) => {
    const g = grid(L.w, L.h), out = [];
    for (let f = 0; f < frames; f++) {
      act(f);
      stepEnd(s, 1 / 12, f / 24);
      if (f % 4 === 3) { paintEnd(s, g); out.push(sum(g)); }
    }
    return out;
  };
  it("still: all are there", () => {
    const s = createEnd(kind, { all: true }), g = grid(L.w, L.h);
    paintEnd(s, g);
    expect(Object.values(s.up).every((v) => v === 1)).toBe(true);
    expect(sum(g)).toMatchSnapshot();
  });
  it("the animals come one after the other, and stay", () => {
    const s = createEnd(kind);
    expect(Object.values(s.up)).toEqual(Array(9).fill(0));
    stepEnd(s, 0.1, 0.3);
    expect([s.up.saola, s.up.one, s.up.box]).toEqual([0.1 / 0.42, 0.1 / 0.42, 0]);
    stepEnd(s, 0.4, 0);
    expect([s.up.saola, s.up.box, s.go]).toEqual([1, 0, 0.3]);
    stepEnd(s, 0.5, 1);
    expect(Object.values(s.up)).toEqual(Array(9).fill(1));
  });
  it("a play: they come, the mail goes, rings, waves, and the cursor", () => {
    const s = createEnd(kind);
    expect(film(s, 72, (f) => {
      if (f === 30) s.want = 1;
      if (f === 34) send(s);
      if (f === 40) ring(s, L.w / 2, L.lake + 20, 2);
      if (f === 44) { s.wave.one = s.wave.two = s.wave.beaver = s.t; s.look = 1; }
      if (f === 48) scare(s, s.flies[0].x, s.flies[0].y);
      if (f === 52) { s.want = 0; s.look = -1; ring(s, L.w / 2 + 30, 0); }
      if (f === 56) gaze(s, L.w, 0);
      if (f === 64) gaze(s, 0, L.h);
    })).toMatchSnapshot();
  });
  it("only the columns in view get water", () => {
    const s = createEnd(kind, { all: true }), g = grid(L.w, L.h), y = L.h - 4;
    s.view = [100, 200];
    paintEnd(s, g);
    expect([99, 100, 199, 200].map((x) => g.a[y * g.w + x] > 0)).toEqual([false, true, true, false]);
  });
  it("the snake looks at the cursor, and its eyes follow", () => {
    const s = createEnd(kind, { all: true }), g = grid(L.w, L.h);
    const x = L.box + L.off + 7, y = L.ground - 17;
    gaze(s, x + 300, y);
    expect(s.eye).toEqual([1, 0]);
    paintEnd(s, g);
    const right = sum(g);
    gaze(s, x - 30, y - 40);
    expect(s.eye.map((v) => +v.toFixed(2))).toEqual([-0.6, -0.8]);
    paintEnd(s, g);
    expect(sum(g)).not.toBe(right);
    gaze(s, x + 7, y); // near its nose it does not jump
    expect(s.eye).toEqual([0.5, 0]);
  });
  it("the fireflies stay away from the words, and flee from the cursor", () => {
    const s = createEnd(kind);
    for (const f of s.flies) { expect(f.x).toBeGreaterThanOrEqual(L.off + L.words); expect(f.y).toBeLessThan(L.ground); }
    const f = s.flies[0], X = f.x + Math.cos(f.a) * 9, Y = f.y + Math.sin(f.a * 1.7) * 5;
    scare(s, X - 5, Y);
    expect(f.dx).toBeGreaterThan(5);
    expect(Math.abs(f.dy)).toBeLessThan(0.01);
    const far = f.dx;
    stepEnd(s, 0.2);
    expect(f.dx).toBeLessThan(far);
    scare(s, X + 500, Y);
    expect(f.dx).toBeLessThan(far);
  });
  it("one letter at a time, and nine rings at most", () => {
    const s = createEnd(kind);
    send(s);
    stepEnd(s, 3.3);
    send(s);
    expect(s.sent).toBe(0);
    stepEnd(s, 0.2);
    send(s);
    expect(s.sent).toBeCloseTo(3.5);
    for (let i = 0; i < 12; i++) ring(s, i, 0);
    expect(s.rings.map((r) => r.x)).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect([s.rings[0].y, s.rings[0].n, s.drops.length]).toEqual([L.lake + 2, 1, 0]);
    ring(s, 50, L.lake + 9, 2);
    expect([s.rings.at(-1).y, s.drops.length]).toEqual([L.lake + 9, 9]);
    stepEnd(s, 1.6);
    expect([s.rings.length, s.drops.length]).toEqual([0, 0]);
  });
});

/** The quiet words are 40 percent of the way from --muted to --content (motion.css). */
describe("the words on the dark layers", () => {
  const palettes = JSON.parse(readFileSync("src/content/palettes.json", "utf8"));
  const css = readFileSync("src/styles/motion.css", "utf8");
  const part = Number(css.match(/--soft: color-mix\(in oklab, var\(--content\) (\d+)%, var\(--muted\)\)/)[1]) / 100;
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const line = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const lum = (c) => c.reduce((n, v, i) => n + line(v) * [0.2126, 0.7152, 0.0722][i], 0);
  const lab = (c) => { const [r, g, b] = c.map(line); return [[0.4122, 0.5363, 0.0815], [0.2119, 0.6807, 0.1074], [0.0883, 0.2817, 0.63]].map(([x, y, z]) => Math.cbrt(x * r + y * g + z * b)); };
  const lumOf = (l) => { const [x, y, z] = l.map((v) => v ** 3); return 0.2126 * (4.0767 * x - 3.3077 * y + 0.231 * z) + 0.7152 * (-1.2685 * x + 2.6098 * y - 0.3413 * z) + 0.0722 * (-0.0042 * x - 0.7034 * y + 1.7076 * z); };
  const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  it.each(["winter", "spring", "summer", "autumn"].flatMap((s) => ["dark", "light"].map((m) => [s, m])))("%s %s: 4.5 to 1 or more on earth, trunks and water", (season, mode) => {
    const set = palettes[season][mode], t = tones(set, season, mode), a = lab(rgb(set.content)), b = lab(rgb(set.muted));
    const soft = lumOf(a.map((v, i) => v * part + b[i] * (1 - part)));
    for (const ground of ["g1", "g2"]) expect(ratio(soft, lum(t[ground]))).toBeGreaterThanOrEqual(4.5);
  });
});
