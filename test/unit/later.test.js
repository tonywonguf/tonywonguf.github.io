// A part of the page that loads when a visitor needs it: src/lib/later.js.
import { describe, it, expect, vi } from "vitest";
import { later } from "../../src/lib/later.js";

/** A load that the test ends itself: ok(part) or fail(). */
const slow = () => {
  const ends = [];
  const load = vi.fn(() => new Promise((ok, fail) => ends.push({ ok, fail })));
  return { load, ends };
};
const settle = () => new Promise((done) => setImmediate(done));

describe("later", () => {
  it("loads nothing before it is asked, and loads one time", async () => {
    const { load, ends } = slow();
    const part = later(load);
    expect(load).toHaveBeenCalledTimes(0);
    part.ask();
    expect(load).toHaveBeenCalledTimes(1);
    part.ask();
    part.run(() => {});
    expect(load).toHaveBeenCalledTimes(1);
    ends[0].ok("water");
    await settle();
    part.ask();
    part.run(() => {});
    expect(load).toHaveBeenCalledTimes(1);
  });
  it("keeps what comes before the part is there, and runs it one time, in its order", async () => {
    const { load, ends } = slow();
    const part = later(load);
    const seen = [];
    part.run((m) => seen.push([1, m]));
    part.run((m) => seen.push([2, m]));
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    expect(seen).toEqual([]);
    ends[0].ok("water");
    await settle();
    expect(seen).toEqual([[1, "water"], [2, "water"]]);
    part.run((m) => seen.push([3, m]));
    expect(seen).toEqual([[1, "water"], [2, "water"], [3, "water"]]); // at once, not in a later turn
  });
  it("a load that fails is quiet: it drops what waits, only the next run tries again", async () => {
    const { load, ends } = slow();
    const part = later(load);
    const seen = [];
    part.run(() => seen.push("old"));
    ends[0].fail(new Error("no network"));
    await settle(); // an error that nobody takes would fail this test
    part.ask();
    part.ask();
    expect(load).toHaveBeenCalledTimes(1);
    part.run(() => seen.push("new"));
    part.ask();
    expect(load).toHaveBeenCalledTimes(2);
    ends[1].ok("water");
    await settle();
    expect(seen).toEqual(["new"]);
  });
});
