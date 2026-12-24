import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { POSSIBLE, SURE, buildIndex, confidence, route, scores, stem, tokens } from "../../src/lib/router.js";

// Three skills: a has pdf 3 and form 1, b has slide 4, c has pdf 1 and slide 1.
const tiny = buildIndex({ terms: ["pdf", "form", "slide"], skills: [["a", [0, 3, 1, 1]], ["b", [2, 4]], ["c", [0, 1, 2, 1]]] });

describe("stem", () => {
  it.each([
    ["making", "mak"], ["bring", "bring"],
    ["flies", "fly"], ["ties", "tie"],
    ["asked", "ask"], ["used", "used"],
    ["pdfs", "pdf"], ["gas", "gas"], ["class", "class"],
    ["slide", "slide"],
  ])("%s gives %s", (word, out) => expect(stem(word)).toBe(out));
});

describe("tokens", () => {
  it("lower case, no stop words, no single letters, stemmed", () => {
    expect(tokens("Please make THE Slides for a b c")).toEqual(["slide"]);
  });
  it("splits at dashes and underscores, and keeps dots and signs inside a word", () => {
    // The stem step also cuts the s of node.js. The index has the same form, so they still match.
    expect(tokens("re-run my_file with node.js. C++ C# .NET...")).toEqual(["re", "run", "file", "node.j", "c++", "c#", "net"]);
  });
  it("keeps words of two letters and repeated words", () => {
    expect(tokens("ui ui 3d")).toEqual(["ui", "ui", "3d"]);
  });
});

describe("buildIndex", () => {
  it("keeps the names, the length of each skill, the mean and the rows of each term", () => {
    expect(tiny.names).toEqual(["a", "b", "c"]);
    expect(tiny.len).toEqual([4, 4, 2]);
    expect(tiny.avg).toBeCloseTo(10 / 3, 12);
    expect([...tiny.postings]).toEqual([["pdf", [[0, 3], [2, 1]]], ["form", [[0, 1]]], ["slide", [[1, 4], [2, 1]]]]);
  });
});

describe("BM25", () => {
  it("gives the numbers of the formula, worked out by hand", () => {
    const { score, hits } = scores(tiny, "pdf form");
    // idf: ln(1 + 1.5 / 2.5) = ln 1.6 for pdf (2 of 3 skills), ln(1 + 2.5 / 1.5) = ln(8/3) for form.
    // The length part is 1.2 * (0.25 + 0.75 * 4 / (10/3)) = 1.38 for a, and 0.84 for c.
    expect(score[0]).toBeCloseTo((Math.log(1.6) * 3 * 2.2) / (3 + 1.38) + (Math.log(8 / 3) * 2.2) / (1 + 1.38), 12);
    expect(score[0]).toBeCloseTo(1.61487, 5);
    expect(score[1]).toBe(0);
    expect(score[2]).toBeCloseTo(0.56196, 5);
    expect(hits).toEqual([["pdf", "form"], [], ["pdf"]]);
  });
  it("counts a repeated word one time and ignores unknown words", () => {
    expect(scores(tiny, "pdf pdf PDFs zebra")).toEqual(scores(tiny, "pdf"));
  });
});

describe("confidence", () => {
  const W = [-14.733021910738795, 8.013006796435144, 10.611071096635898, 2.2523494591903312, 0.8043009889387692, -0.9501376479315699];
  const sigmoid = (z) => 1 / (1 + Math.exp(-z));
  it("is the logistic model of the score, the rank and the number of words", () => {
    // Score 8 of a top score 16, rank 2, 4 words: 8/16, 4/7, 1/2, 1/2 and ln(5)/4.
    const z = W[0] + W[1] / 2 + (W[2] * 4) / 7 + W[3] / 2 + W[4] / 2 + (W[5] * Math.log(5)) / 4;
    expect(confidence(8, 16, 2, 4)).toBeCloseTo(sigmoid(z), 12);
  });
  it("gives the full share to a top score below 1", () => {
    const z = W[0] + W[1] / 17 + (W[2] * 0.5) / 3.5 + W[3] + W[4] + (W[5] * Math.log(2)) / 4;
    expect(confidence(0.5, 0.5, 1, 1)).toBeCloseTo(sigmoid(z), 12);
  });
  it("a top score of 0 gives no share, not NaN", () => {
    expect(confidence(0, 0, 1, 1)).toBeCloseTo(sigmoid(W[0] + W[4] + (W[5] * Math.log(2)) / 4), 12);
  });
});

describe("the cut of the list", () => {
  // Each skill has the two words of the prompt with its own weight, among 400 other skills.
  const index = (weights) =>
    buildIndex({
      terms: ["pdf", "merge", "other"],
      skills: [...weights.map((w, i) => [`s${i}`, [0, w, 1, w, 2, 20 - 2 * w]]), ...Array.from({ length: 400 }, (_, i) => [`x${i}`, [2, 20]])],
    });
  const all = (r) => [...r.sure, ...r.possible];

  it("shows 5 skills at most, and equal scores stay in the order of the index", () => {
    const r = route(index([6, 6, 6, 6, 6, 6, 6]), "merge pdf");
    expect(all(r).map((h) => h.name)).toEqual(["s0", "s1", "s2", "s3", "s4"]);
    expect(all(r).map((h) => h.conf)).toEqual([1, 2, 3, 4, 5].map((rank) => confidence(r.score[0], r.score[0], rank, 2)));
  });
  it("puts the best score first and stops at a hit that is far below the one before it", () => {
    const { score } = scores(index([1, 6, 9]), "merge pdf");
    const hits = all(route(index([1, 6, 9]), "merge pdf"));
    expect(hits.map((h) => h.name)).toEqual(["s2", "s1"]);
    // The third skill is over the limit of a possible hit, so only the jump cuts it.
    expect(confidence(score[0], score[2], 3, 2)).toBeGreaterThan(POSSIBLE);
  });
  it("shows no skill below the limit", () => {
    const r = route(tiny, "pdf");
    expect(r.score[0]).toBeGreaterThan(0);
    expect(all(r)).toEqual([]);
  });
});

describe("route on the real index", () => {
  const ix = buildIndex(JSON.parse(readFileSync("public/work/skills.json", "utf8")));
  const names = (list) => list.map((h) => h.name);

  it("has 156 skills", () => expect(ix.names).toHaveLength(156));

  it.each([
    ["merge these two pdf files", "pdf"],
    ["make a powerpoint deck with 10 slides", "pptx"],
    ["make an excel spreadsheet with formulas", "xlsx"],
  ])("%s: %s is the only sure pick", (prompt, name) => {
    const { sure, possible } = route(ix, prompt);
    expect(names(sure)).toEqual([name]);
    expect(possible).toEqual([]);
    expect(ix.names[sure[0].index]).toBe(name);
  });
  it("names the words that hit, and the words of the prompt with no copy", () => {
    const r = route(ix, "merge the pdf, the PDF zebraquux");
    expect(r.words).toEqual(["merge", "pdf", "zebraquux"]);
    expect(r.sure[0].words).toEqual(["merge", "pdf"]);
    expect(r.score).toEqual(scores(ix, "merge pdf").score);
  });
  it.each(["hello", "", "the and of"])("%j picks nothing", (prompt) => {
    const { sure, possible } = route(ix, prompt);
    expect(sure).toEqual([]);
    expect(possible).toEqual([]);
  });
  it("a weak hit is possible and not sure", () => {
    const { sure, possible } = route(ix, "fix the failing test");
    expect(sure).toEqual([]);
    expect(names(possible)).toEqual(["tdd"]);
    expect(possible[0].conf).toBeGreaterThanOrEqual(POSSIBLE);
    expect(possible[0].conf).toBeLessThan(SURE);
  });
});
