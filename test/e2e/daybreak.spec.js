// Daybreak and nightfall: the change between the light and the dark mode, on the real page.
import { expect, test } from "@playwright/test";
import { floorIsLive, watchErrors } from "./helpers.js";

const SIZES = [["phone", { viewport: { width: 390, height: 844 }, hasTouch: true }], ["desktop", { viewport: { width: 1440, height: 900 } }]];
const PHONE = SIZES[0][1];
/** A copy of the site with a resume (scripts/resume-fixture.mjs). */
const SAMPLE = "http://127.0.0.1:4322/?season=winter";

async function open(browser, options = {}, { before, url = "/?season=winter", seen = true } = {}) {
  const ctx = await browser.newContext({ ...PHONE, colorScheme: "dark", ...options });
  const page = await ctx.newPage();
  const errs = watchErrors(page);
  // seen: not the first page of the visit, so it has no entrance.
  if (seen) await page.addInitScript(() => (sessionStorage.seen = 1));
  await before?.(page);
  await page.goto(url);
  await floorIsLive(page);
  return { ctx, page, errs };
}
const mode = (page) => page.evaluate(() => document.documentElement.dataset.mode);
const button = (page) => page.locator(".mode");
/** Waits for a moment of the change, in ms of its clock. */
const reach = (page, ms, name = "daybreak") => page.waitForFunction(([t, name]) => Number(document.querySelector(`canvas.${name}`)?.dataset.time) >= t, [ms, name], { polling: "raf", timeout: 15000 });
const over = (page) => page.waitForFunction(() => !document.querySelector("canvas.daybreak") && !document.adoptedStyleSheets.length, null, { timeout: 15000 });
/** What a change could leave behind. */
const left = (page) =>
  page.evaluate(() => [document.querySelectorAll("canvas.daybreak, canvas.dawn").length, document.adoptedStyleSheets.length, document.getAnimations().filter((a) => a.effect.pseudoElement?.includes("view-transition")).length, [...document.querySelectorAll(".mode span")].filter((s) => s.style.viewTransitionName).length]);

for (const [name, size] of SIZES)
  for (const [from, to] of [["dark", "light"], ["light", "dark"]])
    test(`${name}: a press changes ${from} to ${to} tile by tile, and then the page is like one that opened in ${to}`, async ({ browser }) => {
      const { ctx, page, errs } = await open(browser, { ...size, colorScheme: from });
      await button(page).click();
      // The name of the button and the choice are new at once.
      await expect(button(page)).toHaveAttribute("aria-label", `Switch to ${from} mode`);
      expect(await page.evaluate(() => localStorage.getItem("mode"))).toBe(to);
      await reach(page, 300);
      // In the middle, a part of the new page shows, and not all of it.
      const open_ = await page.evaluate(() => getComputedStyle(document.documentElement, "::view-transition-new(root)").clipPath.length);
      expect(open_).toBeGreaterThan(100);
      await over(page);
      expect(await mode(page)).toBe(to);
      expect(await left(page)).toEqual([0, 0, 0, 0]);
      const look = async (p) => {
        await p.mouse.move(200, 500);
        await p.waitForTimeout(1200);
        // The bar and the ground below the floor. The snake is at another place on each page.
        const [w, h] = [size.viewport.width, size.viewport.height];
        return Promise.all([p.screenshot({ clip: { x: w - 60, y: 0, width: 60, height: 24 } }), p.screenshot({ clip: { x: 0, y: h - 70, width: 130, height: 70 } }), p.evaluate(() => [getComputedStyle(document.body).backgroundColor, document.querySelector('meta[name="theme-color"]').content, [...document.querySelectorAll(".deep [data-still] img")].map((i) => i.getAttribute("src"))])]);
      };
      const now = await look(page);
      await ctx.close();
      const other = await open(browser, { ...size, colorScheme: to });
      expect(await look(other.page)).toEqual(now);
      expect([...errs, ...other.errs]).toEqual([]);
      await other.ctx.close();
    });

for (const [name, size] of SIZES)
  test(`${name}: a second press in the middle turns the front around, and a third one goes on`, async ({ browser }) => {
    const { ctx, page, errs } = await open(browser, size);
    const spot = await button(page).boundingBox();
    const press = () => page.mouse.click(spot.x + spot.width - 14, spot.y + 26);
    await press();
    await reach(page, 350);
    await press();
    await expect(button(page)).toHaveAttribute("aria-label", "Switch to light mode");
    const times = await page.evaluate(async () => {
      const out = [];
      for (let c = document.querySelector("canvas.daybreak"); c?.isConnected; ) out.push(Number(c.dataset.time)), await new Promise((r) => requestAnimationFrame(r));
      return out;
    });
    // The clock goes down from where it was, 50 ms or less in a frame. The look can miss some; a jump is 350 ms.
    for (let i = 1; i < times.length; i++) expect(times[i - 1] - times[i]).toBeLessThan(250);
    expect(times.at(-1)).toBe(0);
    await over(page);
    expect(await mode(page)).toBe("dark");
    expect(await page.evaluate(() => localStorage.getItem("mode"))).toBe("dark");

    await press();
    await reach(page, 200);
    await press();
    await press();
    await over(page);
    expect(await mode(page)).toBe("light");
    expect(await left(page)).toEqual([0, 0, 0, 0]);
    expect(errs).toEqual([]);
    await ctx.close();
  });

for (const [name, size] of SIZES)
  test(`${name}: far down the page, and a scroll brings the change to its end fast`, async ({ browser }) => {
    const { ctx, page, errs } = await open(browser, size);
    await page.mouse.move(150, 300);
    await page.evaluate(() => scrollTo({ top: 3000, behavior: "instant" }));
    await page.waitForTimeout(1500);
    const y = await page.evaluate(() => scrollY);
    const spot = await button(page).boundingBox();
    const press = () => page.mouse.click(spot.x + spot.width - 14, spot.y + 26);
    await press();
    await reach(page, 300);
    expect(await page.evaluate(() => scrollY)).toBe(y);
    await over(page);
    expect(await mode(page)).toBe("light");
    await press();
    await reach(page, 60);
    // The clock goes 6 times as fast after the scroll.
    const pace = await page.evaluate(async () => {
      scrollBy({ top: 400, behavior: "instant" });
      const out = [];
      for (let c = document.querySelector("canvas.daybreak"); c?.isConnected; ) out.push([Number(c.dataset.time), performance.now()]), await new Promise((r) => requestAnimationFrame(r));
      return Math.max(...out.slice(1).map(([t, at], i) => (t - out[i][0]) / (at - out[i][1])));
    });
    expect(pace).toBeGreaterThan(3);
    await over(page);
    expect(await mode(page)).toBe("dark");
    expect(errs).toEqual([]);
    await ctx.close();
  });

test("the keyboard does the same, and the focus stays on the button", async ({ browser }) => {
  const { ctx, page, errs } = await open(browser);
  await button(page).focus();
  await page.keyboard.press("Enter");
  await reach(page, 200);
  await over(page);
  expect(await mode(page)).toBe("light");
  expect(await page.evaluate(() => document.activeElement.className)).toContain("mode");
  await page.keyboard.press("Space");
  await reach(page, 200);
  await over(page);
  expect(await mode(page)).toBe("dark");
  expect(errs).toEqual([]);
  await ctx.close();
});

test("the snake goes on and takes food during the change", async ({ browser }) => {
  const { ctx, page, errs } = await open(browser);
  await button(page).click();
  await reach(page, 100);
  await page.locator("[data-feed]").dispatchEvent("click");
  await over(page);
  await expect.poll(() => page.locator(".floor").getAttribute("data-meals"), { timeout: 10000 }).not.toBe("0");
  expect(errs).toEqual([]);
  await ctx.close();
});

test("the system changes the mode while the resume is open: the page and the window fade together", async ({ browser }) => {
  const { ctx, page, errs } = await open(browser, {}, { url: SAMPLE });
  await page.locator("a[data-resume]").first().click();
  await expect(page.locator("#resume")).toBeVisible();
  await page.waitForTimeout(900);
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => mode(page)).toBe("light");
  expect(await page.locator("canvas.daybreak").count()).toBe(0);
  await over(page);
  await expect(page.locator("#resume")).toBeVisible();
  await expect(button(page)).toHaveAttribute("aria-label", "Switch to dark mode");
  expect(await page.evaluate(() => localStorage.getItem("mode"))).toBe(null);
  expect(errs).toEqual([]);
  await ctx.close();
});

test("a window that opens in the middle of a change ends it", async ({ browser }) => {
  const { ctx, page, errs } = await open(browser, {}, { url: SAMPLE });
  await button(page).click();
  await reach(page, 250);
  await page.locator("a[data-resume]").first().dispatchEvent("click");
  await expect(page.locator("#resume")).toBeVisible();
  await over(page);
  expect(await mode(page)).toBe("light");
  expect(errs).toEqual([]);
  await ctx.close();
});

test("a press on another control in the middle of a change is not lost", async ({ browser }) => {
  const { ctx, page, errs } = await open(browser);
  const spot = await page.locator(".top nav a").first().boundingBox();
  await button(page).click();
  await reach(page, 250);
  await page.mouse.click(spot.x + 20, spot.y + 26);
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("#work");
  await over(page);
  expect(await mode(page)).toBe("light");
  expect(errs).toEqual([]);
  await ctx.close();
});

test("reduced motion: a short fade and no tiles", async ({ browser }) => {
  const { ctx, page, errs } = await open(browser, { reducedMotion: "reduce" });
  await page.evaluate(() => new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => n.className === "daybreak" && (window.tiles = true)))).observe(document.body, { childList: true }));
  const t0 = Date.now();
  await button(page).click();
  await expect.poll(() => mode(page)).toBe("light");
  await over(page);
  expect(Date.now() - t0).toBeLessThan(1500);
  expect(await page.evaluate(() => window.tiles)).toBe(undefined);
  expect(errs).toEqual([]);
  await ctx.close();
});

test("a browser without view transitions changes behind a short veil", async ({ browser }) => {
  const { ctx, page, errs } = await open(browser, {}, { before: (p) => p.addInitScript(() => (Document.prototype.startViewTransition = undefined)) });
  await button(page).click();
  await expect.poll(() => mode(page)).toBe("light");
  await expect.poll(() => page.evaluate(() => document.body.lastElementChild.style.cssText)).not.toContain("z-index: 99");
  await button(page).click();
  await button(page).click();
  await page.waitForTimeout(600);
  expect(await mode(page)).toBe("light");
  expect(errs).toEqual([]);
  await ctx.close();
});

for (const [name, act] of [["late", async (r) => (await new Promise((ok) => setTimeout(ok, 3000)), r.continue().catch(() => {}))], ["absent", (r) => r.abort()]])
  test(`the file of the change is ${name}: the mode changes all the same`, async ({ browser }) => {
    const { ctx, page } = await open(browser, {}, { before: (p) => p.route(/\/daybreak\.[^/]*\.js/, act) });
    const t0 = Date.now();
    await button(page).click();
    await expect.poll(() => mode(page), { intervals: [50] }).toBe("light");
    expect(Date.now() - t0).toBeLessThan(1500);
    expect(await page.evaluate(() => localStorage.getItem("mode"))).toBe("light");
    await ctx.close();
  });

/**
 * Notes each entrance: its clock, the frames, and where the words are. A busy test machine is late, so the
 * floor stays dim for longer than 900 ms (slow), except in the tests of a late file.
 */
const watch = (page, slow = true) =>
  page.addInitScript((slow) => {
    const wait = window.setTimeout;
    if (slow) window.setTimeout = (f, ms, ...rest) => wait(f, ms === 900 ? 9000 : ms, ...rest);
    window.seen = [];
    const look = () => {
      const c = document.querySelector("canvas.dawn");
      const box = document.querySelector("h1")?.getBoundingClientRect();
      if (c) window.seen.push([Number(c.dataset.time ?? 0), performance.now(), box.x, box.y + scrollY]);
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }, slow);
const dusk = (page) => page.evaluate(() => document.documentElement.classList.contains("dusk"));
const lit = (page) => page.waitForFunction(() => window.seen.length && !document.querySelector("canvas.dawn"), null, { timeout: 15000 });

for (const [name, size] of SIZES)
  test(`${name}: the first page of a visit gets its light tile by tile, one time`, async ({ browser }) => {
    const { ctx, page, errs } = await open(browser, size, { before: (p) => watch(p), seen: false });
    await lit(page);
    const [seen, words] = await page.evaluate(() => [window.seen, document.querySelector("h1").getBoundingClientRect().toJSON()]);
    // It goes to its end in 1.2 s of its clock, and the words stay at their place.
    expect(seen.at(-1)[0]).toBeGreaterThan(700);
    expect(seen.at(-1)[0]).toBeLessThanOrEqual(1200);
    for (const [, , x, y] of seen) expect([x, y]).toEqual([words.x, words.y]);
    expect(await dusk(page)).toBe(false);
    expect(await page.evaluate(() => getComputedStyle(document.querySelector(".floor")).opacity)).toBe("1");
    expect(await page.locator(".floor canvas").count()).toBe(1);
    await page.reload();
    expect(await dusk(page)).toBe(false);
    await floorIsLive(page);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.seen.length)).toBe(0);
    expect(errs).toEqual([]);
    await ctx.close();
  });

for (const [name, options, url] of [["reduced motion", { reducedMotion: "reduce" }, "/"], ["a link to a section", {}, "/#about"]])
  test(`${name}: no entrance`, async ({ browser }) => {
    const { ctx, page, errs } = await open(browser, options, { before: (p) => watch(p), seen: false, url });
    await page.waitForTimeout(500);
    expect(await dusk(page)).toBe(false);
    expect(await page.evaluate(() => window.seen.length)).toBe(0);
    expect(errs).toEqual([]);
    await ctx.close();
  });

for (const [name, act] of [["a scroll", () => scrollTo(0, 60)], ["a key", () => dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }))]])
  test(`${name} brings the entrance to its end fast`, async ({ browser }) => {
    const { ctx, page, errs } = await open(browser, {}, { before: (p) => watch(p), seen: false });
    await reach(page, 60, "dawn");
    await page.evaluate(act);
    await lit(page);
    // The clock goes on 6 times as fast, in steps of one frame.
    const steps = await page.evaluate(() => window.seen.slice(1).map((v, i) => (v[0] - window.seen[i][0]) / (v[1] - window.seen[i][1])));
    expect(Math.max(...steps)).toBeGreaterThan(3);
    expect(errs).toEqual([]);
    await ctx.close();
  });

test("a press of the button in the entrance changes the mode as always", async ({ browser }) => {
  const { ctx, page, errs } = await open(browser, {}, { before: (p) => watch(p), seen: false });
  await reach(page, 60, "dawn");
  await button(page).click();
  await expect.poll(() => mode(page), { timeout: 15000 }).toBe("light");
  await over(page);
  expect(await left(page)).toEqual([0, 0, 0, 0]);
  expect(await page.locator(".floor canvas").count()).toBe(1);
  expect(errs).toEqual([]);
  await ctx.close();
});

for (const [name, act] of [["late", async (r) => (await new Promise((ok) => setTimeout(ok, 3000)), r.continue().catch(() => {}))], ["absent", (r) => r.abort()]])
  test(`the file of the entrance is ${name}: the full floor shows, and nothing starts later`, async ({ browser }) => {
    const { ctx, page } = await open(browser, {}, { before: async (p) => (await watch(p, false), await p.route(/\/daybreak\.[^/]*\.js/, act)), seen: false });
    await page.waitForTimeout(4500);
    expect(await dusk(page)).toBe(false);
    expect(await page.evaluate(() => [window.seen.length, getComputedStyle(document.querySelector(".floor")).opacity])).toEqual([0, "1"]);
    await ctx.close();
  });
