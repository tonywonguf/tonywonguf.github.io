// The place behind the page and how it moves: the layers follow the scenes, water and words stay
// apart, the lake at the end answers, and a case study and the resume open from their source.
import { test, expect } from "@playwright/test";
import { KEEP_CLEAR } from "../../src/lib/motion/air.js";
import { floorIsLive, watchErrors } from "./helpers.js";

const SIZES = [["phone", { width: 390, height: 844 }], ["desktop", { width: 1280, height: 800 }]];
const WAYS = ["finger", "mouse", "keyboard"];
const SLOW = { timeout: 20000 }; // a runner of the gate can be slow
test.describe.configure({ timeout: 90000 });

let errs;
test.beforeEach(({ page }) => { errs = watchErrors(page); });
test.afterEach(() => { expect(errs, "console errors").toEqual([]); });

const lake = (page) => page.locator("[data-end]");
const picture = (page) => lake(page).locator("canvas");
const pixels = (canvas) => canvas.evaluate((c) => c.toDataURL());
const mail = (page) => lake(page).getByRole("link", { name: "Email" });
async function press(way, button) {
  if (way === "finger") return button.tap();
  if (way === "mouse") return button.click();
  await button.focus();
  await button.press("Enter");
}
/** Opens the page and gives the first input, so that motion.js runs. */
async function open(page, url = "/") {
  await page.goto(url);
  await page.evaluate(() => scrollTo({ top: 200, behavior: "instant" }));
  await expect(page.locator("dialog.stage")).toHaveCount(3, SLOW);
}
async function toLake(page, url = "/") {
  await page.goto(url);
  await page.evaluate(() => scrollTo({ top: 1e6, behavior: "instant" }));
  await expect(picture(page)).toHaveCount(1, SLOW);
  await page.evaluate(() => scrollTo({ top: 1e6, behavior: "instant" }));
}

/** Boxes on the page, with each section laid out, as in a full scroll. */
const boxes = (page, list) =>
  page.evaluate((list) => {
    for (const e of document.querySelectorAll(".papers")) e.style.contentVisibility = "visible";
    return list.map((sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetWidth).map((e) => {
      const r = e.getBoundingClientRect();
      return { sel, l: r.left, r: r.right, t: r.top + scrollY, b: r.bottom + scrollY };
    }));
  }, list);

test.describe("the layers follow the scenes", () => {
  for (const width of [320, 360, 390, 430, 700, 1000, 1215, 1280, 1920])
    test(`${width} px: water ends in water, no fall behind a control, no torn edge behind a heading`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/");
      const [falls, keys, heads, [pool], [ledge], [shore], [deep], [end], [field]] = await boxes(page, [".water", ".key, .btn, .thing, .river-text a, .end-text p, .wild-side p", ".river-text h3, #about-h, #contact-h", "[data-pool]", "[data-piece=ledge]", "[data-piece=shore]", "[data-piece=deep]", "#contact", ".papers-field"]);
      for (const f of falls) for (const k of keys) expect(f.l < k.r && f.r > k.l && f.t < k.b && f.b > k.t, `${JSON.stringify(f)} and ${JSON.stringify(k)}`).toBe(false);
      const c = width < 600 ? 2 : 3, wide = width >= 1216;
      // The torn edge of a layer is in its last 6 cells (narrow shore) to 21 cells.
      const [first, , about, contact] = heads;
      if (!wide) {
        expect(ledge.b - 9 * c).toBeLessThan(first.t + 16);
        expect(shore.b).toBeLessThan(about.t + 4);
      }
      expect(deep.b - 5 * c).toBeLessThan(contact.t);
      expect(Math.abs(deep.b - end.t - (wide ? 40 : 16) * c)).toBeLessThan(2);
      expect(Math.abs(deep.t - field.t - (wide ? 34 : 26) * c)).toBeLessThan(2);
      // The first fall ends in the pool of the kingfisher or at its lip.
      expect(Math.abs(falls[0].b - pool.t - 7 * c)).toBeLessThan(3);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    });

  test("each piece is as long as its place needs", async ({ page }) => {
    for (const width of [320, 390, 599, 600, 1215]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/");
      await boxes(page, []);
      const over = await page.evaluate(() => [...document.querySelectorAll(".fit")].map((e) => e.offsetHeight - e.querySelector("picture").offsetHeight));
      for (const px of over) expect(px).toBeLessThanOrEqual(0);
    }
  });
});

for (const [size, viewport] of SIZES)
  test.describe(size, () => {
    test.use({ viewport, hasTouch: size === "phone" });

    test("a fling of 6000 px/s: each word is there when it stops, also over the monitor", async ({ page }) => {
      await open(page);
      const high = await page.evaluate(() => document.documentElement.scrollHeight);
      for (const stop of [0.3, 0.5, 0.75, 1]) {
        await page.evaluate(async (to) => {
          const from = scrollY, t0 = performance.now(), ms = (Math.abs(to - from) / 6000) * 1000;
          await new Promise((done) => {
            const go = (now) => { const u = Math.min(1, (now - t0) / ms); scrollTo({ top: from + (to - from) * u, behavior: "instant" }); u < 1 ? requestAnimationFrame(go) : done(); };
            requestAnimationFrame(go);
          });
        }, high * stop);
        const hidden = await page.evaluate(() => [...document.querySelectorAll("#main h2, #main h3, .river-text p, .end-text p, .end-text a, .glass p")].filter((e) => {
          const r = e.getBoundingClientRect();
          return e.textContent.trim() && r.bottom > 0 && r.top < innerHeight && !e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
        }).map((e) => e.textContent));
        expect(hidden).toEqual([]);
      }
    });

    test("the plate behind the words of the saola is full as soon as the words show", async ({ page }) => {
      await open(page);
      const box = page.locator(".wild-saola .wild-scene");
      await box.evaluate((e) => scrollTo({ top: e.getBoundingClientRect().top + scrollY - innerHeight * 0.92, behavior: "instant" }));
      await expect(box.locator("canvas")).toHaveCount(1, SLOW);
      const [plate, all] = await box.evaluate((e) => {
        const c = e.querySelector("canvas"), g = e.querySelector(".glass").getBoundingClientRect(), r = c.getBoundingClientRect(), k = c.width / r.width;
        const part = (x, y, w, h) => { const d = c.getContext("2d").getImageData(x, y, w, h).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i] > 0; return n / (w * h); };
        return [part((g.left - r.left) * k, (g.top - r.top) * k, Math.min(g.width * k, c.width - (g.left - r.left) * k), g.height * k), part(0, 0, c.width, c.height)];
      });
      expect(plate).toBe(1);
      expect(all).toBeLessThan(0.9); // the forest and the desk still come
    });

    for (const way of WAYS)
      test(`${way}: a case study opens over its scene and closes back to its name`, async ({ page }) => {
        test.skip(way === "finger" && size === "desktop", "no touch screen");
        await open(page);
        for (const id of ["kumodesu", "murmel", "saola"]) {
          const name = page.locator(`[data-wild="${id}"] .wild-name`), d = page.locator(`#case-${id}`);
          await name.scrollIntoViewIfNeeded();
          await press(way, name);
          await expect(d).toHaveClass(/\bin\b/);
          await expect(d.getByRole("heading", { level: 2 })).toBeInViewport({ ratio: 1, ...SLOW });
          if (way === "keyboard") await page.keyboard.press("Escape");
          else await press(way, d.getByRole("button", { name: /^Close/ }));
          await expect(d).toBeHidden(SLOW);
          await expect(name).toBeFocused();
          expect(await page.evaluate(() => document.documentElement.classList.contains("dive-open"))).toBe(false);
        }
      });

    test("a case study cannot scroll away while its panel comes in", async ({ page }) => {
      await open(page);
      // WebKit sometimes scrolled the dialog to the button with the focus, which starts below the screen.
      const tops = await page.evaluate(async () => {
        const d = document.querySelector("#case-kumodesu"), out = [];
        document.querySelector('[data-wild="kumodesu"] .wild-name').click();
        for (let i = 0; i < 5; i++) {
          d.scrollTo({ top: 400, left: 400, behavior: "instant" });
          out.push(d.scrollTop, d.scrollLeft);
          await new Promise(requestAnimationFrame);
        }
        return out;
      });
      expect(tops).toEqual(Array(10).fill(0));
    });

    test("open and close at once, then the Back button", async ({ page }) => {
      await open(page);
      const name = page.locator('[data-wild="murmel"] .wild-name'), d = page.locator("#case-murmel");
      await name.scrollIntoViewIfNeeded();
      await page.evaluate(async () => {
        document.querySelector('[data-wild="murmel"] .wild-name').click();
        await new Promise((r) => setTimeout(r, 60));
        document.querySelector("#case-murmel .x").click();
      });
      await expect(d).toBeHidden(SLOW);
      await expect(name).toBeFocused();
      await expect.poll(() => page.evaluate(() => history.state?.step ?? null)).toBe(null);
      const y = await page.evaluate(() => scrollY);
      await name.click();
      await expect(d).toHaveClass(/\bin\b/);
      await page.goBack();
      await expect(d).toBeHidden(SLOW);
      await expect(name).toBeFocused();
      expect(page.url()).toMatch(/\/$/);
      expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThan(2);
    });

    test("the resume opens out of its button, and the focus goes back to it", async ({ page }) => {
      await open(page);
      test.skip((await page.locator("dialog#resume").count()) === 0, "the site has no resume now");
      const button = page.locator(".hero a[data-resume]"), sheet = page.locator("dialog#resume");
      await button.scrollIntoViewIfNeeded();
      await button.click();
      await expect(sheet).toBeVisible();
      await expect(sheet.getByRole("heading")).toBeInViewport(SLOW);
      await sheet.getByRole("button", { name: "Close resume" }).click();
      await expect(sheet).toBeHidden(SLOW);
      await expect(button).toBeFocused();
    });

    test("the lake: the box opens for the email, and the bird takes the letter", async ({ page }) => {
      await toLake(page);
      await expect(mail(page)).toHaveAttribute("href", /^mailto:.+@.+/);
      await page.waitForTimeout(3500); // all animals are there
      // The box, from the middle of the picture: its flag is up when somebody goes to Email.
      const colour = () => picture(page).evaluate((c) => {
        const k = c.width > 500 ? [282 + 100, 172] : [100 + 102, 250], d = c.getContext("2d").getImageData(k[0] + 8, k[1] - 57, 2, 8).data;
        return d.join();
      });
      const down = await colour();
      await mail(page).focus();
      await expect.poll(colour, SLOW).not.toBe(down);
      // The link itself opens a mail program; here only the picture is tested.
      await mail(page).evaluate((a) => a.addEventListener("click", (e) => e.preventDefault()));
      const bird = () => picture(page).evaluate((c) => {
        const k = c.width > 500 ? [282 + 100, 172] : [100 + 102, 250], d = c.getContext("2d").getImageData(k[0] - 8, k[1] - 66, 18, 18).data;
        let n = 0;
        for (let i = 3; i < d.length; i += 4) n += d[i] > 0;
        return n;
      });
      const sits = await bird();
      expect(sits).toBeGreaterThan(80);
      await press(size === "phone" ? "finger" : "mouse", mail(page));
      await expect.poll(bird, SLOW).toBeLessThan(sits / 3);
      await expect.poll(bird, SLOW).toBeGreaterThan(80);
    });

    test("the lake answers a touch in one frame of script", async ({ page }) => {
      await toLake(page);
      const ms = await lake(page).evaluate((e) => {
        const t = performance.now(), r = e.getBoundingClientRect();
        for (let i = 0; i < 5; i++) e.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: 120, clientY: r.bottom - 80, pointerType: "touch" }));
        return (performance.now() - t) / 5;
      });
      expect(ms).toBeLessThan(100);
      const before = await pixels(picture(page));
      await expect.poll(() => pixels(picture(page))).not.toBe(before);
    });

    test("no layout shift while the place comes in", async ({ page, browserName }) => {
      test.skip(browserName !== "chromium", "only Chromium reports layout shifts");
      await page.goto("/");
      await page.evaluate(() => {
        window.shift = 0;
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.shift += e.value; }).observe({ type: "layout-shift", buffered: true });
      });
      const high = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < high; y += viewport.height / 2) { await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), y); await page.waitForTimeout(80); }
      expect(await page.evaluate(() => window.shift)).toBeLessThan(0.01);
    });

    test("with reduced motion the lake is complete at once and a case study has no move", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await toLake(page);
      const first = await pixels(picture(page));
      await page.waitForTimeout(400);
      expect(await pixels(picture(page))).toBe(first);
      await expect(page.locator("[data-air] canvas")).toHaveCount(0);
      await mail(page).focus();
      expect(await pixels(picture(page))).not.toBe(first);
      expect(await page.evaluate(() => document.querySelector(".piece.far").getAnimations().length + document.querySelector(".water").getAnimations({ subtree: true }).length)).toBe(0);
      const name = page.locator('[data-wild="saola"] .wild-name');
      await name.scrollIntoViewIfNeeded();
      // Read in the same task as the press: a move of 1 ms is over before a later look.
      expect(await name.evaluate((b) => (b.click(), document.querySelector("#case-saola .dive-gl").getAnimations().map((a) => a.transitionProperty)))).toEqual([]);
      await expect(page.locator("#case-saola")).toHaveClass(/\bin\b/);
      await page.keyboard.press("Escape");
      await expect(page.locator("#case-saola")).toBeHidden();
      await expect(name).toBeFocused();
    });
  });

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });
  for (const [size, viewport] of SIZES)
    test(`${size}: a complete still place, with the words and the links`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("/");
      const end = lake(page);
      await end.scrollIntoViewIfNeeded();
      await expect(end.getByRole("heading", { name: "Contact" })).toBeVisible();
      await expect(end.getByRole("link", { name: "LinkedIn" })).toHaveAttribute("href", /linkedin\.com/);
      await expect(end.getByRole("link", { name: "GitHub" })).toHaveAttribute("href", /github\.com/);
      await expect(end.locator('[data-piece="end"] img')).toBeVisible();
      await expect(page.locator(".from-papers")).toBeHidden();
      await expect(page.locator(".papers-facts p").first()).toBeVisible();
    });
});

test.describe("the cursor", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("the tiles light up along its way, and go out in about 1.5 s", async ({ page }) => {
    await page.goto("/");
    await floorIsLive(page);
    // The left edge of the floor: the snake does not come here in the first seconds.
    const light = () => page.locator(".floor canvas").first().evaluate((c) => {
      const d = c.getContext("2d").getImageData(0, 0, 40, c.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) n += d[i] === 170;
      return n;
    });
    const dark = await light();
    await page.mouse.move(20, 120);
    await page.mouse.move(20, 600, { steps: 3 });
    await expect.poll(light).toBeGreaterThan(dark + 300);
    await expect.poll(light, { timeout: 6000 }).toBeLessThan(dark + 60);
  });

  test("it throws up small things between the words, and none over them", async ({ page }) => {
    await open(page);
    await page.locator('[data-wild="murmel"]').evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.waitForTimeout(400);
    const air = page.locator("[data-air] canvas");
    const words = page.locator(".wild-murmel .wild-text p");
    const box = await words.boundingBox();
    await page.mouse.move(box.x + 10, box.y - 60);
    const seen = [];
    for (let i = 0; i < 6; i++) {
      await page.mouse.move(box.x + (i % 2 ? 40 : box.width + 60), box.y + box.height / 2, { steps: 4 });
      seen.push(await air.evaluate((c, b) => {
        const k = c.width / c.getBoundingClientRect().width, part = (x, y, w, h) => { const d = c.getContext("2d").getImageData(x * k, y * k, w * k, h * k).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i] > 0; return n; };
        return [part(0, 0, innerWidth, innerHeight), part(b.x, b.y, b.width, b.height)];
      }, box));
    }
    expect(Math.max(...seen.map((s) => s[0]))).toBeGreaterThan(8);
    expect(Math.max(...seen.map((s) => s[1]))).toBe(0);
  });

  test("each text of the page is on the list of places that it keeps clear", async ({ page }) => {
    await page.goto("/");
    const open = await page.evaluate((keep) => {
      const texts = document.createTreeWalker(document.getElementById("main"), NodeFilter.SHOW_TEXT);
      const out = new Set();
      while (texts.nextNode()) {
        const e = texts.currentNode.parentElement;
        if (!texts.currentNode.data.trim() || e.closest(`${keep}, .hero, noscript, script, style`)) continue;
        if (e.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true }) && e.getBoundingClientRect().width > 2) out.add(`${e.className || e.localName}: ${e.textContent.trim().slice(0, 40)}`);
      }
      return [...out];
    }, KEEP_CLEAR);
    expect(open).toEqual([]);
  });

  test("the snake at the lake looks at it", async ({ page }) => {
    await toLake(page);
    await page.waitForTimeout(3500);
    const box = await picture(page).boundingBox(), cell = box.width / 660;
    const [x, y] = [box.x + (282 + 100 + 7) * cell, box.y + (172 - 17) * cell];
    const eyes = () => picture(page).evaluate((c) => {
      // The mean x of the dark cells inside the two light eyes.
      const [X, Y] = [282 + 100 + 7 - 9, 172 - 17 - 5], d = c.getContext("2d").getImageData(X, Y, 20, 9).data;
      return d.join();
    });
    await page.mouse.move(x - 260, y);
    await page.waitForTimeout(250);
    const left = await eyes();
    await page.mouse.move(x + 260, y);
    await expect.poll(eyes).not.toBe(left);
  });
});

test.describe("a finger", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test("the page scrolls when it moves up over the lake and over a scene", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "the test sends the touch through Chromium");
    await open(page);
    const cdp = await page.context().newCDPSession(page);
    for (const sel of [".wild-kumodesu .wild-scene", "[data-end]"]) {
      await page.locator(sel).evaluate((e) => scrollTo({ top: e.getBoundingClientRect().top + scrollY - 500, behavior: "instant" }));
      const y = await page.evaluate(() => scrollY);
      const touch = (type, to) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 60, y: to }] });
      await touch("touchStart", 700);
      for (let i = 1; i <= 13; i++) await touch("touchMove", 700 - 20 * i);
      await touch("touchEnd");
      await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(y + 100);
    }
  });
});
