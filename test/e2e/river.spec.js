// The river: a kingfisher that gets the nearest fish (miltoast), and a beaver that tests each fix
// (harness-loop). Both work with a finger, a mouse and the keyboard.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { SEEDS, createDam, trial } from "../../src/lib/river/dam.js";
import { RIVER } from "../../src/lib/river/layout.js";
import { verdict as inWords } from "../../src/lib/river/words.js";
import { watchErrors } from "./helpers.js";

const text = JSON.parse(readFileSync("src/content/river.json", "utf8"));
/** The verdicts of the first n presses of one button, by the rule of harness-loop. */
const verdicts = (kind, n) => {
  const d = createDam(RIVER.wide);
  return Array.from({ length: n }, () => { const { word, why } = inWords(trial(d, kind)); return `${word} ${why}`; });
};
const SIZES = [["phone", { width: 390, height: 844 }], ["desktop", { width: 1280, height: 800 }]];
const WAYS = ["finger", "mouse", "keyboard"];
const KINDS = Object.keys(SEEDS);
const SLOW = { timeout: 20000 }; // a runner of the gate can be slow
test.describe.configure({ timeout: 90000 });

let errs;
test.beforeEach(({ page }) => { errs = watchErrors(page); });
test.afterEach(() => { expect(errs, "console errors").toEqual([]); });

const river = (page) => page.locator("[data-river]");
const pool = (page) => page.getByRole("button", { name: /Dive into the water/ });
const send = (page, kind) => river(page).getByRole("button", { name: text.send[kind] });
const result = (page) => river(page).locator("[data-verdict]");
const found = (page) => river(page).locator("[data-found]");
const said = (page) => river(page).locator("[data-say]");
const middle = (loc) => loc.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));

async function open(page, at = (p) => river(p).locator("[data-cases]"), url = "/") {
  await page.goto(url);
  await middle(at(page));
  await expect(river(page).locator("canvas")).toHaveCount(1, SLOW);
}
/** Presses a button as a person does it: with a finger, a mouse or the keyboard. */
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

      test("the beaver: a real fix stays, and a lucky one is thrown out", async ({ page }) => {
        await open(page);
        for (const kind of ["lucky", "real"]) {
          await press(way, send(page, kind));
          // The scene can send one real fix by itself, so the first or the second one can show.
          await expect(result(page)).toHaveText(new RegExp(verdicts(kind, 2).map((t) => t.replace(/[.,]/g, "\\$&")).join("|")), SLOW);
        }
      });

      test("the bird: it dives, and the page says how long the search took", async ({ page }) => {
        await open(page, pool);
        await press(way, pool(page));
        await expect(found(page)).toHaveText(/^2,000 compared in \d+\.\d\d ms$/, SLOW);
        if (way === "keyboard") await expect(said(page)).toHaveText(/^20 fish caught/);
      });
    });

test.describe("each button", () => {
  test.use({ viewport: SIZES[0][1] });
  test("two presses in a row: both results come, one after the other", async ({ page }) => {
    await open(page);
    await send(page, "lucky").click();
    await send(page, "lucky").click();
    const [a, b] = verdicts("lucky", 2);
    await expect(result(page)).toHaveText(a, SLOW);
    await expect(result(page)).toHaveText(b, SLOW);
  });
  test("the arrow keys move the ring", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, pool);
    await expect(found(page)).not.toBeEmpty(SLOW);
    const shot = () => river(page).locator("canvas").evaluate((c) => c.toDataURL());
    await pool(page).focus();
    const seen = new Set([await shot()]);
    for (const key of ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowRight", "ArrowDown", "ArrowDown"]) { await page.keyboard.press(key); seen.add(await shot()); }
    expect(seen.size).toBeGreaterThan(5);
  });
});

test.describe("one view of a phone", () => {
  test.use({ viewport: SIZES[0][1] });
  test("the text, both buttons, the beaver and the bars are in it, and the buttons are in one row", async ({ page }) => {
    await open(page);
    const got = await river(page).evaluate((r) => {
      const c = r.querySelector("canvas").getBoundingClientRect(), cell = c.width / r.querySelector("canvas").width;
      const keys = [...r.querySelectorAll("[data-send]")].map((e) => e.getBoundingClientRect());
      return { cell, top: c.top, title: r.querySelectorAll("h3")[1].getBoundingClientRect().top, keys: keys.map((k) => [k.top, k.bottom, k.left, k.right]) };
    });
    const [[t0, b0, , r0], [t1, , l1]] = got.keys;
    expect(t1).toBe(t0);
    expect(l1).toBeGreaterThan(r0);
    expect(b0 - t0).toBeGreaterThanOrEqual(44);
    const L = RIVER.narrow, bars = got.top + (L.sticks[1] - 12) * got.cell, dam = got.top + L.bed * got.cell;
    expect(bars).toBeGreaterThan(b0);
    expect(dam - got.title).toBeLessThan(844);
  });
});

test.describe("first look, with no script", () => {
  for (const [size, viewport] of SIZES)
    test(`${size}: what each project is, its link, the picture, and no control that does nothing`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport, javaScriptEnabled: false });
      const page = await ctx.newPage();
      await page.goto("/");
      const s = river(page);
      await s.scrollIntoViewIfNeeded();
      for (const name of ["miltoast", "harness-loop"]) {
        await expect(s.getByRole("link", { name })).toHaveAttribute("href", `https://github.com/tonywonguf/${name}`);
        await expect(s.getByText(text[name].what)).toBeVisible();
        await expect(s.getByText(text[name].line)).toBeVisible();
      }
      await expect(s.getByText(text.cases)).toBeVisible();
      await middle(s.locator(".wild-scene > [data-still]"));
      await expect.poll(() => s.locator(".wild-scene > [data-still] img").evaluate((e) => e.complete && e.naturalWidth), SLOW).toBe(size === "phone" ? 216 : 460);
      await expect(s.getByRole("button")).toHaveCount(0);
      await ctx.close();
    });
});

test.describe("reduced motion", () => {
  for (const [size, viewport] of SIZES)
    test.describe(size, () => {
      test.use({ viewport, contextOptions: { reducedMotion: "reduce" } });
      test("each button gives its result at once", async ({ page }) => {
        await open(page);
        for (const kind of KINDS)
          for (const want of verdicts(kind, 3)) {
            // One script turn: the press and the look at the result, with no frame between them.
            expect(await send(page, kind).evaluate((b) => { b.click(); return b.closest("[data-river]").querySelector("[data-verdict]").textContent; })).toBe(want);
          }
      });
      test("the catch shows at once, and nothing moves by itself", async ({ page }) => {
        await open(page, pool);
        await expect(found(page)).not.toBeEmpty(SLOW);
        const shot = () => river(page).locator("canvas").evaluate((c) => c.toDataURL());
        const still = await shot();
        await page.waitForTimeout(900);
        expect(await shot()).toBe(still);
        const now = await pool(page).evaluate((b) => { b.click(); return b.closest("[data-river]").querySelector("canvas").toDataURL(); });
        expect(now).not.toBe(still);
        await page.waitForTimeout(700);
        expect(await shot()).toBe(now);
      });
    });
});

test.describe("the page stays steady and free", () => {
  for (const [size, viewport] of SIZES)
    test.describe(size, () => {
      test.use({ viewport });
      test("no layout shift from the first paint to the last result", async ({ page }) => {
        await page.addInitScript(() => {
          window.__shift = [];
          if (!PerformanceObserver.supportedEntryTypes?.includes("layout-shift")) return;
          new PerformanceObserver((l) => {
            const inRiver = (n) => (n?.nodeType === 3 ? n.parentElement : n)?.closest?.("[data-river]");
            for (const e of l.getEntries()) window.__shift.push({ v: e.value, river: (e.sources ?? []).every((s) => inRiver(s.node)), at: (e.sources ?? []).map((s) => s.node?.nodeName) });
          }).observe({ type: "layout-shift", buffered: true });
        });
        await open(page);
        const place = () => river(page).evaluate((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.top + scrollY), Math.round(r.height)]; });
        const before = await place();
        await send(page, "lucky").click();
        await expect(result(page)).toHaveText(verdicts("lucky", 1)[0], SLOW);
        await page.waitForTimeout(500);
        expect(await place()).toEqual(before);
        const shifts = await page.evaluate(() => window.__shift);
        expect(shifts.reduce((a, s) => a + s.v, 0), JSON.stringify(shifts)).toBeLessThan(0.01);
      });
      test("a press gets its answer in less than 100 ms of script", async ({ page }) => {
        await open(page, pool);
        await expect(found(page)).not.toBeEmpty(SLOW);
        // The press and the next drawn frame. The pool searches some times in a row to measure its time.
        const cost = (b) => {
          const c = b.closest("[data-river]").querySelector("canvas"), was = c.toDataURL();
          const t0 = performance.now();
          b.click();
          const ms = performance.now() - t0;
          return new Promise((done) => { let n = 0; const look = () => (c.toDataURL() !== was || ++n > 30 ? done({ ms, frames: n }) : requestAnimationFrame(look)); requestAnimationFrame(look); });
        };
        for (const b of [pool(page), send(page, "real")]) {
          const got = await b.evaluate(cost);
          expect(got.ms).toBeLessThan(100);
          expect(got.frames).toBeLessThan(10);
        }
      });
    });

  test.describe("a finger", () => {
    test.use({ viewport: SIZES[0][1], hasTouch: true });
    test("that moves up over the water, the river or a button scrolls the page", async ({ page, browserName }) => {
      await open(page, pool);
      const lets = await river(page).evaluate((r) => [...r.querySelectorAll("*")].filter((x) => !/auto|manipulation|pan-y/.test(getComputedStyle(x).touchAction)).map((x) => x.outerHTML.slice(0, 80)));
      expect(lets).toEqual([]);
      // A browser that has no touch gestures for tests: the rules of the page must let it scroll.
      if (browserName !== "chromium") return;
      const cdp = await page.context().newCDPSession(page);
      for (const part of [pool(page), send(page, "real"), river(page).locator("[data-cases]")]) {
        await middle(part);
        const box = await part.boundingBox(), y0 = await page.evaluate(() => scrollY);
        const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height / 2);
        const touch = (type, to) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: to }] });
        await touch("touchStart", y);
        for (let i = 1; i <= 13; i++) await touch("touchMove", y - 20 * i);
        await touch("touchEnd");
        await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(y0 + 150);
      }
    });
  });
});

test.describe("all text is inside its box, and none is over another", () => {
  for (const width of [320, 390, 768, 1216, 1280])
    test(`${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await open(page);
      await expect(found(page)).not.toBeEmpty(SLOW);
      for (const kind of KINDS)
        for (let i = 0; i < 3; i++) {
          await send(page, kind).evaluate((b) => b.click());
          const boxes = await river(page).evaluate((root) => {
            const out = [];
            const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            while (walk.nextNode()) {
              const n = walk.currentNode, e = n.parentElement;
              if (!n.data.trim() || e.closest("[data-say], noscript, style") || !e.checkVisibility({ visibilityProperty: true })) continue;
              const r = document.createRange();
              r.selectNodeContents(n);
              const q = r.getBoundingClientRect(), own = e.closest("button, p, a, span");
              const b = own.matches("button") ? own.getBoundingClientRect() : q, o = own.getBoundingClientRect();
              out.push({ text: n.data.trim().slice(0, 30), own: own.textContent, l: b.left, r: b.right, t: b.top, b: b.bottom, out: q.left < o.left - 1.5 || q.right > o.right + 1.5 });
            }
            return out;
          });
          expect(boxes.filter((q) => q.out || q.l < -0.5 || q.r > width + 0.5)).toEqual([]);
          for (const [k, a] of boxes.entries())
            for (const b of boxes.slice(k + 1)) {
              if (a.own === b.own) continue;
              const over = Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1;
              expect(over, `${a.text} and ${b.text}`).toBe(false);
            }
        }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    });
});
