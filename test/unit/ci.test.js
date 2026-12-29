// The browser jobs of the merge gate and of the deploy. These are the causes of jobs that did not end in time.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const gate = readFileSync(".github/workflows/gate.yml", "utf8");
const pages = readFileSync(".github/workflows/pages.yml", "utf8");
const playwright = JSON.parse(readFileSync("package-lock.json", "utf8")).packages["node_modules/playwright"].version;

describe("the browser jobs of the gate", () => {
  it("take the browsers from the image of the installed Playwright, not from a package mirror", () => {
    const images = [...(gate + pages).matchAll(/image: mcr\.microsoft\.com\/playwright:v([\d.]+)-/g)].map((m) => m[1]);
    expect(images).toEqual([playwright, playwright, playwright]); // e2e and look of the gate, e2e of the deploy
    expect(gate + pages).not.toMatch(/--with-deps|\bapt\b/);
  });

  it("have one share of the tests for each part, and the installed Playwright reads the shares", () => {
    const parts = gate.match(/shard: \[([^\]]*)\]/)[1].split(",").length;
    const shares = [...gate.matchAll(/shares: "([\d:]+)"/g)].map((m) => m[1].split(":").map(Number));
    expect(shares).toHaveLength(2); // Chromium and WebKit
    for (const list of shares) {
      expect(list).toHaveLength(parts);
      expect(Math.min(...list)).toBeGreaterThan(0);
    }
    expect(pages).toContain(`PWTEST_SHARD_WEIGHTS: "${shares[0].join(":")}"`);
    expect(gate).toMatch(/PWTEST_SHARD_WEIGHTS: \$\{\{ matrix\.shares \}\}/);
    expect(readFileSync("node_modules/playwright/lib/cli/testActions.js", "utf8")).toContain("process.env.PWTEST_SHARD_WEIGHTS");
  });
});
