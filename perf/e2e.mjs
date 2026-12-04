// End-to-end test of the built page with Playwright.
// It drives the page as a visitor does, at phone width (390 px) and desktop width (1440 px).
// Checks: the page loads, the console has no errors, every request answers under 400,
// every link works, the Signal artwork responds to scrolling, and nothing scrolls sideways.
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

async function showProject(page, id) {
  await page.locator(id).evaluate((project) => {
    scrollBy(0, project.getBoundingClientRect().top - innerHeight * .4);
  });
}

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
  check(
    await page
      .locator("h1")
      .innerText()
      .then((t) => t === "Tony Wong"),
    `${name}: h1 is the name`,
  );

  // The resume button is in the first screen.
  const btn = page.locator(".hero a.primary");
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

  // The nav links go to their sections.
  for (const id of ["work", "about", "contact"]) {
    await page.click(`nav a[href="#${id}"]`);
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
      Math.abs(top) < 4 || (atEnd && top > 0 && top < height),
      `${name}: nav link #${id} brings its section into view (${Math.round(top)}px from the top)`,
    );
  }

  // The build publishes one deferred client script.
  check(
    /^app\.[0-9a-f]{10}\.js$/.test(
      await page.$eval("script[src]", (s) => s.getAttribute("src")),
    ),
    `${name}: the script name has a content hash`,
  );
  await showProject(page, "#p-kumodesu");
  await page.waitForSelector(".plate canvas.painted", { timeout: 5000 });
  for (const [id, index] of [["#p-miltoast", 1], ["#p-saola", 2]]) {
    await showProject(page, id);
    await page.waitForSelector(`.plate[data-project="${index}"] canvas.painted`, { timeout: 5000 });
  }
  check(true, `${name}: the sticky plate changes with the featured project`);

  await page.locator(".rift").scrollIntoViewIfNeeded();
  await page.waitForSelector(".rift canvas.painted", { timeout: 5000 });
  check(true, `${name}: the divider paints when it enters view`);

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
await showProject(rm, "#p-miltoast");
await rm.waitForSelector('.plate[data-project="1"] img[src$="graph.png"]', { timeout: 5000 });
check(
  (await rm.locator(".artwork canvas.painted").count()) === 0,
  "reduced motion: the matrix and project plate use still images",
);
await rm.close();

await browser.close();
console.log(fails.length ? `FAIL ${fails.length} check(s)` : "PASS all checks");
process.exit(fails.length ? 1 : 0);
