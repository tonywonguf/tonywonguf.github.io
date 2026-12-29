// Makes the two font files of the pixel letters from the glyph table in src/lib/letters.js. No font
// tool is necessary: this file writes the TrueType tables, and Node has the Brotli of a woff2 file.
// Usage, after a change of a letter: node scripts/pixel-font.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants } from "node:zlib";
import { BOLD, CAP, DROP, THIN, step } from "../src/lib/letters.js";
import { LETTERS, letter } from "../src/lib/name.js";

// The em is 10 cells: font-size 10 cells gives whole cells. With 16 units for a cell, each step of an
// outline fits in one byte.
export const CELL = 16, EM = 10 * CELL;
// Two cells over a capital and two below the line, so a word stands in the middle of its line.
const ASCENT = (CAP + 2) * CELL, DESCENT = DROP * CELL;

/** The outlines of a glyph: closed lines around its cells, with the filled side at the right. */
export function outlines(rows) {
  const on = (x, y) => rows[y]?.[x] === "#";
  const from = new Map();
  const edge = (a, b) => from.set(`${a}`, [...(from.get(`${a}`) ?? []), b]);
  rows.forEach((row, y) => [...row].forEach((_, x) => {
    if (!on(x, y)) return;
    if (!on(x, y - 1)) edge([x, y], [x + 1, y]);
    if (!on(x + 1, y)) edge([x + 1, y], [x + 1, y + 1]);
    if (!on(x, y + 1)) edge([x + 1, y + 1], [x, y + 1]);
    if (!on(x - 1, y)) edge([x, y + 1], [x, y]);
  }));
  const out = [];
  while (from.size) {
    const first = [...from.keys()][0].split(",").map(Number), line = [];
    let at = first, way = null;
    do {
      const next = from.get(`${at}`);
      // Two cells that touch at a corner: turn right, so that each keeps its own line.
      const right = way && [-way[1], way[0]];
      const k = Math.max(0, next.findIndex((n) => right && n[0] - at[0] === right[0] && n[1] - at[1] === right[1]));
      const [to] = next.splice(k, 1);
      if (!next.length) from.delete(`${at}`);
      const now = [to[0] - at[0], to[1] - at[1]];
      if (!way || way[0] !== now[0] || way[1] !== now[1]) line.push(at);
      [at, way] = [to, now];
    } while (at[0] !== first[0] || at[1] !== first[1]);
    out.push(line);
  }
  return out;
}

const u8 = (...v) => Buffer.from(v);
const u16 = (...v) => { const b = Buffer.alloc(v.length * 2); v.forEach((n, i) => b.writeUInt16BE(n & 0xffff, i * 2)); return b; };
const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((n, i) => b.writeUInt32BE(n >>> 0, i * 4)); return b; };
const join = (...b) => Buffer.concat(b);
const even = (b) => (b.length % 4 ? join(b, Buffer.alloc(4 - (b.length % 4))) : b);

/** The points of an outline: a flag for each point, then the steps in x and in y. A step of 0 takes no byte. */
const packed = (xs, ys) => {
  const bytes = (steps) => u8(...steps.filter(Boolean).map(Math.abs));
  const flag = (v, short, sign) => (v ? short | (v > 0 ? sign : 0) : sign);
  return [u8(...xs.map((x, i) => 1 | flag(x, 2, 16) | flag(ys[i], 4, 32))), bytes(xs), bytes(ys)];
};

/** cell: the units of a cell. cap: the rows above the base line. */
function glyph(rows, { cell = CELL, cap = CAP } = {}) {
  const lines = outlines(rows).map((l) => l.map(([x, y]) => [x * cell, (cap - y) * cell]));
  if (!lines.length) return { data: Buffer.alloc(0), box: null, points: 0, lines: 0 };
  const all = lines.flat(), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  let end = -1;
  const ends = lines.map((l) => (end += l.length));
  const steps = (k) => all.map((p, i) => p[k] - (i ? all[i - 1][k] : 0));
  const data = even(join(u16(lines.length, ...box), u16(...ends, 0), ...packed(steps(0), steps(1))));
  return { data, box, points: all.length, lines: lines.length };
}

/** The tables of the font, by name. */
export function tables(font, about) {
  const { family, weight } = about;
  const chars = [" ", ...Object.keys(font).filter((c) => c !== " ")].sort((a, b) => a.codePointAt(0) - b.codePointAt(0));
  const none = ["#####", "#...#", "#...#", "#...#", "#...#", "#...#", "#####", ".....", "....."];
  const glyphs = [none, ...chars.map((c) => font[c] ?? [])].map((rows) => glyph(rows));
  const wide = [none[0].length + 1, ...chars.map((c) => step(font, c))].map((n) => n * CELL);
  return pack({ chars, glyphs, wide, em: EM, ascent: ASCENT, descent: DESCENT, cell: CELL, cap: CAP, family, weight });
}

/** The tables from the finished glyphs. The first glyph is the one for a character that is not there. */
export function pack({ chars, glyphs, wide, em, ascent, descent, cell, cap, family, weight }) {
  const boxes = glyphs.map((g) => g.box).filter(Boolean);
  const box = [0, 1, 2, 3].map((k) => (k < 2 ? Math.min : Math.max)(...boxes.map((b) => b[k])));
  let at = 0;
  const places = [0, ...glyphs.map((g) => (at += g.data.length))];
  const codes = chars.map((c) => c.codePointAt(0));
  // One segment for each run of codes, then the end mark.
  const runs = [];
  codes.forEach((c, i) => { if (runs.length && runs.at(-1).to === c - 1) runs.at(-1).to = c; else runs.push({ from: c, to: c, id: i + 1 }); });
  runs.push({ from: 0xffff, to: 0xffff, id: 0 });
  const n = runs.length, half = 2 ** Math.floor(Math.log2(n)) * 2;
  const map = join(
    u16(n * 2, half, Math.log2(half / 2), n * 2 - half),
    u16(...runs.map((r) => r.to)), u16(0), u16(...runs.map((r) => r.from)), u16(...runs.map((r) => r.id - r.from)), u16(...runs.map(() => 0)),
  );
  const words = [[1, family], [2, weight > 400 ? "Bold" : "Regular"], [4, `${family} ${weight}`], [6, `${family.replaceAll(" ", "")}-${weight}`]].map(([id, t]) => [id, Buffer.from(t, "utf16le").swap16()]);
  let off = 0;
  const names = words.map(([id, t]) => u16(3, 1, 0x409, id, t.length, (off += t.length) - t.length));
  const bold = weight > 400 ? 1 : 0;
  return {
    cmap: join(u16(0, 1, 3, 1), u32(12), u16(4, map.length + 6, 0), map),
    head: join(u32(0x10000, 0x10000, 0, 0x5f0f3cf5), u16(0x080b, em), u32(0, 0, 0, 0), u16(...box, bold, 8, 2, 1, 0)),
    hhea: join(u32(0x10000), u16(ascent, -descent, 0, Math.max(...wide), box[0], 0, box[2], 1, 0, 0, 0, 0, 0, 0, 0, glyphs.length)),
    hmtx: join(...glyphs.map((g, i) => u16(wide[i], g.box?.[0] ?? 0))),
    maxp: join(u32(0x10000), u16(glyphs.length, Math.max(...glyphs.map((g) => g.points)), Math.max(...glyphs.map((g) => g.lines)), 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0)),
    name: join(u16(0, words.length, 6 + 12 * words.length), ...names, ...words.map((w) => w[1])),
    "OS/2": join(
      u16(4, 5 * cell, weight, 5, 0, 6 * cell, 6 * cell, 0, cell, 6 * cell, 6 * cell, 0, 3 * cell, cell, 3 * cell, 0), Buffer.alloc(10), u32(1, 0, 0, 0), Buffer.from("TWpx"),
      u16(bold ? 0x20 : 0x40, codes[0], codes.at(-1), ascent, -descent, 0, ascent, descent), u32(1, 0), u16(5 * cell, cap * cell, 0, 32, 1),
    ),
    post: join(u32(0x30000, 0), u16(-cell, cell), u32(0, 0, 0, 0, 0)),
    glyf: join(...glyphs.map((g) => g.data)),
    loca: u32(...places),
  };
}

/** The font of the name, for one of the sizes in src/lib/name.js. A cell is 4 units, so each step fits in one byte. */
export function nameFont(size) {
  const cell = 4;
  const chars = [" ", ...LETTERS].sort();
  const cut = Object.fromEntries([...LETTERS].map((c) => [c, letter(c, size)]));
  const glyphs = [[], ...chars.map((c) => cut[c]?.rows ?? [])].map((rows) => glyph(rows, { cell, cap: size.cap }));
  const wide = [size.space, ...chars.map((c) => cut[c]?.step ?? size.space)].map((n) => n * cell);
  return woff2(pack({ chars, glyphs, wide, em: size.em * cell, ascent: size.cap * cell, descent: (size.em - size.cap) * cell, cell, cap: size.cap, family: "Place Name", weight: 700 }));
}

const KNOWN = ["cmap", "head", "hhea", "hmtx", "maxp", "name", "OS/2", "post", "cvt ", "fpgm", "glyf", "loca"];
const base128 = (n) => { const out = [n & 127]; while ((n >>= 7)) out.unshift((n & 127) | 128); return u8(...out); };

/** A woff2 file. The outlines stay as they are (transform 3), because the file is small. */
export function woff2(set) {
  const list = Object.entries(set);
  const dir = join(...list.map(([tag, data]) => join(u8(KNOWN.indexOf(tag) | (tag === "glyf" || tag === "loca" ? 0xc0 : 0)), base128(data.length))));
  const raw = join(...list.map(([, data]) => data));
  const body = brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_FONT, [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } });
  const size = 12 + 16 * list.length + list.reduce((n, [, d]) => n + Math.ceil(d.length / 4) * 4, 0);
  const file = even(join(Buffer.alloc(48), dir, body));
  join(Buffer.from("wOF2"), u32(0x10000, file.length), u16(list.length, 0), u32(size, body.length), u16(1, 0), u32(0, 0, 0, 0, 0)).copy(file);
  return file;
}

export const FILES = [
  ["pixel-400.woff2", THIN, { family: "Place Pixel", weight: 400 }],
  ["pixel-700.woff2", BOLD, { family: "Place Pixel", weight: 700 }],
];

if (process.argv[1] === fileURLToPath(import.meta.url))
  for (const [name, font, about] of FILES) {
    const file = woff2(tables(font, about));
    writeFileSync(new URL(`../public/fonts/${name}`, import.meta.url), file);
    process.stdout.write(`${name}: ${file.length} bytes, ${Object.keys(font).length + 1} characters\n`);
  }
