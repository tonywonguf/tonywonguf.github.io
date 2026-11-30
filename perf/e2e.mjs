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

  // The dither parts and the two ASCII stages.
  check(
    /^app\.[0-9a-f]{10}\.js$/.test(
      await page.$eval("script[src]", (s) => s.getAttribute("src")),
    ),
    `${name}: the script name has a content hash`,
  );
  await page.waitForSelector(".orb.live", { timeout: 5000 });
  const orb = await page.evaluate(() => {
    const cv = document.querySelector(".orb");
    const d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
    let lit = 0;
    let lime = 0;
    for (let i = 0; i < d.length; i += 4)
      if (d[i + 3]) {
        lit++;
        if (d[i] === 216 && d[i + 1] === 245) lime++;
      }
    // Tony saw dither on the T of his name: no pixel of the planet may be behind the name.
    const box = cv.getBoundingClientRect();
    const n = document.getElementById("name").firstChild;
    const range = document.createRange();
    range.selectNodeContents(n);
    const r = range.getBoundingClientRect();
    const sx = cv.width / box.width;
    let behind = 0;
    for (
      let y = Math.floor((r.top - box.top) * sx);
      y < (r.bottom - box.top) * sx;
      y++
    )
      for (
        let x = Math.floor((r.left - box.left) * sx);
        x < (r.right - box.left) * sx;
        x++
      )
        if (d[(y * cv.width + x) * 4 + 3]) behind++;
    return { lit, lime, behind };
  });
  check(
    orb.lit > 200 && orb.lime > 20,
    `${name}: the planet is drawn (${orb.lit} pixels, ${orb.lime} lime)`,
  );
  check(
    orb.behind === 0,
    `${name}: no dither pixel is behind the name (${orb.behind})`,
  );

  const glyphPixels = (sel) =>
    page.evaluate((s) => {
      const cv = document.querySelector(s);
      const d = cv
        .getContext("2d")
        .getImageData(0, 0, cv.width, cv.height).data;
      let n = 0;
      let h = 0;
      for (let i = 3; i < d.length; i += 4)
        if (d[i]) {
          n++;
          h = (h * 31 + i) % 1000000007;
        }
      return { n, h };
    }, sel);
  const ramps = await page.evaluate(() =>
    [...document.querySelectorAll(".ramp")].map((cv) => {
      const d = cv
        .getContext("2d")
        .getImageData(0, 0, cv.width, cv.height).data;
      let white = 0;
      let dark = 0;
      for (let i = 0; i < d.length; i += 4) d[i] > 200 ? white++ : dark++;
      return { w: cv.width, css: cv.clientWidth, white, dark };
    }),
  );
  check(
    ramps.length === 2 &&
      ramps.every(
        (r) => r.w === Math.ceil(r.css / 4) && r.white > 100 && r.dark > 100,
      ),
    `${name}: both ramps are dithered at 4 px per pixel (${JSON.stringify(ramps)})`,
  );
  // The ramps are dithered: many rows mix white and dark pixels. The top ramp is the mirror image
  // of the bottom ramp, and the dark spot under the turkey replaces only white pixels.
  const rampCheck = await page.evaluate(() => {
    const [top, bottom] = [...document.querySelectorAll(".ramp")].map((cv) => ({
      w: cv.width,
      h: cv.height,
      d: cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data,
    }));
    let mixed = 0;
    for (let y = 0; y < bottom.h; y++) {
      let white = 0;
      for (let x = 0; x < bottom.w; x++)
        if (bottom.d[(y * bottom.w + x) * 4] > 200) white++;
      if (white > bottom.w * 0.05 && white < bottom.w * 0.95) mixed++;
    }
    let wrong = 0;
    if (top.w === bottom.w && top.h === bottom.h)
      for (let y = 0; y < top.h; y++)
        for (let x = 0; x < top.w; x++) {
          const lit = top.d[(y * top.w + x) * 4] > 50;
          const white = bottom.d[((top.h - 1 - y) * top.w + x) * 4] > 200;
          if (lit && !white) wrong++;
        }
    else wrong = -1;
    return { mixed, h: bottom.h, wrong };
  });
  check(
    rampCheck.mixed >= rampCheck.h / 2,
    `${name}: the ramps are dithered (${rampCheck.mixed} of ${rampCheck.h} rows mix white and dark)`,
  );
  check(
    rampCheck.wrong === 0,
    `${name}: the turkey spot darkens only white pixels of the ramp (${rampCheck.wrong} wrong pixels)`,
  );

  // A part that is off the screen does not change.
  await page.locator("#contact").scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const off1 = await page.evaluate(() =>
    document.querySelector(".orb").toDataURL(),
  );
  await page.waitForTimeout(700);
  const off2 = await page.evaluate(() =>
    document.querySelector(".orb").toDataURL(),
  );
  check(off1 === off2, `${name}: the planet stops while it is off the screen`);

  for (const id of ["walk", "nap"]) {
    const sel = `#${id} .glyphs`;
    await page.locator(`#${id}`).scrollIntoViewIfNeeded();
    await page.waitForSelector(`#${id}.live`, { timeout: 5000 });
    await page.waitForTimeout(300);
    const a = await glyphPixels(sel);
    // Wait up to 4 s for a new frame: a loaded machine can be slow to start the loop.
    let b = a;
    for (let t = 0; t < 20 && b.h === a.h; t++) {
      await page.waitForTimeout(200);
      b = await glyphPixels(sel);
    }
    check(
      a.n > 2000 && a.h !== b.h,
      `${name}: the ${id} figure is drawn and moves (${a.n} pixels)`,
    );
    // Amber pixels: the open eyes of the bearcat (the turkey has amber too, so only nap uses this).
    const amber = () =>
      page.evaluate((s) => {
        const cv = document.querySelector(s);
        const d = cv
          .getContext("2d")
          .getImageData(0, 0, cv.width, cv.height).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4)
          if (
            d[i + 3] > 200 &&
            d[i] > 200 &&
            d[i + 1] > 140 &&
            d[i + 1] < 215 &&
            d[i + 2] < 120
          )
            n++;
        return n;
      }, sel);
    const before = id === "nap" ? await amber() : 0;
    // A click throws the glyphs away from their places.
    const box = await page.locator(`#${id}`).boundingBox();
    await page.mouse.click(box.x + box.width * 0.8, box.y + box.height * 0.6);
    await page.waitForTimeout(150);
    const c = await glyphPixels(sel);
    check(c.h !== b.h, `${name}: a click on the ${id} stage throws the glyphs`);
    if (id === "nap") {
      // The eyes stay open for 2.5 s. Look for them for up to 2 s.
      let after = 0;
      for (let t = 0; t < 10 && !after; t++) {
        await page.waitForTimeout(200);
        after = await amber();
      }
      check(
        before === 0 && after > 0,
        `${name}: the bearcat sleeps with closed eyes and opens them after a click (${before} then ${after} amber pixels)`,
      );
    }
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
// Each dither part draws one still frame, and a click does nothing.
await rm.waitForSelector(".orb.live", { timeout: 5000 });
await rm.locator("#walk").scrollIntoViewIfNeeded();
await rm.waitForSelector("#walk.live", { timeout: 5000 });
const frame = () =>
  rm.evaluate(() =>
    [".orb", "#walk .glyphs"].map((s) => document.querySelector(s).toDataURL()),
  );
const f1 = await frame();
await rm.waitForTimeout(1200);
const box = await rm.locator("#walk").boundingBox();
await rm.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
await rm.waitForTimeout(300);
const f2 = await frame();
check(
  f1[0] === f2[0] && f1[1] === f2[1] && f1[1].length > 5000,
  "reduced motion: the planet and the turkey stay still, also after a click",
);
// After a resize to phone width, the turkey is still on the screen (here it does not walk, so
// only the placement can bring it back).
await rm.setViewportSize({ width: 390, height: 844 });
await rm.waitForTimeout(800);
const onScreen = await rm.evaluate(() => {
  const cv = document.querySelector("#walk .glyphs");
  const d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
  return { n, w: cv.width };
});
check(
  onScreen.w <= 390 * 2 && onScreen.n > 2000,
  `reduced motion: after a resize to 390 px the turkey is on the screen (${onScreen.n} pixels)`,
);
await rm.close();

await browser.close();
console.log(fails.length ? `FAIL ${fails.length} check(s)` : "PASS all checks");
process.exit(fails.length ? 1 : 0);
