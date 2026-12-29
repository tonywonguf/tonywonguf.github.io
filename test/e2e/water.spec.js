// The water of the first screen: a fruit makes waves, they cross, they stay out of the words,
// and they stop. It runs in Chromium and in WebKit.
import { test, expect } from "@playwright/test";
import { floorIsLive, watchErrors, wordsOnFloor } from "./helpers.js";

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true };
const DESKTOP = { viewport: { width: 1280, height: 800 } };
const VIEWS = [
  ["phone", PHONE, [[60, 650], [330, 660], [200, 705], [30, 420], [365, 420]]],
  ["desktop", DESKTOP, [[150, 500], [350, 580], [1130, 540], [1000, 120], [200, 120]]],
];

const open = async (browser, options, path = "/?season=winter") => {
  const ctx = await browser.newContext({ colorScheme: "dark", ...options });
  const page = await ctx.newPage();
  const errs = watchErrors(page);
  await page.goto(path);
  await floorIsLive(page);
  await countCrests(page);
  return { ctx, page, errs };
};
const floor = (page) => page.locator(".floor");
const press = (page, options, [x, y]) => (options.hasTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
/** The number of cells on the top of a wave: the accent at the strength that only they have. */
const crests = (page) => page.evaluate(() => window.__crests());
/** The largest such number since the page opened. The page counts, so a slow machine misses no wave. */
const mostCrests = (page) => page.evaluate(() => window.__most);
const countCrests = (page) =>
  page.evaluate(() => {
    window.__most = 0;
    window.__crests = () => {
      const c = document.querySelector(".floor canvas");
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] === 104) n++;
      return n;
    };
    const look = () => {
      window.__most = Math.max(window.__most, window.__crests());
      requestAnimationFrame(look);
    };
    look();
  });

for (const [name, options, places] of VIEWS) {
  test(`${name}: a press on a tile makes waves, no word gets a cell, and the water stops`, async ({ browser }) => {
    const { ctx, page, errs } = await open(browser, options);
    expect(await crests(page)).toBe(0);
    await expect(floor(page)).not.toHaveAttribute("data-water");
    for (const place of places.slice(0, 3)) await press(page, options, place);
    await expect(floor(page)).toHaveAttribute("data-water", "moving");
    await expect(floor(page)).toHaveAttribute("data-fed", "3");
    await expect.poll(() => mostCrests(page)).toBeGreaterThan(20);
    for (let n = 0; n < 4; n++) {
      expect((await wordsOnFloor(page)).filter((w) => w.tiles)).toEqual([]);
      await page.waitForTimeout(150);
    }
    // The snake runs to three fruits, and the water has 6 s after the last one.
    await expect(floor(page)).toHaveAttribute("data-water", "still", { timeout: 25000 });
    expect(await crests(page)).toBe(0);
    expect(errs).toEqual([]);
    await ctx.close();
  });
  test(`${name}: the key makes waves too`, async ({ browser }) => {
    const { ctx, page } = await open(browser, options);
    const key = page.getByRole("button", { name: "Feed the snake" });
    await (options.hasTouch ? key.tap() : key.press("Enter"));
    await expect(floor(page)).toHaveAttribute("data-water", "moving");
    await expect.poll(() => mostCrests(page)).toBeGreaterThan(5);
    await ctx.close();
  });
  test(`${name}: five fruits at once cost only a part of each frame`, async ({ browser, browserName }) => {
    const ctx = await browser.newContext({ colorScheme: "dark", ...options });
    const page = await ctx.newPage();
    await page.goto("/?season=winter");
    await floorIsLive(page);
    await page.evaluate(() => {
      // The work of the script in each frame, not the pace of a test machine without a GPU.
      window.__work = [];
      const ask = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (f) => ask((t) => {
        const from = performance.now();
        f(t);
        window.__work.push(performance.now() - from);
      });
    });
    await page.waitForTimeout(100);
    for (const place of places) await press(page, options, place);
    await page.evaluate(() => (window.__work.length = 0));
    await page.waitForTimeout(1500);
    const work = (await page.evaluate(() => window.__work)).sort((a, b) => a - b);
    expect(work.length).toBeGreaterThan(10);
    const middle = work[Math.floor(work.length / 2)];
    console.log(`${middle.toFixed(1)} ms, 95 percent ${work[Math.floor(work.length * 0.95)].toFixed(1)} ms, ${work.length} frames`);
    // WebKit on Linux draws the full page without a GPU, and that time is in the number too.
    expect(middle).toBeLessThan(browserName === "webkit" ? 50 : 16);
    await ctx.close();
  });
}

test("reduced motion: one light that goes out, and no wave", async ({ browser }) => {
  const { ctx, page, errs } = await open(browser, { ...PHONE, reducedMotion: "reduce" });
  const picture = () => page.evaluate(() => document.querySelector(".floor canvas").toDataURL());
  await page.touchscreen.tap(60, 650);
  const lit = await picture();
  await expect(floor(page)).toHaveAttribute("data-fed", "1");
  await expect(floor(page)).not.toHaveAttribute("data-water");
  expect(await crests(page)).toBe(0);
  await page.waitForTimeout(1700);
  const after = await picture();
  expect(after).not.toBe(lit);
  await page.waitForTimeout(500);
  expect(await picture()).toBe(after);
  expect(errs).toEqual([]);
  await ctx.close();
});

test("a visitor who turns motion off gets still water at once", async ({ browser }) => {
  const { ctx, page } = await open(browser, PHONE);
  await page.touchscreen.tap(60, 650);
  await expect.poll(() => mostCrests(page)).toBeGreaterThan(5);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(floor(page)).toHaveAttribute("data-water", "still");
  expect(await crests(page)).toBe(0);
  await ctx.close();
});

test("a window that changes its size gets still water, and the next fruit makes waves again", async ({ browser }) => {
  const { ctx, page, errs } = await open(browser, DESKTOP);
  await page.mouse.click(150, 500);
  await expect(floor(page)).toHaveAttribute("data-water", "moving");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(floor(page)).toHaveAttribute("data-water", "still");
  await page.mouse.click(60, 650);
  await expect(floor(page)).toHaveAttribute("data-water", "moving");
  expect(errs).toEqual([]);
  await ctx.close();
});

/** The file of the water, and the errors that the page itself makes. */
const WATER_FILE = /\/water\.[^/]*\.js/;
const openSlow = async (browser, options, answer) => {
  const ctx = await browser.newContext({ colorScheme: "dark", ...options });
  const page = await ctx.newPage();
  const seen = { files: 0, errs: [] };
  page.on("pageerror", (e) => seen.errs.push(String(e)));
  await page.route(WATER_FILE, (route) => {
    seen.files++;
    return answer(route);
  });
  await page.goto("/?season=winter");
  await floorIsLive(page);
  await countCrests(page);
  return { ctx, page, seen };
};

for (const [name, options, places] of VIEWS) {
  test(`${name}: the file of the water comes with the first press, and the first fruit waits for it`, async ({ browser }) => {
    let send;
    const gate = new Promise((done) => (send = done));
    const { ctx, page, seen } = await openSlow(browser, options, (route) => gate.then(() => route.continue()));
    await page.waitForTimeout(800);
    expect(seen.files).toBe(0);
    await press(page, options, places[0]);
    await expect(floor(page)).toHaveAttribute("data-fed", "1");
    await expect.poll(() => seen.files).toBe(1);
    await expect(floor(page)).not.toHaveAttribute("data-water");
    send();
    await expect(floor(page)).toHaveAttribute("data-water", "moving");
    await expect.poll(() => mostCrests(page)).toBeGreaterThan(5);
    await press(page, options, places[1]);
    await expect(floor(page)).toHaveAttribute("data-fed", "2");
    expect(seen).toEqual({ files: 1, errs: [] });
    await ctx.close();
  });
  test(`${name}: without the file of the water the snake still gets its fruit, and there is no error`, async ({ browser }) => {
    const { ctx, page, seen } = await openSlow(browser, options, (route) => route.abort());
    await press(page, options, places[0]);
    await expect.poll(() => seen.files).toBeGreaterThan(0);
    await expect(floor(page)).toHaveAttribute("data-fed", "1");
    await expect(floor(page)).toHaveAttribute("data-meals", /[1-9]/, { timeout: 15000 });
    await expect(floor(page)).not.toHaveAttribute("data-water");
    expect(await crests(page)).toBe(0);
    expect(seen.errs).toEqual([]);
    await ctx.close();
  });
}

test("the keyboard: the file of the water comes when the button gets the focus", async ({ browser }) => {
  const { ctx, page, seen } = await openSlow(browser, DESKTOP, (route) => route.continue());
  await page.getByRole("button", { name: "Feed the snake" }).focus();
  await expect.poll(() => seen.files).toBe(1);
  await page.keyboard.press("Enter");
  await expect(floor(page)).toHaveAttribute("data-water", "moving");
  await ctx.close();
});
