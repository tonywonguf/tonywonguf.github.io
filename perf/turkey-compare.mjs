// Build a standalone preview. Add --shots to capture it with Playwright.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");
const [template, css, art, stage, old, reference] = await Promise.all([
  read("perf/turkey-compare.html"),
  read("src/style.css"),
  read("src/art.mjs"),
  read("src/stage.js"),
  read("test/fixtures/turkey-frames.json"),
  read("perf/turkey-reference.js"),
]);
const html = template
  .replace("/* SITE CSS */", () => css)
  .replace("/* SITE JS */", () => art.replace(/^export /gm, "") + "\n" + stage)
  .replace("/* OLD FRAME */", () => `const oldFrame = ${JSON.stringify(JSON.parse(old)["0,1"])};`)
  .replace("/* REFERENCE JS */", () => reference);
const dist = new URL("dist/", root);
const preview = new URL("turkey-compare.html", dist);
await mkdir(dist, { recursive: true });
await writeFile(preview, html);
console.log(`Preview: ${fileURLToPath(preview)}`);

if (process.argv.includes("--shots")) {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  const out = new URL("perf/shots-turkey/", root);
  try {
    await mkdir(out, { recursive: true });
    for (const [size, width, height] of [["desktop", 1440, 900], ["phone", 390, 844]]) {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
      for (const [view, id] of [["old", "old"], ["new", "walk"]]) {
        await page.goto(`${preview.href}?view=${view}`, { waitUntil: "load" });
        await page.waitForSelector(`#${id}.live`);
        await page.locator(`[data-side="${view}"]`).screenshot({
          path: fileURLToPath(new URL(`${view}-${size}.png`, out)),
        });
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
