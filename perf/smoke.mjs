// Smoke check of one page: the script paints the Signal project plate,
// every request answers with a status under 400, and the console has no errors.
// Use it on dist/ before a deploy, on the live site after a deploy, and on the Playground card.
// Usage: node perf/smoke.mjs URL
import puppeteer from "puppeteer-core";

const url = process.argv[2];
const b = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH,
  args: ["--no-sandbox"],
});
const p = await b.newPage();
const bad = [];
p.on("pageerror", (e) => bad.push(`page error: ${e.message}`));
p.on(
  "console",
  (m) => m.type() === "error" && bad.push(`console: ${m.text()}`),
);
p.on("requestfailed", (r) =>
  bad.push(`failed: ${r.url()} ${r.failure()?.errorText}`),
);
p.on(
  "response",
  (r) => r.status() >= 400 && bad.push(`status ${r.status()}: ${r.url()}`),
);
await p.setViewport({ width: 1440, height: 900 });
await p.goto(url, { waitUntil: "load" });
let live = true;
try {
  await p.$eval(".plate", (plate) => plate.scrollIntoView({ block: "center" }));
  await p.waitForSelector(".plate canvas.painted", { timeout: 10000 });
} catch {
  live = false;
  bad.push("Signal project plate did not paint within 10 s");
}
const info = await p.evaluate(() => ({
  projects: document.querySelectorAll("article.project").length,
  facts: document.querySelectorAll("article.project table.facts").length,
}));
await b.close();
const ok = live && !bad.length && info.projects > 0 && info.facts === info.projects;
console.log(
  `${ok ? "PASS" : "FAIL"} smoke ${url}: projects ${info.projects}, facts tables ${info.facts}`,
);
for (const line of bad) console.log(`  ${line}`);
process.exit(ok ? 0 : 1);
