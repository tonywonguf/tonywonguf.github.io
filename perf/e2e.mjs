// End-to-end test of the built page with Playwright.
// It drives the page as a visitor does, at phone width (390 px) and desktop width (1440 px).
// Checks: the page loads, the console has no errors, every request answers under 400,
// every link works, the router demo answers to typing, and nothing scrolls sideways.
// Usage: node perf/e2e.mjs URL OUTDIR [--external]
// --external also requests the links to other sites (GitHub, LinkedIn).
// Playwright is not a dependency of the site: set NODE_PATH to a folder that has it.
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const [url, out = "e2e-shots"] = process.argv
  .slice(2)
  .filter((a) => !a.startsWith("--"));
const external = process.argv.includes("--external");
await mkdir(out, { recursive: true });
const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
);
const fails = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) fails.push(what);
};

for (const [name, width, height] of [
  ["phone", 390, 844],
  ["desktop", 1440, 900],
]) {
  const page = await browser.newPage({ viewport: { width, height } });
  const bad = [];
  page.on("pageerror", (e) => bad.push(`page error: ${e.message}`));
  page.on(
    "console",
    (m) => m.type() === "error" && bad.push(`console: ${m.text()}`),
  );
  page.on("requestfailed", (r) => bad.push(`failed: ${r.url()}`));
  page.on(
    "response",
    (r) => r.status() >= 400 && bad.push(`status ${r.status()}: ${r.url()}`),
  );

  const res = await page.goto(url, { waitUntil: "load" });
  check(res.status() === 200, `${name}: page answers 200`);
  await page.waitForSelector("#router.live", { timeout: 5000 });
  check(
    await page
      .locator("h1")
      .innerText()
      .then((t) => t.startsWith("Tony Wong")),
    `${name}: h1 is the name`,
  );

  // The resume button is in the first screen.
  const btn = page.locator(".hero a.btn");
  const box = await btn.boundingBox();
  check(
    box && box.y + box.height <= height,
    `${name}: resume button is in the first screen`,
  );

  // Nothing scrolls sideways.
  const sideways = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  check(sideways <= 0, `${name}: no sideways scroll (${sideways}px)`);

  // The router demo ranks while the visitor types.
  await page.fill("#q", "kafka consumer latency");
  await page.waitForFunction(
    () =>
      document.querySelector("#router-out li span")?.textContent ===
      "kafka-tuning-advisor",
  );
  check(
    true,
    `${name}: demo ranks kafka-tuning-advisor first for a Kafka task`,
  );
  await page.fill("#q", "zebra");
  check(
    (await page.locator("#router-out .none").count()) === 1,
    `${name}: demo says when no skill matches`,
  );
  await page.press("#q", "Enter");
  check(
    page.url().split("#")[0] === url.split("#")[0],
    `${name}: Enter in the demo does not reload the page`,
  );
  await page.fill("#q", "my tests pass but I am not sure they catch bugs");

  // The nav links go to their sections.
  for (const id of ["work", "about"]) {
    await page.click(`nav a[href="#${id}"]`);
    // Wait until the smooth scroll stops: the same scroll position in two frames 150 ms apart.
    for (let last = -1, y = 0; y !== last; ) {
      last = y;
      await page.waitForTimeout(150);
      y = await page.evaluate(() => scrollY);
    }
    // A section near the end cannot reach the top of the screen. Then the page must be at its end,
    // with the section heading in view.
    const [top, atEnd] = await page.evaluate(
      (i) => [
        document.getElementById(i).getBoundingClientRect().top,
        scrollY + innerHeight >= document.documentElement.scrollHeight - 2,
      ],
      id,
    );
    check(
      Math.abs(top) < 4 || (atEnd && top > 0 && top < height / 2),
      `${name}: nav link #${id} brings its section into view (${Math.round(top)}px from the top)`,
    );
  }

  // Every link on the page answers.
  const hrefs = [
    ...new Set(await page.$$eval("a[href]", (as) => as.map((a) => a.href))),
  ];
  for (const h of hrefs) {
    const u = new URL(h);
    if (
      u.hash &&
      u.origin + u.pathname === new URL(url).origin + new URL(url).pathname
    ) {
      check(
        await page.evaluate(
          (i) => !!document.getElementById(i),
          u.hash.slice(1),
        ),
        `${name}: anchor ${u.hash} exists`,
      );
    } else if (u.origin === new URL(url).origin) {
      const r = await page.request.get(h);
      const type = r.headers()["content-type"] || "";
      check(
        r.status() === 200,
        `${name}: ${u.pathname} answers ${r.status()} (${type})`,
      );
      if (u.pathname.endsWith(".pdf"))
        check(type.includes("pdf"), `${name}: the resume is a PDF`);
    } else if (external && name === "desktop") {
      const r = await page.request
        .get(h, { maxRedirects: 5, failOnStatusCode: false })
        .catch(() => null);
      // LinkedIn answers 999 to programs; that still shows that the page exists.
      const s = r ? r.status() : 0;
      check(s > 0 && (s < 400 || s === 999), `external ${h} answers ${s}`);
    }
  }

  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/${name}-fold.png` });
  await page.screenshot({ path: `${out}/${name}-full.png`, fullPage: true });
  if (name === "desktop") {
    await btn.focus();
    await page.waitForTimeout(200);
    await page.screenshot({
      path: `${out}/resume-link.png`,
      clip: { x: 0, y: 0, width, height },
    });
  }
  check(
    bad.length === 0,
    `${name}: no console errors and no failed requests${bad.length ? ": " + bad.join("; ") : ""}`,
  );
  await page.close();
}

// Reduced motion: the page shows all content with no animation.
const rm = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  reducedMotion: "reduce",
});
await rm.goto(url, { waitUntil: "load" });
const anim = await rm.evaluate(
  () => getComputedStyle(document.querySelector("h1")).animationName,
);
check(anim === "none", `reduced motion: the hero does not animate (${anim})`);
await rm.close();

await browser.close();
console.log(fails.length ? `FAIL ${fails.length} check(s)` : "PASS all checks");
process.exit(fails.length ? 1 : 0);
