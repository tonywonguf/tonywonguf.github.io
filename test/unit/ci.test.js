// The browser jobs of the merge gate and of the deploy. These are the causes of jobs that did not end in time.
// Then the rights of the jobs.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const gate = readFileSync(".github/workflows/gate.yml", "utf8");
const pages = readFileSync(".github/workflows/pages.yml", "utf8");
const prgate = readFileSync(".github/workflows/prgate.yml", "utf8");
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

describe("the rights of the jobs", () => {
  it("let only the deploy job publish, and it runs no command", () => {
    const [head, body] = pages.split(/^jobs:\n/m);
    const jobs = body.split(/^(?= {2}[\w-]+:\n)/m);
    const canWrite = (text) => /: write\b|write-all/.test(text);
    expect(head).toMatch(/^permissions:\n {2}contents: read\n/m);
    expect(canWrite(head)).toBe(false);
    expect(jobs.filter(canWrite).map((job) => job.match(/[\w-]+/)[0])).toEqual(["deploy"]);
    expect(jobs.find(canWrite)).not.toMatch(/\brun:/);
  });

  it("keep no token of prgate on the disk while its tools run", () => {
    const checkouts = prgate.split(/^(?= {6}- )/m).filter((step) => step.includes("actions/checkout@"));
    expect(checkouts).toHaveLength(2);
    for (const step of checkouts) expect(step).toContain("persist-credentials: false");
  });

  it("install the tools of prgate with fixed versions and no install scripts", () => {
    expect(prgate).toMatch(/pip install --quiet ast-grep-cli==[\d.]+\n/);
    expect(prgate).toMatch(/npm install --global --silent --ignore-scripts --before \d{4}-\d\d-\d\d @fission-ai\/openspec@[\d.]+\n/);
  });

  it("use each action at a fixed commit", () => {
    const actions = [...(gate + pages + prgate).matchAll(/uses: (\S+)/g)].map((m) => m[1]);
    expect(actions.length).toBeGreaterThan(0);
    for (const action of actions) expect(action).toMatch(/@[0-9a-f]{40}$/);
  });
});
