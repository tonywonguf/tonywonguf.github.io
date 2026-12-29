// The pixel letters: the glyph table, the picture of a text, and the two font files made from it.
import { readFileSync } from "node:fs";
import { brotliDecompressSync } from "node:zlib";
import { describe, it, expect } from "vitest";
import { BOLD, CAP, DROP, THIN, step, widthOf, write } from "../../src/lib/letters.js";
import { LETTERS, SIZES, letter } from "../../src/lib/name.js";
import { CELL, EM, FILES, nameFont, outlines, tables, woff2 } from "../../scripts/pixel-font.mjs";
import { SECTIONS } from "../../src/lib/bar.js";
import { MODES, SEASONS, tones } from "../../src/lib/animals/tones.js";

const json = (name) => readFileSync(new URL(`../../src/content/${name}.json`, import.meta.url), "utf8");
const picture = (text, font) => {
  const cells = [];
  write(text, 0, 0, (x, y) => { (cells[y] ??= [])[x] = "#"; }, font);
  return Array.from({ length: CAP + DROP }, (_, y) => Array.from({ length: widthOf(text, font) }, (_, x) => cells[y]?.[x] ?? ".").join(""));
};
const ink = (rows) => rows.join("").replaceAll(".", "").length;

describe("the glyph table", () => {
  it("has a full glyph for each letter and number, in both weights, and only 0 and O are the same", () => {
    for (const font of [THIN, BOLD]) {
      const chars = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"];
      for (const [c, rows] of Object.entries(font)) {
        expect(rows, c).toHaveLength(CAP + DROP);
        expect(new Set(rows.map((r) => r.length)).size, c).toBe(1);
        expect(rows.join(""), c).toMatch(/^[#.]+$/);
      }
      expect(chars.filter((c) => !font[c])).toEqual([]);
      // Only the number 0 and the letter O look the same.
      expect(new Set(chars.map((c) => font[c].join("/"))).size).toBe(chars.length - 1);
      // A capital and a number use the full height, and no letter but the five with a tail goes below the line.
      for (const c of "ABCDEFGHIJKLMNOPRSTUVWXYZ0123456789") {
        expect(font[c][0], c).toContain("#");
        expect(font[c][CAP - 1], c).toContain("#");
        expect(font[c].slice(CAP).join(""), c).not.toContain("#");
      }
      expect([..."abcdefghijklmnopqrstuvwxyz"].filter((c) => font[c].slice(CAP).join("").includes("#")).join("")).toBe("gjpqy");
    }
  });
  it("the bold letters and numbers have more ink", () => {
    for (const c of Object.keys(THIN).filter((c) => /\w/.test(c))) expect(ink(BOLD[c]), c).toBeGreaterThan(ink(THIN[c]));
  });
  it("has each character of the words on things", () => {
    const words = [];
    const walk = (v) => (typeof v === "string" ? words.push(v) : v && typeof v === "object" && Object.values(v).forEach(walk));
    const { frog, one, run, again, things } = JSON.parse(json("papers"));
    walk([{ frog, one, run, again }, Object.values(things).map((t) => t.label), SECTIONS.map((s) => s[1])]);
    const { kumodesu, murmel, saola } = JSON.parse(json("animals"));
    walk([kumodesu.button, murmel.button, murmel.empty, murmel.tasks, murmel.more, murmel.typed, saola.button, "Yes No Accept"]);
    walk(JSON.parse(json("river")));
    const miss = new Set([...words.join("")].filter((c) => c !== " " && !BOLD[c]));
    expect([...miss].join("")).toBe("");
  });
});

describe("a text in a picture", () => {
  it("puts the glyphs side by side, with one blank column", () => {
    expect(picture("Hi", THIN)).toEqual(["#..#.#", "#..#..", "#..#.#", "####.#", "#..#.#", "#..#.#", "#..#.#", "......", "......"]);
    expect(widthOf("Hi", THIN)).toBe(6);
    expect(widthOf("H", BOLD)).toBe(BOLD.H[0].length);
  });
  it("a space is 3 cells, and 4 in bold; a character that is not in the table takes no room", () => {
    expect([step(THIN, " "), step(BOLD, " "), step(BOLD, "\u4e16")]).toEqual([3, 4, 0]);
    expect(widthOf("H H", THIN)).toBe(4 + 1 + 3 + 4);
    expect(picture("a\u4e16b", BOLD)).toEqual(picture("ab", BOLD));
  });
  it("starts at the given cell, and is bold when no font is given", () => {
    const at = [];
    write("I", 7, 9, (x, y) => at.push([x, y]));
    expect(Math.min(...at.map((p) => p[0]))).toBe(7);
    expect([Math.min(...at.map((p) => p[1])), Math.max(...at.map((p) => p[1]))]).toEqual([9, 9 + CAP - 1]);
    expect(at).toHaveLength(ink(BOLD.I));
  });
});

describe("the outlines", () => {
  it("one cell, a hole, and two cells that touch at a corner", () => {
    expect(outlines(["#"])).toEqual([[[0, 0], [1, 0], [1, 1], [0, 1]]]);
    const ring = outlines(["###", "#.#", "###"]);
    expect(ring.map((l) => l.length)).toEqual([4, 4]);
    const area = (l) => l.reduce((a, [x, y], i) => { const [u, v] = l[(i + 1) % l.length]; return a + x * v - u * y; }, 0) / 2;
    expect(ring.map(area)).toEqual([9, -1]); // the hole turns the other way
    expect(outlines(["#.", ".#"]).map((l) => l.length)).toEqual([4, 4]);
    expect(outlines([".#", "#."]).map((l) => l.length)).toEqual([4, 4]);
  });
  it("keep the number of cells of each glyph", () => {
    for (const font of [THIN, BOLD]) for (const [c, rows] of Object.entries(font)) {
      const area = outlines(rows).reduce((n, l) => n + l.reduce((a, [x, y], i) => { const [u, v] = l[(i + 1) % l.length]; return a + x * v - u * y; }, 0) / 2, 0);
      expect(area, c).toBe(ink(rows));
    }
  });
});

/** Reads a woff2 file of this site back: the tables by tag. */
const TAGS = ["cmap", "head", "hhea", "hmtx", "maxp", "name", "OS/2", "post", "cvt ", "fpgm", "glyf", "loca"];
function readFont(b) {
  expect(b.toString("latin1", 0, 4)).toBe("wOF2");
  expect(b.readUInt32BE(8)).toBe(b.length);
  const n = b.readUInt16BE(12), dir = [];
  let at = 48;
  for (let i = 0; i < n; i++) {
    const f = b[at++];
    let len = 0, v;
    do { v = b[at++]; len = (len << 7) | (v & 127); } while (v & 128);
    dir.push([TAGS[f & 63], f >> 6, len]);
  }
  const raw = brotliDecompressSync(b.subarray(at, at + b.readUInt32BE(20)));
  let p = 0;
  const out = Object.fromEntries(dir.map(([tag, , len]) => [tag, raw.subarray(p, (p += len))]));
  expect(p).toBe(raw.length);
  // Transform 3 says: the outlines are as in a plain font file.
  for (const [tag, how] of dir) expect(how, tag).toBe(tag === "glyf" || tag === "loca" ? 3 : 0);
  return out;
}

describe("the font files", () => {
  it.each(FILES)("%s agrees with the table (after a change: node scripts/pixel-font.mjs)", (name, font, about) => {
    const file = readFileSync(new URL(`../../public/fonts/${name}`, import.meta.url));
    const got = readFont(file), want = tables(font, about);
    expect(Object.keys(got)).toEqual(Object.keys(want));
    for (const tag of Object.keys(want)) expect(got[tag].equals(want[tag]), tag).toBe(true);
    expect(file.length).toBeLessThan(2500);
    expect(readFont(woff2(want)).glyf.equals(want.glyf)).toBe(true);
  });
  it.each(FILES)("%s: each character goes to its glyph, its width and its outline", (_, font, about) => {
    const t = tables(font, about), glyphs = t.maxp.readUInt16BE(4), chars = [" ", ...Object.keys(font)];
    expect(glyphs).toBe(chars.length + 1);
    expect(t.loca.length).toBe((glyphs + 1) * 4);
    expect(t.loca.readUInt32BE(glyphs * 4)).toBe(t.glyf.length);
    expect(t.head.readUInt16BE(18)).toBe(EM);
    expect([t.hhea.readInt16BE(4), t.hhea.readInt16BE(6), t.hhea.readUInt16BE(34)]).toEqual([9 * CELL, -2 * CELL, glyphs]);
    const map = t.cmap.subarray(12), n = map.readUInt16BE(6) / 2;
    const find = (code) => {
      for (let i = 0; i < n; i++)
        if (code <= map.readUInt16BE(14 + i * 2)) {
          const from = map.readUInt16BE(16 + (n + i) * 2);
          return code < from ? 0 : (code + map.readUInt16BE(16 + (2 * n + i) * 2)) & 0xffff;
        }
    };
    const seen = new Set();
    for (const c of chars) {
      const id = find(c.codePointAt(0));
      expect(id, c).toBeGreaterThan(0);
      seen.add(id);
      expect(t.hmtx.readUInt16BE(id * 4), c).toBe(step(font, c) * CELL);
      const at = t.loca.readUInt32BE(id * 4), end = t.loca.readUInt32BE(id * 4 + 4);
      if (c === " ") { expect(end).toBe(at); continue; }
      const lines = outlines(font[c]), pts = lines.flat().length;
      expect(t.glyf.readInt16BE(at), c).toBe(lines.length);
      expect(t.glyf.readUInt16BE(at + 10 + (lines.length - 1) * 2) + 1, c).toBe(pts);
      const top = font[c].findIndex((r) => r.includes("#"));
      expect(t.glyf.readInt16BE(at + 8), c).toBe((CAP - top) * CELL);
    }
    expect(seen.size).toBe(chars.length);
    expect(find("\u4e16".codePointAt(0))).toBe(0);
    expect(find(0x7f)).toBe(0);
  });
});

describe("the font of the name", () => {
  it.each(Object.entries(SIZES))("%s: it is small, and each letter has its width and its outline", (_, size) => {
    const file = nameFont(size), t = readFont(file);
    expect(file.length).toBeLessThan(700);
    expect(t.maxp.readUInt16BE(4)).toBe(LETTERS.length + 2); // with the empty glyph and the space
    const unit = t.head.readUInt16BE(18) / size.em;
    expect(unit % 1).toBe(0); // one cell of the page is a whole number of units
    const chars = [" ", ...LETTERS].sort();
    chars.forEach((c, i) => {
      const id = i + 1, at = t.loca.readUInt32BE(id * 4), end = t.loca.readUInt32BE(id * 4 + 4);
      expect(t.hmtx.readUInt16BE(id * 4), c).toBe((c === " " ? size.space : letter(c, size).step) * unit);
      if (c === " ") return expect(end).toBe(at);
      const { rows } = letter(c, size), used = rows.map((r) => r.includes("#"));
      expect(t.glyf.readInt16BE(at + 8), c).toBe((size.cap - used.indexOf(true)) * unit);
      expect(t.glyf.readInt16BE(at + 4), c).toBe((size.cap - 1 - used.lastIndexOf(true)) * unit);
      expect(t.glyf.readInt16BE(at + 6) - t.glyf.readInt16BE(at + 2), c).toBe(rows[0].length * unit);
    });
  });
});

describe("the words on things can be read", () => {
  const palettes = JSON.parse(json("palettes"));
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  it.each(SEASONS.flatMap((s) => MODES.map((m) => [s, m])))("%s %s: 4.5 to 1 or more on a sign, the lit sign, a key, a quiet key and a card", (season, mode) => {
    const set = palettes[season][mode], t = tones(set, season, mode), text = rgb(set.content);
    for (const [on, a, b] of [["sign, quiet key", text, t.g3], ["lit sign, key", rgb(set["on-accent"] ?? set.onAccent), rgb(set.accent)], ["card", text, rgb(set.raised)]])
      expect(contrast(a, b), on).toBeGreaterThanOrEqual(4.5);
  });
});
