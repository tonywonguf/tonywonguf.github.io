import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { isSolved, sha256, shortHash, solve } from "../../src/lib/pow.js";

const node = (input) => createHash("sha256").update(input).digest("hex");
const hex = (bytes) => Buffer.from(bytes).toString("hex");
const zeroBits = (text) => BigInt("0x" + node(text)).toString(2).padStart(256, "0").indexOf("1");

describe("sha256", () => {
  it("gives the hash of node:crypto for each length around the block limits", () => {
    for (const n of [0, 1, 3, 54, 55, 56, 57, 63, 64, 65, 119, 120, 128, 1000]) expect(hex(sha256("a".repeat(n)))).toBe(node("a".repeat(n)));
  });
  it("reads a text as UTF-8 and takes bytes as they are", () => {
    expect(hex(sha256("José ÿ 🐟"))).toBe(node("José ÿ 🐟"));
    const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    expect(hex(sha256(bytes))).toBe(node(bytes));
  });
  it("gives the first 6 bytes as hex", () => expect(shortHash("a")).toBe(node("a").slice(0, 12)));
});

describe("proof of work", () => {
  it("counts the zero bits at the start of the hash", () => {
    for (let nonce = 0; nonce < 600; nonce++) {
      const zeros = zeroBits(`t:${nonce}`);
      expect(isSolved("t", nonce, zeros)).toBe(true);
      expect(isSolved("t", nonce, zeros + 1)).toBe(false);
    }
  });
  it("finds the first correct number", () => {
    const nonce = solve("ticket", 10, 0, 100_000);
    expect(zeroBits(`ticket:${nonce}`)).toBeGreaterThanOrEqual(10);
    for (let n = 0; n < nonce; n++) expect(zeroBits(`ticket:${n}`)).toBeLessThan(10);
  });
  it("works in slices that give the same number as one long call", () => {
    const whole = solve("ticket", 10, 0, 100_000);
    let from = 0;
    let found = solve("ticket", 10);
    while (found < 0) found = solve("ticket", 10, (from += 500));
    expect(found).toBe(whole);
    expect(solve("ticket", 10, 0, whole)).toBe(-1);
    expect(solve("ticket", 10, 0, whole + 1)).toBe(whole);
  });
});
