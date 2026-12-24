// The colors of the animal scenes (src/lib/animals/tones.js) and the still files (png.js).
import { crc32 } from "node:zlib";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, it, expect } from "vitest";
import { TONES, grid } from "../../src/lib/animals/pixel.js";
import { png } from "../../src/lib/animals/png.js";
import { MODES, SEASONS, toneCss, tones } from "../../src/lib/animals/tones.js";

const palettes = JSON.parse(readFileSync("src/content/palettes.json", "utf8"));
const sets = SEASONS.flatMap((s) => MODES.map((m) => [s, m, palettes[s][m]]));
const sum = (c) => c[0] + c[1] + c[2];
const DARK = { surface: "#000000", content: "#ffffff", accent: "#6496c8", signal: "#ff8000" };
const LIGHT = { surface: "#ffffff", content: "#000000", accent: "#6496c8", signal: "#ff8000" };

describe("tones", () => {
  it.each(sets)("%s %s: each tone is one color of three whole numbers from 0 to 255", (s, m, set) => {
    const t = tones(set, s, m);
    expect(Object.keys(t).sort()).toEqual([...TONES].sort());
    for (const [n, c] of Object.entries(t)) {
      expect(c, n).toHaveLength(3);
      for (const v of c) expect(Number.isInteger(v) && v >= 0 && v <= 255, `${n} ${c}`).toBe(true);
    }
  });
  it.each(sets)("%s %s: the land goes in even steps from the surface to the text color", (s, m, set) => {
    const t = tones(set, s, m);
    const v = [t.g1, t.g2, t.g3, t.g4, t.g5].map(sum);
    const up = m === "dark" ? v : v.slice().reverse();
    expect(up).toEqual(up.slice().sort((a, b) => a - b));
    expect(new Set(v).size).toBe(5);
  });
  it.each(sets)("%s %s: the outline stands apart from the body of the animal", (s, m, set) => {
    const t = tones(set, s, m);
    expect(Math.abs(sum(t.ink) - sum(t.body))).toBeGreaterThan(120);
  });
  it.each(sets)("%s %s: the coat goes from dark to light", (s, m, set) => {
    const t = tones(set, s, m);
    const v = [t.deep, t.shade, t.body, t.light].map(sum);
    expect(v).toEqual(v.slice().sort((a, b) => a - b));
  });
  it("the body has the accent at night and the shade has it by day; the mark is the signal", () => {
    const d = tones(DARK, "summer", "dark"), l = tones(LIGHT, "summer", "light");
    expect(d.body).toEqual([100, 150, 200]);
    expect(l.shade).toEqual([100, 150, 200]);
    for (const t of [d, l]) expect(t.mark).toEqual([255, 128, 0]);
  });
  it("the light parts take the text color at night and a bright surface by day", () => {
    expect(tones(DARK, "summer", "dark").light).toEqual([255, 255, 255]);
    expect(tones(LIGHT, "summer", "light").ink).toEqual([0, 0, 0]);
    expect(tones({ ...LIGHT, surface: "#e0d8c8" }, "summer", "light").light.map((v, i) => v > [0xe0, 0xd8, 0xc8][i])).toEqual([true, true, true]);
  });
  it("mixes a color by its part: half black and half accent is the half color", () => {
    // On a black surface the deep tone is a part of the accent, the same part for each channel.
    const { deep, shade } = tones(DARK, "summer", "dark");
    const part = (c) => c.map((v, i) => v / [100, 150, 200][i]);
    for (const c of [deep, shade]) for (const p of part(c)) expect(p).toBeCloseTo(part(c)[0], 1);
    expect(part(deep)[0]).toBeLessThan(part(shade)[0]);
  });
  it("snow lies on the edges in winter only", () => {
    for (const [s, m, set] of sets) {
      const t = tones(set, s, m);
      expect(t.snow, `${s} ${m}`).toEqual(s === "winter" ? t.light : t.g5);
    }
  });
  it("each season has its own flowers", () => {
    const own = { winter: "g4", spring: "body", summer: "g5", autumn: "mark" };
    for (const [s, m, set] of sets) {
      const t = tones(set, s, m);
      expect(t.bloom, `${s} ${m}`).toEqual(t[own[s]]);
    }
  });
  it("a bundle of silk stands apart from its ring", () => {
    for (const [s, m, set] of sets) {
      const t = tones(set, s, m);
      expect(Math.abs(sum(t.silk) - sum(t.ring)), `${s} ${m}`).toBeGreaterThan(90);
    }
  });
});

describe("toneCss", () => {
  const css = toneCss(palettes);
  it("has one rule for each season and mode, with each tone in it", () => {
    const rules = [...css.matchAll(/\[data-season="(\w+)"\]\[data-mode="(\w+)"\]\{([^}]*)\}/g)];
    expect(rules.map((r) => `${r[1]} ${r[2]}`)).toEqual(sets.map(([s, m]) => `${s} ${m}`));
    expect(rules.map((r) => r[0]).join("")).toBe(css);
    for (const [, s, m, body] of rules) {
      const t = tones(palettes[s][m], s, m);
      const read = Object.fromEntries(body.split(";").map((d) => d.match(/^--pw-(\w+):#([0-9a-f]{6})$/).slice(1)));
      expect(Object.keys(read)).toEqual(TONES);
      for (const n of TONES) expect([0, 2, 4].map((i) => parseInt(read[n].slice(i, i + 2), 16)), n).toEqual(t[n]);
    }
  });
});

describe("png", () => {
  const g = grid(5, 3);
  g.a.set([0, 1, 2, 0, 3, 3, 2, 1, 0, 0, 1, 1, 1, 1, 2]);
  const colors = [[255, 0, 0], [0, 128, 0], [1, 2, 3]];
  const file = png(g, colors);

  it("is a file that a decoder reads, with the color of each cell and clear for tone 0", async () => {
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height, info.channels]).toEqual([5, 3, 4]);
    g.a.forEach((t, i) => {
      const px = [...data.subarray(i * 4, i * 4 + 4)];
      if (t) expect(px, `cell ${i}`).toEqual([...colors[t - 1], 255]);
      else expect(px[3], `cell ${i}`).toBe(0);
    });
  });
  it("has the chunks in order, each with its length and its check sum", () => {
    expect([...file.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const names = [];
    let at = 8;
    while (at < file.length) {
      const n = file.readUInt32BE(at);
      names.push(file.toString("latin1", at + 4, at + 8));
      expect(file.readUInt32BE(at + 8 + n), names.at(-1)).toBe(crc32(file.subarray(at + 4, at + 8 + n)));
      at += n + 12;
    }
    expect(at).toBe(file.length);
    expect(names).toEqual(["IHDR", "PLTE", "tRNS", "IDAT", "IEND"]);
  });
  it("keeps a flat picture small", () => {
    expect(png(grid(460, 212), colors).length).toBeLessThan(400);
  });
});
