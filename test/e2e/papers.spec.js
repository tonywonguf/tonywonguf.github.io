// The About section of the main page: 600 papers, a gator that grades them by hand or with a
// script, and a frog at the koi pond. It works with a finger, a mouse and the keyboard.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { watchErrors } from "./helpers.js";

const data = JSON.parse(readFileSync("src/content/papers.json", "utf8"));
const main = JSON.parse(readFileSync("src/variants/main.json", "utf8"));
const SIZES = [["phone", { width: 390, height: 844 }], ["desktop", { width: 1280, height: 800 }]];
const WAYS = ["finger", "mouse", "keyboard"];
const SLOW = { timeout: 20000 }; // a runner of the gate can be slow
test.describe.configure({ timeout: 90000 });

let errs;
test.beforeEach(({ page }) => { errs = watchErrors(page); });
test.afterEach(() => { expect(errs, "console errors").toEqual([]); });

const about = (page) => page.locator("#about");
const key = (page, name) => about(page).getByRole("button", { name, exact: true });
const line = (page) => about(page).locator("[data-line]");
const count = (page) => about(page).locator("[data-count]");
const frog = (page) => key(page, data.frog.label);
const pixels = (canvas) => canvas.evaluate((c) => c.toDataURL());

/** Opens the page at the section, when its script runs. */
async function open(page, url = "/") {
  await page.goto(url);
  await about(page).evaluate((e) => e.scrollIntoView({ block: "start", behavior: "instant" }));
  await expect(about(page).locator("[data-scene] canvas")).toHaveCount(1, SLOW);
}
async function press(way, button) {
  if (way === "finger") return button.tap();
  if (way === "mouse") return button.click();
  await button.focus();
  await button.press("Enter");
}

for (const [size, viewport] of SIZES)
  for (const way of WAYS)
    test.describe(`${size}, ${way}`, () => {
      test.use({ viewport, hasTouch: way === "finger" });

      test("one paper by hand, then the script grades all 600, then again", async ({ page }) => {
        await open(page);
        await expect(line(page)).toHaveText(data.first);
        await expect(key(page, data.run)).toBeHidden();
        // From the top of the section, because a press can scroll the page a little.
        const top = async (name) => Math.round((await key(page, name).boundingBox()).y - (await about(page).boundingBox()).y);
        const place = await top(data.one);
        await press(way, key(page, data.one));
        await expect(count(page)).toHaveText("1", SLOW);
        await expect(line(page)).toHaveText(`599 ${data.left}`);
        // A new key comes up from a few px below. Then the keys have the same place as before.
        await expect.poll(() => top(data.run)).toBe(place);
        await press(way, key(page, data.run));
        await expect(count(page)).toHaveText("600", SLOW);
        await expect(line(page)).toHaveText(data.done);
        await expect(key(page, data.one)).toBeHidden();
        await expect.poll(() => top(data.again)).toBe(place);
        // The pressed key is gone. The focus goes on to the next key, so Enter is sufficient.
        if (way === "keyboard") { await expect(key(page, data.again)).toBeFocused(); await page.keyboard.press("Enter"); }
        else await press(way, key(page, data.again));
        await expect(count(page)).toHaveText("0");
        await expect(line(page)).toHaveText(data.first);
        await expect(key(page, data.one)).toBeVisible();
      });

      test("the flag, the books and the sign say their facts", async ({ page }) => {
        await open(page);
        for (const { label, fact } of Object.values(data.things)) {
          await press(way, key(page, label));
          await expect(line(page)).toHaveText(fact);
        }
      });

      test("the frog puffs its throat", async ({ page }) => {
        await open(page);
        await expect(frog(page)).toHaveAccessibleDescription(data.frog.say.join(" "));
        const skin = about(page).locator(".frog canvas");
        await frog(page).scrollIntoViewIfNeeded();
        // At rest there are 4 pictures at most (breath and blink). A croak adds the sizes of the throat.
        await skin.evaluate((c) => {
          window.__seen = new Set();
          const look = () => { window.__seen.add(c.toDataURL()); requestAnimationFrame(look); };
          look();
        });
        await press(way, frog(page));
        await expect.poll(() => page.evaluate(() => window.__seen.size), SLOW).toBeGreaterThanOrEqual(5);
      });
    });

test.describe("the flag", () => {
  for (const [size, viewport] of SIZES)
    test(`${size}: its words are in the cloth, and they wave; the same words are there for a screen reader`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await open(page);
      await expect(key(page, data.things.flag.label)).toBeVisible();
      const flag = () => about(page).evaluate((s) => {
        const c = s.querySelector("[data-scene] canvas"), r = c.getBoundingClientRect(), f = s.querySelector(".flag").getBoundingClientRect(), k = c.width / r.width;
        return [...c.getContext("2d").getImageData((f.left - r.left) * k, (f.top - r.top) * k, f.width * k, f.height * k).data].join();
      });
      const first = await flag();
      await expect.poll(flag, SLOW).not.toBe(first);
      // The text of the button lies over the cloth, but nobody sees it.
      await expect(about(page).locator(".flag span")).toHaveCSS("opacity", "0");
    });
});

test.describe("a touch on the hill", () => {
  test.use({ viewport: SIZES[0][1], hasTouch: true });
  test("the paper under the finger is the one that the gator takes", async ({ page }) => {
    await open(page);
    const hill = about(page).locator("[data-scene] canvas");
    await hill.tap({ position: { x: 300, y: 250 } });
    await expect(count(page)).toHaveText("1", SLOW);
  });
  test("a finger that moves up over the hill or the pond scrolls the page", async ({ page }) => {
    await open(page);
    for (const sel of ["[data-scene] canvas", "[data-one]", ".flag", "[data-frog]", ".koi-stage"]) {
      const free = await about(page).locator(sel).first().evaluate((e) => {
        const ok = [];
        for (let n = e; n && n !== document.documentElement; n = n.parentElement) ok.push(getComputedStyle(n).touchAction);
        const move = new Event("touchmove", { bubbles: true, cancelable: true });
        e.dispatchEvent(move);
        return { ok, stopped: move.defaultPrevented };
      });
      expect(free.stopped, sel).toBe(false);
      for (const t of free.ok) expect(["auto", "pan-y", "manipulation"], sel).toContain(t);
    }
  });
});

test.describe("first look, with no script", () => {
  for (const [size, viewport] of SIZES)
    test(`${size}: the picture, all facts as text, the frog, and no key that does nothing`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport, javaScriptEnabled: false });
      const page = await ctx.newPage();
      await page.goto("/");
      const hill = about(page).locator(".papers-field [data-still] img");
      await hill.scrollIntoViewIfNeeded();
      await expect.poll(() => hill.evaluate((e) => e.complete && e.naturalWidth), SLOW).toBe(size === "phone" ? 216 : 460);
      for (const text of [...main.about, `${data.more} ${data.things.sign.fact}`]) await expect(about(page).getByText(text, { exact: true })).toBeVisible();
      await expect(about(page).getByText(data.frog.say[1], { exact: true })).toBeVisible();
      await expect(key(page, data.one)).toBeHidden();
      // The heading and the text have their own places.
      const [h, p] = [await page.locator("#about-h").boundingBox(), await about(page).getByText(main.about[0]).boundingBox()];
      expect(p.y).toBeGreaterThanOrEqual(h.y + h.height);
      await ctx.close();
    });
});

test.describe("reduced motion", () => {
  for (const [size, viewport] of SIZES)
    test.describe(size, () => {
      test.use({ viewport, contextOptions: { reducedMotion: "reduce" } });
      test("each press shows its result in the same script turn, and nothing moves alone", async ({ page }) => {
        await open(page);
        const canvas = about(page).locator("[data-scene] canvas");
        const got = await about(page).evaluate((s) => {
          const out = [], n = s.querySelector("[data-count]");
          for (const k of ["one", "run", "again"]) { s.querySelector(`[data-${k}]`).click(); out.push(n.textContent); }
          return out;
        });
        expect(got).toEqual(["1", "600", "0"]);
        const still = await pixels(canvas);
        await page.waitForTimeout(700);
        expect(await pixels(canvas)).toBe(still);
        const skin = about(page).locator(".frog canvas"), rest = await pixels(skin);
        await frog(page).click();
        const full = await pixels(skin);
        expect(full).not.toBe(rest);
        await page.waitForTimeout(400);
        expect(await pixels(skin)).toBe(full);
        await frog(page).click();
        expect(await pixels(skin)).toBe(rest);
      });
    });
});

test.describe("the section holds its places", () => {
  for (const [size, viewport] of [["small phone", { width: 320, height: 640 }], ...SIZES, ["narrow desktop", { width: 1216, height: 800 }]])
    test.describe(size, () => {
      test.use({ viewport });
      test("each text is in its box and on the screen, also the longest answer", async ({ page }) => {
        await open(page);
        const wrong = () => about(page).evaluate((s) => {
          const bad = [], box = (e) => e.getBoundingClientRect();
          const hits = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
          for (const e of s.querySelectorAll("h2, .thing, .fact, .key:not([hidden]), .yap, .koi-line")) {
            const r = box(e), t = document.createRange();
            t.selectNodeContents(e);
            // A font box can be a little higher than a tight line of a heading.
            const w = t.getBoundingClientRect(), air = parseFloat(getComputedStyle(e).fontSize) * 0.2;
            if (r.left < 0 || r.right > document.documentElement.clientWidth) bad.push(`${e.className || e.tagName} leaves the screen`);
            if (w.width && (w.left < r.left - 1 || w.right > r.right + 1 || w.top < r.top - air || w.bottom > r.bottom + air)) bad.push(`${e.className || e.tagName} is too small for its text`);
          }
          const line = s.querySelector(".fact"), t = document.createRange();
          t.selectNodeContents(line);
          for (const sel of [".ctl", ".books", ".yap", ".frog button"]) if (line.textContent && hits(t.getBoundingClientRect(), box(s.querySelector(sel)))) bad.push(`the words touch ${sel}`);
          for (const [a, b] of [[".yap", ".ctl"], [".yap", ".books"], [".yap", ".koi-line"], ["h2", ".flag"]]) if (hits(box(s.querySelector(a)), box(s.querySelector(b)))) bad.push(`${a} touches ${b}`);
          return bad;
        });
        expect(await wrong()).toEqual([]);
        for (const { label } of Object.values(data.things)) {
          await key(page, label).click();
          expect(await wrong(), label).toEqual([]);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      });
      test("each thing to touch is 44 px or more", async ({ page }) => {
        test.skip(size === "small phone", "The books are three lines of the same thing there; the keys are tested below.");
        await open(page);
        for (const b of await about(page).getByRole("button").all()) {
          const r = await b.boundingBox();
          expect(Math.min(r.width, r.height), await b.textContent()).toBeGreaterThanOrEqual(44);
        }
      });
    });

  test("a desktop of 1280 by 800 shows the full section, and all stand on one ground line", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page);
    const r = await about(page).evaluate((s) => {
      const b = (q) => { const { top, bottom, left, right } = s.querySelector(q).getBoundingClientRect(); return { top, bottom, left, right }; };
      return { all: s.getBoundingClientRect().height, h: b("h2"), top: s.getBoundingClientRect().top, keys: b(".ctl"), books: b(".books"), pond: b(".koi-stage"), last: b(".koi-line") };
    });
    expect(r.all).toBeLessThanOrEqual(800);
    expect(r.h.top - r.top).toBeGreaterThanOrEqual(32);
    expect(r.last.bottom - r.top).toBeLessThanOrEqual(800);
    expect(Math.abs(r.keys.bottom - r.books.bottom)).toBeLessThanOrEqual(12);
    expect(r.pond.top).toBeLessThan(r.keys.bottom);
    expect(r.pond.bottom).toBeGreaterThan(r.keys.bottom);
  });

  for (const width of [320, 360, 390, 430, 700])
    test(`${width} px: the section has its real height before the browser draws it`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/");
      const height = () => about(page).evaluate((e) => e.getBoundingClientRect().height);
      const before = await height();
      await about(page).evaluate((e) => { e.style.contentVisibility = "visible"; });
      expect(Math.abs((await height()) - before)).toBeLessThanOrEqual(1.5);
    });

  for (const [size, viewport] of SIZES)
    test(`${size}: no layout shift while it loads and plays`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.addInitScript(() => {
        // A key that takes the place of another one right after a press is the answer, not a shift.
        window.__shift = [];
        if (PerformanceObserver.supportedEntryTypes?.includes("layout-shift"))
          new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__shift.push({ v: e.value, at: (e.sources ?? []).map((s) => (s.node?.nodeType === 3 ? s.node.parentElement : s.node)?.className || s.node?.nodeName) }); }).observe({ type: "layout-shift", buffered: true });
      });
      await open(page);
      const height = () => about(page).evaluate((e) => Math.round(e.getBoundingClientRect().height));
      const before = await height();
      await key(page, data.one).click();
      await expect(count(page)).toHaveText("1", SLOW);
      await key(page, data.run).click();
      await expect(line(page)).toHaveText(data.done, SLOW);
      expect(await height()).toBe(before);
      const shifts = await page.evaluate(() => window.__shift);
      expect(shifts.reduce((a, s) => a + s.v, 0), JSON.stringify(shifts)).toBeLessThan(0.01);
    });
});

test("a press gets its answer in less than 100 ms of script", async ({ page }) => {
  await open(page);
  const ms = await about(page).evaluate((s) => {
    const out = [];
    for (const q of ["[data-one]", "[data-frog]", ".flag", "[data-run]"]) { const t = performance.now(); s.querySelector(q).click(); out.push(performance.now() - t); }
    return out;
  });
  for (const t of ms) expect(t).toBeLessThan(100);
});

test("the script ends its work when only the keys are in view", async ({ page }) => {
  await page.setViewportSize(SIZES[0][1]);
  await open(page);
  await key(page, data.one).click();
  await expect(count(page)).toHaveText("1", SLOW);
  await key(page, data.run).evaluate((b) => b.scrollIntoView({ block: "start", behavior: "instant" }));
  await expect.poll(() => about(page).locator("[data-scene]").evaluate((e) => e.getBoundingClientRect().bottom)).toBeLessThan(0);
  await key(page, data.run).evaluate((b) => b.click());
  await expect(line(page)).toHaveText(data.done, SLOW);
});

test("a press while the script still loads is not lost", async ({ page }) => {
  let go;
  const gate = new Promise((r) => (go = r));
  await page.route(/papers\.[^/]*\.js$/, async (r) => { await gate; await r.continue(); });
  await page.goto("/");
  const asked = page.waitForRequest(/papers\.[^/]*\.js$/);
  await about(page).scrollIntoViewIfNeeded();
  await asked;
  await key(page, data.one).click();
  go();
  await expect(count(page)).toHaveText("1", SLOW);
});

test("the pond of the main page follows the light and the season", async ({ page }) => {
  await open(page, "/?gl=1");
  const fig = page.locator("figure[data-koi-slot]");
  await expect(fig).toHaveClass(/has-pond/, SLOW);
  await expect(fig.locator("figcaption")).toHaveText("This koi grows from my GitHub activity.");
  await expect(fig.locator(".koi-stage canvas")).toHaveAttribute("role", "img");
  const skin = about(page).locator(".frog canvas"), tone = () => skin.evaluate((c) => c.getContext("2d").getImageData(23, 20, 1, 1).data.join());
  const before = await tone();
  await page.locator(".mode").click();
  await expect.poll(tone).not.toBe(before);
});
