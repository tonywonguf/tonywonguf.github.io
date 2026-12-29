// The letters of the name: one line of even weight, the same shapes where letters share a part.
import { describe, it, expect } from "vitest";
import { LETTERS, SIZES, letter, lines } from "../../src/lib/name.js";
import { LAYOUTS } from "../../src/lib/floor.js";

const sizes = Object.entries(SIZES);
const cut = (size) => Object.fromEntries([...LETTERS].map((c) => [c, letter(c, size)]));
const runs = (line) => (line.match(/#+/g) ?? []).map((r) => r.length);
const column = (rows, x) => rows.map((r) => r[x]).join("");
const word = (text, size) => [...text].reduce((n, c) => n + (c === " " ? size.space : letter(c, size).step), 0);

describe.each(sizes)("the %s name", (name, size) => {
  const g = cut(size);
  it("has the letters of the owner's choice", () => {
    expect(Object.entries(g).map(([c, { rows, step }]) => [`${c} ${step}`, ...rows].join("\n")).join("\n\n")).toMatchSnapshot();
  });
  it("a capital is as high as the size says, and only y and g go below the line", () => {
    for (const [c, { rows }] of Object.entries(g)) {
      expect(rows).toHaveLength(size.cap + size.drop);
      const used = rows.map((r) => r.includes("#"));
      expect(used.indexOf(true), c).toBe("TW".includes(c) ? 0 : size.cap - size.low);
      expect(used.lastIndexOf(true), c).toBe("yg".includes(c) ? size.cap + size.drop - 1 : size.cap - 1);
      expect(new Set(rows.map((r) => r.length))).toEqual(new Set([lines(c, size).width]));
      // The first and the last column have ink, so the space between two letters is what the step says.
      for (const x of [0, rows[0].length - 1]) expect(column(rows, x), c).toContain("#");
    }
  });
  it("the T, the o and the W are the same on both sides", () => {
    for (const c of "ToW") for (const r of g[c].rows) expect([...r].reverse().join(""), c).toBe(r);
  });
  it("all stems have the same width", () => {
    const y = Math.round(size.cap * 0.65);
    for (const c of "Tony") if (c !== "o") expect(new Set(runs(g[c].rows[y])), c).toEqual(new Set([size.line]));
    expect(runs(column(g.T.rows, 2))).toEqual([size.line]);
    const mid = size.cap - Math.ceil(size.low / 2);
    for (const c of "og") for (const n of runs(g[c].rows[mid])) expect(Math.abs(n - size.line), c).toBeLessThanOrEqual(1);
  });
  it("the g has the tail of the y", () => {
    expect(g.g.rows.slice(size.cap)).toEqual(g.y.rows.slice(size.cap));
  });
  it("fits in the clearing, and its cells lie on the cells of the page", () => {
    const box = LAYOUTS[name].boxes[0];
    for (const text of name === "tall" ? ["Tony", "Wong"] : ["Tony Wong"]) {
      const width = word(text, size);
      expect(width % 2, text).toBe(0);
      expect(width + 2, text).toBeLessThanOrEqual(box[2] - box[0]); // with the light on its lower right
    }
  });
});
