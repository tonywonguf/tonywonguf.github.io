import { describe, it, expect } from "vitest";
import { mutantsOf, pick } from "../../scripts/mutate.mjs";

const changes = (src) => mutantsOf(src).map((m) => m.change);

describe("mutantsOf", () => {
  it("swaps comparisons, sums and logic, and moves constants by 1", () => {
    expect(changes("x = a < b;")).toEqual(["x = a <= b;"]);
    expect(changes("x = a + b;")).toEqual(["x = a - b;"]);
    expect(changes("x = a && b;")).toEqual(["x = a || b;"]);
    expect(changes("x = 5;")).toEqual(["x = 6;", "x = 4;"]);
    expect(changes("x = 0;")).toEqual(["x = 1;", "x = (-1);"]);
    expect(changes("x = !true;")).toEqual(["x = true;", "x = !false;"]);
  });
  it("removes calls and results, and turns a plain condition around", () => {
    expect(changes("f();")).toEqual([";"]);
    expect(changes("const g = () => a;")).toEqual(["const g = () => undefined;"]);
    expect(changes("function g(a) { if (a) return b; }")).toEqual(["function g(a) { if (!(a)) return b; }", "function g(a) { if (a) return; }"]);
  });
  it("leaves out strings, imports and code that does not parse", () => {
    expect(changes('import a from "./a<b.js"; x = "a < b"; // 1 < 2')).toEqual([]);
    expect(changes("x = (a ?? b) || c;")).toHaveLength(2);
    expect(changes("x = a || b || c;")).toEqual(["x = a && b || c;", "x = a || b && c;"]);
  });
  it("gives the full source with one change, and its line", () => {
    const [m] = mutantsOf("// top\nx = a > b;\ny = c;\n");
    expect(m).toEqual({ code: "// top\nx = a >= b;\ny = c;\n", at: 2, line: "x = a > b;", change: "x = a >= b;" });
  });
});

describe("pick", () => {
  const list = (name, n) => Array.from({ length: n }, (_, i) => `${name}${i}`);
  it("takes all when there is room", () => {
    expect(pick([list("a", 2), list("b", 3)], 10).sort()).toEqual(["a0", "a1", "b0", "b1", "b2"]);
  });
  it("shares the room between the files, at even distances, one of each file in turn", () => {
    expect(pick([list("a", 100), list("b", 2)], 6)).toEqual(["b0", "a0", "b1", "a25", "a50", "a75"]);
  });
  it("gives nothing for no mutants", () => expect(pick([], 5)).toEqual([]));
});
