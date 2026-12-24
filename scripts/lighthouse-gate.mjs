// The speed gate: Lighthouse (mobile, simulated throttling) on the built site, median of 3 runs.
// Usage, after npm run build: node scripts/lighthouse-gate.mjs
// It needs Chrome. CHROME_PATH selects one.
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const LIGHTHOUSE = "lighthouse@13.9.1";
const RUNS = 3;
const PREVIEW = "http://127.0.0.1:4329";
const PORT = 4330;
const FIRST_LOAD = new Set(["Document", "Stylesheet", "Font", "Script"]);

const score = (id) => (r) => Math.round((r.categories[id].score ?? 0) * 100);
const audit = (id) => (r) => r.audits[id].numericValue;
const atLeast = (limit) => [`>= ${limit}`, (v) => v >= limit];
const atMost = (limit) => [`<= ${limit}`, (v) => v <= limit];
const under = (limit) => [`< ${limit}`, (v) => v < limit];

const firstLoadKB = (r) =>
  r.audits["network-requests"].details.items.filter((i) => FIRST_LOAD.has(i.resourceType)).reduce((s, i) => s + i.transferSize, 0) / 1000;

const ROWS = [
  ["performance", score("performance"), atLeast(98)],
  ["accessibility", score("accessibility"), atLeast(98)],
  ["best practices", score("best-practices"), atLeast(98)],
  ["SEO", score("seo"), atLeast(98)],
  ["largest paint (ms)", audit("largest-contentful-paint"), under(1200)],
  ["blocking time (ms)", audit("total-blocking-time"), atMost(50)],
  ["layout shift", audit("cumulative-layout-shift"), under(0.01)],
  ["first load (KB)", firstLoadKB, under(100)],
];

const print = (s) => process.stdout.write(`${s}\n`);
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const show = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(v < 1 ? 3 : 1));

async function ready(url) {
  const end = Date.now() + 30000;
  while (Date.now() < end) {
    const ok = await fetch(url).then((r) => r.ok, () => false);
    if (ok) return;
    await new Promise((done) => {
      // ast-grep-ignore: js-no-settimeout -- the pause between two polls of a server that starts
      setTimeout(done, 200);
    });
  }
  throw new Error(`no answer from ${url}`);
}

// GitHub Pages sends text with gzip and the preview server does not. Without this step, the
// page has 3 to 4 times its real size.
const gzip = createServer(async (req, res) => {
  try {
    const from = await fetch(PREVIEW + req.url, { headers: { accept: req.headers.accept ?? "*/*" } });
    const type = from.headers.get("content-type") ?? "application/octet-stream";
    const body = Buffer.from(await from.arrayBuffer());
    const text = /text|javascript|json|xml|svg/.test(type);
    res.writeHead(from.status, { "content-type": type, "cache-control": "max-age=600", ...(text && { "content-encoding": "gzip" }) });
    res.end(text ? gzipSync(body) : body);
  } catch (e) {
    res.writeHead(502).end(String(e));
  }
});

function lighthouse(out, path = "/") {
  const flags = [`http://127.0.0.1:${PORT}${path}`, "--output=json", `--output-path=${out}`, "--quiet", "--chrome-flags=--headless=new --no-sandbox --enable-unsafe-swiftshader"];
  return new Promise((done, fail) => {
    const p = spawn("npx", ["--yes", LIGHTHOUSE, ...flags], { stdio: ["ignore", "inherit", "inherit"] });
    p.on("error", fail);
    p.on("exit", (code) => (code === 0 ? done(JSON.parse(readFileSync(out, "utf8"))) : fail(new Error(`Lighthouse ended with code ${code}`))));
  });
}

const dir = mkdtempSync(join(tmpdir(), "lh-"));
const preview = spawn(process.execPath, ["node_modules/astro/bin/astro.mjs", "preview", "--port", "4329", "--host", "127.0.0.1"], { stdio: "ignore" });
try {
  await ready(PREVIEW);
  await new Promise((done) => gzip.listen(PORT, "127.0.0.1", done));
  // The runner has no GPU, so the page loads less than on a phone. ?gl=1 loads what a phone loads.
  // Its times say nothing here, because the CPU draws the pictures. It goes first, because the
  // first start of Chrome on a new machine is slow and would spoil a measured run.
  const gpu = await lighthouse(join(dir, "gpu.json"), "/?gl=1");
  const runs = [];
  for (let i = 0; i < RUNS; i++) {
    const r = await lighthouse(join(dir, `${i}.json`));
    if (r.runtimeError) throw new Error(r.runtimeError.message);
    runs.push(r);
  }

  const failed = [];
  print(`${"".padEnd(20)}${"median".padStart(9)}${"limit".padStart(10)}   runs`);
  for (const [name, read, [limit, ok]] of ROWS) {
    const all = runs.map(read);
    const mid = median(all);
    if (!ok(mid)) failed.push(name);
    print(`${name.padEnd(20)}${show(mid).padStart(9)}${limit.padStart(10)}   ${all.map(show).join("  ")}${ok(mid) ? "" : "   FAIL"}`);
  }
  const heavy = firstLoadKB(gpu);
  print(`${"  with a GPU (KB)".padEnd(20)}${show(heavy).padStart(9)}${"-".padStart(10)}   1 run`);
  if (heavy >= 100) print(`::warning::The first load on a phone with a GPU is ${show(heavy)} KB. The gate measures the page with no GPU (${show(median(runs.map(firstLoadKB)))} KB).`);
  print("\nRequests with a GPU:");
  for (const i of gpu.audits["network-requests"].details.items) print(`${String(i.transferSize).padStart(9)}  ${i.resourceType.padEnd(11)} ${new URL(i.url).pathname}`);
  for (const id of ["accessibility", "best-practices", "seo"]) {
    const refs = runs[0].categories[id].auditRefs.filter((a) => a.weight > 0 && runs[0].audits[a.id].score === 0);
    for (const a of refs) print(`${id}: ${runs[0].audits[a.id].title}`);
  }
  if (failed.length) {
    print(`\nThe speed gate failed: ${failed.join(", ")}`);
    process.exitCode = 1;
  }
} finally {
  preview.kill();
  gzip.closeAllConnections();
  gzip.close();
  rmSync(dir, { recursive: true, force: true });
}
