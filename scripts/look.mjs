// Pictures of the built page as a phone and a desktop show it, for the person who reviews a pull
// request. It tests nothing. Usage, after npm run build: BROWSER=webkit node scripts/look.mjs [DIR]
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import playwright from "@playwright/test";

const { chromium, webkit, devices } = playwright;
const PORT = 4331;
const URL_ = `http://127.0.0.1:${PORT}/`;
const out = process.argv[2] ?? "look";
const engine = process.env.BROWSER === "chromium" ? chromium : webkit;
const VIEWS = { phone: devices["iPhone 15"], desktop: { viewport: { width: 1280, height: 800 } } };

const ready = async () => {
  for (let i = 0; i < 100; i++) {
    if (await fetch(URL_).then((r) => r.ok, () => false)) return;
    await new Promise((done) => {
      // ast-grep-ignore: js-no-settimeout -- the pause between two polls of a server that starts
      setTimeout(done, 200);
    });
  }
  throw new Error("the preview server does not answer");
};

async function look(browser, name, view) {
  const context = await browser.newContext({ ...view, defaultBrowserType: undefined, colorScheme: "dark", ...(name === "phone" && { recordVideo: { dir: `${out}/video` } }) });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  let n = 0;
  const shot = (label) => page.screenshot({ path: `${out}/${name}-${String(n++).padStart(2, "0")}-${label}.png` });
  await page.goto(URL_, { waitUntil: "commit" });
  for (const label of ["start-a", "start-b", "start-c"]) await shot(label);
  await page.waitForTimeout(2500);
  await shot("first-screen");
  // Each screen of the page, one after the other, with time for the parts that load late.
  const step = view.viewport.height - 60;
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = step; y < height; y += step) {
    await page.evaluate((top) => scrollTo({ top, behavior: "instant" }), y);
    await page.waitForTimeout(1500);
    await shot(`at-${y}`);
  }
  // Each control of the work section: a press, and the picture some time after it.
  const controls = page.locator("#work form button.key, #work button.key");
  for (let i = 0; i < (await controls.count()); i++) {
    const c = controls.nth(i);
    await c.evaluate((e) => (e.closest("article") ?? e).scrollIntoView({ block: "start", behavior: "instant" }));
    await page.waitForTimeout(500);
    await (view.hasTouch ? c.tap() : c.click()).catch((e) => errors.push(`control ${i}: ${e.message.split("\n")[0]}`));
    for (const ms of [150, 700, 1800]) {
      await page.waitForTimeout(ms);
      await shot(`press-${i}-${ms}`);
    }
  }
  await context.close();
  process.stdout.write(`${name}: ${n} pictures, ${errors.length} errors\n${errors.map((e) => `  ${e}\n`).join("")}`);
}

mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ["node_modules/astro/bin/astro.mjs", "preview", "--port", String(PORT), "--host", "127.0.0.1"], { stdio: "ignore" });
try {
  await ready();
  const browser = await engine.launch();
  for (const [name, view] of Object.entries(VIEWS)) await look(browser, name, view);
  await browser.close();
} finally {
  server.kill();
}
