// The top bar: a branch with a sign for each section. It works with a finger, a mouse and the
// keyboard, it stays while the page goes by, and it shows the section of the screen.
import { test, expect } from "@playwright/test";
import { SECTIONS } from "../../src/lib/bar.js";
import { watchErrors } from "./helpers.js";

const SIZES = [["small phone", { width: 320, height: 640 }], ["phone", { width: 390, height: 844 }], ["desktop", { width: 1280, height: 800 }], ["wide desktop", { width: 1920, height: 1080 }]];
const SLOW = { timeout: 20000 }; // a runner of the gate can be slow
const LIT = '.top nav [aria-current="location"]';
test.describe.configure({ timeout: 90000 });

let errs;
test.beforeEach(({ page }) => { errs = watchErrors(page); });
test.afterEach(() => { expect(errs, "console errors").toEqual([]); });

const sign = (page, name) => page.locator(".top nav").getByRole("link", { name, exact: true });
const go = (page, sel, off = 0) => page.evaluate(([s, o]) => scrollTo({ top: document.querySelector(s).getBoundingClientRect().top + scrollY + o, behavior: "instant" }), [sel, off]);

for (const [size, viewport] of SIZES)
  test.describe(size, () => {
    test.use({ viewport });

    for (const way of size.includes("phone") ? ["finger", "keyboard"] : ["mouse", "keyboard"])
      test.describe(way, () => {
        test.use({ hasTouch: way === "finger" });
        test("each sign takes the visitor to its section, with the heading below the bar", async ({ page }) => {
          await page.goto("/");
          await expect(page.locator(LIT)).toHaveCount(0);
          for (const [id, name] of SECTIONS) {
            if (way === "finger") await sign(page, name).tap();
            else if (way === "mouse") await sign(page, name).click();
            else { await sign(page, name).focus(); await page.keyboard.press("Enter"); }
            await expect(page.locator(LIT)).toHaveText(name, SLOW);
            await expect(page).toHaveURL(new RegExp(`#${id}$`));
            // The page can still scroll to its place. Then no sign covers the heading.
            const free = () => page.evaluate((id) => {
              const h = document.querySelector(`#${id} h2`), r = document.createRange();
              r.selectNodeContents(h);
              const w = r.getBoundingClientRect();
              const signs = [...document.querySelectorAll(".sign-hung > span")].map((e) => e.getBoundingClientRect());
              return w.top >= 0 && w.bottom <= innerHeight && signs.every((s) => s.left >= w.right || s.right <= w.left || s.bottom <= w.top || s.top >= w.bottom);
            }, id);
            await expect.poll(free, { ...SLOW, message: name }).toBe(true);
            // The next jump starts when the page is at rest: Chromium can lose a jump that starts during another one.
            await page.evaluate(() => new Promise((done) => { let y = scrollY, n = 0; const look = () => { n = scrollY === y ? n + 1 : 0; y = scrollY; n > 12 ? done() : requestAnimationFrame(look); }; look(); }));
          }
        });
      });

    test("the signs are on the screen in one row, each with 44 px for a finger, and none covers another one", async ({ page }) => {
      await page.goto("/");
      for (const at of [null, ...SECTIONS.map(([id]) => id)]) {
        if (at) { await go(page, `#${at}`); await expect(page.locator(LIT)).toHaveCount(1); }
        const bad = await page.evaluate(() => {
          const out = [], all = [...document.querySelectorAll(".sign-hung")], box = (e) => e.getBoundingClientRect();
          for (const [i, e] of all.entries()) {
            const r = box(e), s = box(e.firstElementChild), name = e.textContent.trim() || "mode", next = all[i + 1] && box(all[i + 1]);
            if (r.height < 43.9 || r.width < 43.9) out.push(`${name}: ${r.width} by ${r.height}`);
            if (r.left < 0 || r.right > document.documentElement.clientWidth || r.top < 0) out.push(`${name} leaves the screen`);
            if (next && (next.left < r.right - 0.5 || Math.abs(next.top - r.top) > 0.5)) out.push(`${name} touches the next sign`);
            for (const [x, y] of [[r.left + r.width / 2, r.top + 2], [s.left + s.width / 2, s.bottom - 3]]) if (!e.contains(document.elementFromPoint(x, y))) out.push(`${name} is covered at ${x}, ${y}`);
          }
          return out;
        });
        expect(bad, at ?? "first screen").toEqual([]);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    });

    test("the current sign follows the scroll, hangs lower and is lit", async ({ page }) => {
      await page.goto("/");
      const look = (name) => sign(page, name).locator("span").evaluate((e) => ({ y: Math.round(e.getBoundingClientRect().top), back: getComputedStyle(e).backgroundColor }));
      const rest = await look("Work");
      for (const [id, name] of SECTIONS) {
        await go(page, `#${id}`);
        await expect(page.locator(LIT)).toHaveText(name);
        // It falls one cell too far. Then it hangs still, 3 cells lower.
        const cell = viewport.width < 600 ? 2 : 3;
        await expect.poll(async () => (await look(name)).y - rest.y).toBe(3 * cell);
        expect((await look(name)).back).not.toBe(rest.back);
        for (const { back } of [rest, await look(name)]) expect(back).toMatch(/^rgb\(/); // solid
        for (const [, other] of SECTIONS.filter((s) => s[1] !== name)) await expect.poll(() => look(other)).toEqual(rest);
      }
      await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
      await expect(page.locator(LIT)).toHaveCount(0);
    });
  });

test("the bar is at the upper edge in each frame of a fling of 6000 px/s, and the right sign is lit after it", async ({ page }) => {
  await page.setViewportSize(SIZES[1][1]);
  await page.goto("/");
  const got = await page.evaluate(() => new Promise((done) => {
    const top = document.querySelector(".top"), out = [], from = performance.now(), end = document.documentElement.scrollHeight - innerHeight;
    const step = (now) => {
      scrollTo({ top: Math.min(end, ((now - from) / 1000) * 6000), behavior: "instant" });
      out.push(Math.round(top.getBoundingClientRect().top));
      if (scrollY < end - 2) requestAnimationFrame(step);
      else done({ out, signs: getComputedStyle(top).backdropFilter ?? "none" });
    };
    requestAnimationFrame(step);
  }));
  expect(got.out.length).toBeGreaterThan(5);
  expect(new Set(got.out)).toEqual(new Set([0]));
  expect(got.signs).toBe("none");
  await expect(page.locator(LIT)).toHaveText("Contact");
});

test("with no script the signs have their colors, and they work", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: SIZES[1][1], javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto("/");
  await expect(page.locator(".wood i").first()).toHaveCSS("background-color", /rgb/);
  expect(await page.locator(".wood i").evaluateAll((els) => els.every((e) => getComputedStyle(e).backgroundColor !== "rgba(0, 0, 0, 0)"))).toBe(true);
  await sign(page, "Contact").click();
  await expect(page.locator("#contact h2")).toBeInViewport({ ratio: 1, ...SLOW });
  await ctx.close();
});

test("the focus is easy to see on each sign", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab"); // the skip link
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Tab");
    const ring = await page.evaluate(() => { const e = document.activeElement; const { outlineStyle, outlineWidth } = getComputedStyle(e.firstElementChild); return [e.matches(".sign-hung"), outlineStyle, parseFloat(outlineWidth)]; });
    expect(ring).toEqual([true, "solid", 2]);
  }
});

test("a case study opens over the bar", async ({ page }) => {
  await page.setViewportSize(SIZES[1][1]);
  await page.goto("/");
  await go(page, ".wild-murmel", -200);
  await page.locator(".wild-murmel .wild-name").click();
  await expect(page.locator("#case-murmel .x")).toBeInViewport({ ratio: 1, ...SLOW });
  await expect.poll(() => page.evaluate(() => { const r = document.querySelector(".mode").getBoundingClientRect(); return Boolean(document.elementFromPoint(r.x + 20, r.y + 20)?.closest("#case-murmel")); }), SLOW).toBe(true);
});

test("the pixel letters are there, as text, in whole cells", async ({ page }) => {
  for (const [, viewport] of SIZES) {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    const got = await page.evaluate(async () => {
      await Promise.all([400, 700].map((w) => document.fonts.load(`${w} 20px "Place Pixel"`)));
      const out = [];
      for (const e of document.querySelectorAll(".sign-hung > span, .key, .bub p, .acts button, .thing span, .yap span")) {
        const s = getComputedStyle(e);
        if (!s.fontFamily.includes("Place Pixel")) out.push(`${e.textContent}: ${s.fontFamily}`);
        // The em is 10 cells, and a cell is 2 or 3 px (1.5 px in the pictures of the smallest phones).
        if (![15, 20, 30, 40, 60].includes(parseFloat(s.fontSize))) out.push(`${e.textContent}: ${s.fontSize}`);
      }
      return { out, ready: document.fonts.check('700 20px "Place Pixel"') };
    });
    expect(got).toEqual({ out: [], ready: true });
  }
});

test("the first screen loads the bold letters, and the thin ones come with the scenes", async ({ page }) => {
  await page.setViewportSize(SIZES[1][1]);
  const fonts = [];
  page.on("request", (r) => /pixel-\d+/.test(r.url()) && fonts.push(r.url().match(/pixel-\d+/)[0]));
  await page.goto("/");
  await page.waitForTimeout(800);
  expect([...new Set(fonts)]).toEqual(["pixel-700"]);
  await page.mouse.move(20, 20);
  await go(page, ".wild-murmel", -100);
  await expect.poll(() => fonts.includes("pixel-400"), SLOW).toBe(true);
});
