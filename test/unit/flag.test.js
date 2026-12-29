// The flag: a cloth that waves, and words that are a part of it.
import { readFileSync } from "node:fs";
import { crc32 } from "node:zlib";
import { describe, it, expect } from "vitest";
import { T, TONES, at, grid } from "../../src/lib/animals/pixel.js";
import { WORDS, cloth, glow, lift, paintFlag } from "../../src/lib/animals/flag.js";
import { PAPERS } from "../../src/lib/animals/papers.js";
import { MODES, SEASONS, tones } from "../../src/lib/animals/tones.js";
import { BOLD, CAP, widthOf, write } from "../../src/lib/letters.js";

const palettes = JSON.parse(readFileSync("src/content/palettes.json", "utf8"));
const PHASES = Array.from({ length: 24 }, (_, i) => (i / 24) * 2 * Math.PI);
const FLAGS = [PAPERS.wide.flag, PAPERS.narrow.flag];
const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** The cells of the words, in the cloth at rest: [text, x, y, character]. */
function letters([, , w, h]) {
  const out = [];
  WORDS.forEach((text, n) => {
    let x = Math.round((w - 7 - widthOf(text)) / 2) + 1;
    const y = ((h - 17) >> 1) + n * 10;
    for (const c of text) { const cells = []; write(c, x, y, (i, j) => cells.push([i, j])); if (cells.length) out.push([c, cells]); x += widthOf(c) + 1 + (c === " " ? -widthOf(" ") - 1 + 4 : 0); }
  });
  return out;
}

describe("the wave", () => {
  it("is small at the pole, and never more than one step for each column", () => {
    for (const p of PHASES) {
      expect(lift(0, p)).toBeCloseTo(0);
      for (let i = 1; i < 70; i++) {
        expect(Math.abs(lift(i, p) - lift(i - 1, p))).toBeLessThanOrEqual(1);
        expect(Math.abs(lift(i, p))).toBeLessThanOrEqual(1);
        expect(Math.abs(glow(i, p))).toBeLessThanOrEqual(1);
      }
      expect(glow(0, p)).toBeCloseTo(0);
    }
  });
  it("goes away from the pole", () => {
    const top = (p) => Array.from({ length: 50 }, (_, i) => i + 16).filter((i) => i < 16 + 62).reduce((a, i) => (Math.sin(i / 10 - p) > Math.sin(a / 10 - p) ? i : a), 16);
    expect(top(0.4)).toBeGreaterThan(top(0));
    const crest = (p) => { let best = 20; for (let i = 20; i < 70; i++) if (glow(i, p) > glow(best, p)) best = i; return best; };
    expect(crest(3.4)).toBeGreaterThan(crest(3));
  });
  it("no letter breaks into parts that are more than one cell apart", () => {
    for (const f of FLAGS) for (const p of PHASES) for (const [c, cells] of letters(f)) {
      const up = cells.map(([i]) => lift(i, p));
      expect(Math.max(...up) - Math.min(...up), `${c} at ${p}`).toBeLessThanOrEqual(1);
    }
  });
});

describe("the words in the cloth", () => {
  it("fit in the cloth, with air at each side", () => {
    for (const f of FLAGS) for (const [c, cells] of letters(f)) for (const [i, j] of cells) {
      expect(i, c).toBeGreaterThanOrEqual(2);
      expect(i, c).toBeLessThan(f[2] - 5);
      expect(j, c).toBeGreaterThan(1);
      expect(j, c).toBeLessThan(f[3] - 1);
    }
    expect(BOLD.U.slice(0, CAP).every((r) => r.includes("#"))).toBe(true);
  });
  it.each(MODES)("%s: each letter is complete in each phase, and can be read on each part of the cloth", (mode) => {
    const light = mode === "light", sets = SEASONS.map((s) => tones(palettes[s][mode], s, mode));
    for (const f of FLAGS) for (const p of PHASES) {
      const { g, pad } = cloth(f, p, light), own = new Set(), word = new Set(), near = {};
      for (const [, cells] of letters(f)) for (const [i, j] of cells) {
        own.add(`${pad + i},${pad + j + lift(i, p)}`);
        word.add(at(g, pad + i, pad + j + lift(i, p)));
      }
      // The words have one of two tones, and both are far from the cloth around them.
      expect([...word].every((t) => (light ? [T.light] : [T.ink, T.deep]).includes(t)), [...word].join()).toBe(true);
      for (const [, cells] of letters(f)) for (const [i, j] of cells) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = pad + i + dx, y = pad + j + lift(i, p) + dy, t = at(g, x, y);
        if (!own.has(`${x},${y}`)) near[`${at(g, pad + i, pad + j + lift(i, p))} ${t}`] = (near[`${at(g, pad + i, pad + j + lift(i, p))} ${t}`] ?? 0) + 1;
      }
      for (const set of sets) {
        const rgb = (t) => set[TONES[t - 1]];
        const all = Object.entries(near), n = all.reduce((a, [, k]) => a + k, 0);
        const mean = all.reduce((a, [k, m]) => { const [w, c] = k.split(" ").map(Number); return a + m * contrast(rgb(w), rgb(c)); }, 0) / n;
        expect(mean, `${mode} ${p}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe("the flag in the picture", () => {
  it("is drawn at its place with the light of the season at its right side", () => {
    for (const f of FLAGS) for (const light of [false, true]) {
      const g = grid(240, 60);
      paintFlag(g, f, 1, light);
      const cells = [...g.a].map((t, i) => [t, i % g.w, Math.floor(i / g.w)]).filter(([t]) => t);
      expect(Math.min(...cells.map((c) => c[1]))).toBe(Math.max(0, f[0] - 2));
      expect(Math.max(...cells.map((c) => c[1]))).toBeLessThanOrEqual(f[0] + f[2] + 1);
      const ray = cells.filter(([t]) => t === T.ray);
      expect(ray.length).toBeGreaterThan(8);
      // Most of it is at the free end and at the lower edge, and none is at the pole or the upper edge.
      expect(Math.min(...ray.map(([, x]) => x))).toBeGreaterThan(f[0] + 1);
      expect(Math.min(...ray.map(([, , y]) => y))).toBeGreaterThan(f[1] + 1);
      expect(ray.reduce((a, [, x]) => a + x, 0) / ray.length).toBeGreaterThan(f[0] + f[2] / 2);
    }
  });
  it("each phase is a different picture, and the wave comes back after a full turn", () => {
    const all = PHASES.map((p) => [...cloth(FLAGS[1], p, false).g.a].join(""));
    expect(new Set(all).size).toBe(all.length);
    expect([...cloth(FLAGS[1], 1 + 2 * Math.PI, false).g.a].join("")).toBe([...cloth(FLAGS[1], 1, false).g.a].join(""));
  });
  it("the side of a fold that looks up has light, the other side has shade, and the free end has a notch", () => {
    const lit = [];
    for (const f of FLAGS) for (const p of PHASES.slice(0, 6)) {
      const { g, pad } = cloth(f, p, false), part = (from, to, tone) => {
        let n = 0, all = 0;
        for (let i = 16; i < f[2] - 8; i++) if (glow(i, p) >= from && glow(i, p) <= to)
          for (const j of [2, 3, f[3] - 4, f[3] - 3]) { all++; n += at(g, pad + i, pad + j + lift(i, p)) === tone; }
        return all ? n / all : NaN; // no such column in this phase
      };
      lit.push(part(0.85, 1, T.light));
      expect(part(-1, -0.85, T.shade) <= 0.35).toBe(false);
      expect(part(-1, 0.4, T.light)).toBe(0);
      expect(part(0, 1, T.shade)).toBe(0);
      const end = (j) => { let i = f[2] + 3; while (!at(g, pad + i, pad + j)) i--; return i; };
      expect(Math.abs(end(3) - end(f[3] >> 1) - 7)).toBeLessThanOrEqual(1);
    }
    expect(lit.filter((v) => v > 0.1).length).toBeGreaterThanOrEqual(4);
  });
  // After a wanted change: look at the page first, then run this file with -u.
  it("the pictures of one full wave", () => {
    const sum = (g) => crc32(g.a).toString(16).padStart(8, "0");
    const out = FLAGS.flatMap((f) => [false, true].map((light) => PHASES.map((p) => { const g = grid(240, 40); paintFlag(g, f, p, light); return sum(g); }).join(" ")));
    expect(out).toMatchSnapshot();
    const a = grid(240, 40), b = grid(240, 40);
    paintFlag(a, FLAGS[0], 1);
    paintFlag(b, FLAGS[0], 1, false);
    expect(sum(a)).toBe(sum(b));
  });
});
