// The light of the season (--ray): it is in the first paint, it goes with the snake, and it
// answers a press. It runs in Chromium and in WebKit.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { floorIsLive, watchErrors } from "./helpers.js";

const palettes = JSON.parse(readFileSync("src/content/palettes.json", "utf8"));
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true };
const DESKTOP = { viewport: { width: 1280, height: 800 } };
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

const open = async (browser, options, path) => {
  const ctx = await browser.newContext(options);
  const page = await ctx.newPage();
  const errs = watchErrors(page);
  return { ctx, page, errs, go: () => page.goto(path) };
};
/** The part of the pixels of the first screen that has a color, 0 to 1. */
async function share(page, hex) {
  const { data, info } = await sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const [r, g, b] = rgb(hex);
  let n = 0;
  for (let i = 0; i < data.length; i += 3) if (Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b) < 24) n++;
  return n / (info.width * info.height);
}
/** The cells of the live floor in the color of the light, as a list of places. */
const lit = (page, hex) =>
  page.evaluate(([r, g, b]) => {
    const c = document.querySelector(".floor canvas");
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    const out = [];
    for (let i = 0; i < d.length; i += 4) if (d[i] === r && d[i + 1] === g && d[i + 2] === b && d[i + 3] === 255) out.push(i / 4);
    return out;
  }, rgb(hex));

test("the color is in the first paint: a page without a script has it", async ({ browser }) => {
  const { ctx, page, go } = await open(browser, { ...PHONE, javaScriptEnabled: false }, "/");
  await go();
  const part = await share(page, palettes.winter.dark.ray);
  expect(part).toBeGreaterThan(0.015);
  expect(part).toBeLessThan(0.05);
  await ctx.close();
});

for (const season of ["winter", "spring", "summer", "autumn"])
  for (const mode of ["dark", "light"])
    test(`${season} ${mode}: a small part of the first screen has the light, before and after the live floor starts`, async ({ browser }) => {
      const { ctx, page } = await open(browser, { ...PHONE, colorScheme: mode, reducedMotion: "reduce" });
      const { ray } = palettes[season][mode];
      // The still picture stays until the script of the floor comes.
      let release;
      const held = new Promise((r) => (release = r));
      await page.route(/\/floor\.[^/]*\.js/, async (route) => (await held, route.continue()));
      // The load event waits for the floor script when boot.js asks for it before that event. The
      // test holds this script, so it must not wait for the event.
      await page.goto(`/?season=${season}`, { waitUntil: "domcontentloaded" });
      await expect.poll(() => share(page, ray), { message: "the still picture is there" }).toBeGreaterThan(0.013);
      expect(await page.locator(".floor canvas").count()).toBe(0);
      const still = await share(page, ray);
      release();
      await floorIsLive(page);
      const live = await share(page, ray);
      for (const part of [still, live]) {
        expect(part).toBeGreaterThan(0.013);
        expect(part).toBeLessThan(0.05);
      }
      expect(Math.abs(still - live)).toBeLessThan(0.002);
      await ctx.close();
    });

// The scenes have the same light: enough to see it, and less than the first screen. The marks of a
// scene stay apart from it, because the light never has a meaning.
for (const [work, season] of [["kumodesu", "winter"], ["murmel", "winter"], ["kumodesu", "summer"], ["murmel", "summer"]])
  test(`${work} in ${season}: the light is on a small part of the scene`, async ({ browser }) => {
    const { ctx, page, go, errs } = await open(browser, { ...PHONE, colorScheme: "light", reducedMotion: "reduce" }, `/?season=${season}`);
    await go();
    // The canvas comes when the scene is near the view.
    await page.locator(`.wild-${work}`).evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    const scene = page.locator(`.wild-${work} canvas`).first();
    await expect(scene).toBeVisible();
    const cells = () => scene.evaluate((c, [r, g, b]) => {
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] === r && d[i + 1] === g && d[i + 2] === b && d[i + 3] === 255) n++;
      return n / (d.length / 4);
    }, rgb(palettes[season].light.ray));
    await expect.poll(cells).toBeGreaterThan(0.01);
    expect(await cells()).toBeLessThan(0.04);
    expect(errs).toEqual([]);
    await ctx.close();
  });

for (const [name, options] of [["phone", PHONE], ["desktop", DESKTOP]]) {
  test(`the light goes with the snake (${name})`, async ({ browser }) => {
    const { ctx, page, go, errs } = await open(browser, { ...options, colorScheme: "dark" }, "/?season=winter");
    await go();
    await floorIsLive(page);
    const { ray } = palettes.winter.dark;
    const before = new Set(await lit(page, ray));
    await expect.poll(async () => (await lit(page, ray)).filter((i) => !before.has(i)).length, { timeout: 8000 }).toBeGreaterThan(40);
    expect(errs).toEqual([]);
    await ctx.close();
  });
  test(`no old light stays on the floor when the snake goes on (${name})`, async ({ browser }) => {
    const { ctx, page, go } = await open(browser, { ...options, colorScheme: "dark" }, "/?season=winter");
    await go();
    await floorIsLive(page);
    // Some seconds of real moves, then a stop: the weather, the eyes and the snake stand still.
    await page.waitForTimeout(4000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForTimeout(200);
    const picture = () => page.evaluate(() => document.querySelector(".floor canvas").toDataURL());
    await page.evaluate(() => document.querySelector("[data-feed]").click());
    const { ray } = palettes.winter.dark;
    const drawn = await lit(page, ray);
    // A new season draws each cell again. Back in winter, the light must be where it was.
    const set = (season) => page.evaluate((s) => { document.documentElement.dataset.season = s; dispatchEvent(new Event("palette")); }, season);
    const old = await picture();
    await set("spring");
    expect(await picture()).not.toBe(old);
    await set("winter");
    expect(await lit(page, ray)).toEqual(drawn);
    await ctx.close();
  });
}

test("reduced motion: the light stands still until a visitor feeds the snake", async ({ browser }) => {
  const { ctx, page, go } = await open(browser, { ...PHONE, colorScheme: "dark", reducedMotion: "reduce" }, "/?season=autumn");
  await go();
  await floorIsLive(page);
  const { ray } = palettes.autumn.dark;
  const before = await lit(page, ray);
  await page.waitForTimeout(900);
  expect(await lit(page, ray)).toEqual(before);
  await page.getByRole("button", { name: "Feed the snake" }).click();
  expect(await lit(page, ray)).not.toEqual(before);
  await ctx.close();
});

test.describe("a press", () => {
  const band = (el) => { const s = getComputedStyle(el, "::after"); return { shown: s.display !== "none" && s.content !== "none", x: s.translate }; };
  for (const [name, sel] of [["a key", ".wild-kumodesu .key"]])
    test(`${name}: the shine waits while it is down, and goes over it when it is up`, async ({ browser }) => {
      const { ctx, page, go } = await open(browser, { ...DESKTOP, colorScheme: "dark" }, "/?season=winter");
      await go();
      const el = page.locator(sel).first();
      await el.scrollIntoViewIfNeeded();
      expect(await el.evaluate(band)).toEqual({ shown: true, x: "100%" });
      await el.hover();
      await page.mouse.down();
      expect((await el.evaluate(band)).x).toBe("-24px");
      // The browser tells when the band starts and ends its way, also when it draws few frames.
      await el.evaluate((e) => {
        window.way = [];
        for (const type of ["transitionrun", "transitionend"]) e.addEventListener(type, (ev) => { if (ev.pseudoElement === "::after" && ev.propertyName === "translate") window.way.push([type, ev.elapsedTime]); });
      });
      await page.mouse.up();
      await expect.poll(() => page.evaluate(() => window.way)).toEqual([["transitionrun", 0], ["transitionend", 0.42]]);
      expect((await el.evaluate(band)).x).toBe("100%");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);
      await ctx.close();
    });
  test("reduced motion: no shine goes over the button", async ({ browser }) => {
    const { ctx, page, go } = await open(browser, { ...PHONE, reducedMotion: "reduce" }, "/");
    await go();
    for (const sel of [".wild-kumodesu .key"]) expect((await page.locator(sel).first().evaluate(band)).shown).toBe(false);
    await ctx.close();
  });
});

test("the name is one time in the page for a screen reader, and more contrast takes its shade away", async ({ browser }) => {
  const { ctx, page, go } = await open(browser, PHONE, "/");
  await go();
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName("Tony Wong");
  const shade = () => page.locator("h1").evaluate((el) => getComputedStyle(el, "::before").display);
  expect(await shade()).not.toBe("none");
  await page.emulateMedia({ contrast: "more" });
  expect(await shade()).toBe("none");
  await ctx.close();
});
