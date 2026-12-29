// The first screen: the floor of tiles, the words in the clearing, and the snake that a
// visitor feeds. It runs in Chromium and in WebKit.
import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import sharp from "sharp";
import { watchErrors, floorIsLive, wordsOnFloor } from "./helpers.js";

const roles = readdirSync("src/variants").map((f) => JSON.parse(readFileSync(`src/variants/${f}`, "utf8"))).filter((v) => v.slug);
const pages = ["/", ...roles.map((v) => `/r/${v.slug}/`)];
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true };
const DESKTOP = { viewport: { width: 1280, height: 800 } };

const open = async (browser, options, path = "/") => {
  const ctx = await browser.newContext(options);
  const page = await ctx.newPage();
  const errs = watchErrors(page);
  await page.goto(path);
  return { ctx, page, errs };
};
/** In the page: the boxes of the words, links and icons of the first screen, from the corner of the clip. */
const wordBoxes = ({ x, y }) => {
  const hero = document.querySelector(".hero-text");
  const boxes = [...hero.querySelectorAll("a, button, svg")].map((el) => el.getBoundingClientRect());
  const texts = document.createTreeWalker(hero, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const range = document.createRange();
    range.selectNodeContents(texts.currentNode);
    boxes.push(...range.getClientRects());
  }
  return boxes.map((r) => [r.left - x - 3, r.top - y - 3, r.right - x + 3, r.bottom - y + 3]);
};
const button = (page) => page.getByRole("button", { name: "Feed the snake" });
/** The live floor tells the length of the snake, the meals and the foods from a visitor. */
const floor = (page) => page.locator(".floor");
/** Starts a clock at the press that stops at the next meal of the snake. */
const clock = (page) =>
  page.evaluate(() => {
    const el = document.querySelector(".floor");
    let from = null;
    window.__meal = new Promise((done) => {
      let before;
      document.querySelector(".hero").addEventListener("click", () => ((from = performance.now()), (before = el.dataset.meals)), { capture: true, once: true });
      new MutationObserver(() => from !== null && el.dataset.meals !== before && done(performance.now() - from)).observe(el, { attributeFilter: ["data-meals"] });
    });
  });
const meal = (page) => page.evaluate(() => window.__meal);

test.describe("the picture", () => {
  for (const width of [320, 390, 768, 1280, 1920])
    test(`no tile is behind a word, and each word is on the screen (${width} px)`, async ({ browser }) => {
      for (const path of pages) {
        const { ctx, page, errs } = await open(browser, { viewport: { width, height: 900 } }, path);
        await floorIsLive(page);
        await page.evaluate(() => document.fonts.ready);
        // Two looks, because the snake and the weather move.
        for (let look = 0; look < 2; look++) {
          const words = await wordsOnFloor(page);
          expect(words.length).toBeGreaterThan(9);
          for (const w of words) {
            expect(w.tiles, `${path}: tiles behind "${w.text}"`).toBe(0);
            expect(w.left, w.text).toBeGreaterThanOrEqual(0);
            expect(w.right, w.text).toBeLessThanOrEqual(width);
          }
          await page.waitForTimeout(400);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        expect(errs).toEqual([]);
        await ctx.close();
      }
    });
  for (const [name, options] of [["phone", PHONE], ["desktop", DESKTOP]])
    test(`the first look needs no script, and the live floor starts with the same picture (${name})`, async ({ browser }) => {
      const shots = [];
      let words;
      for (const javaScriptEnabled of [false, true]) {
        const { ctx, page } = await open(browser, { ...options, javaScriptEnabled, reducedMotion: "reduce", colorScheme: "dark" }, "/?season=winter");
        if (javaScriptEnabled) await floorIsLive(page);
        else for (const link of ["GitHub", "LinkedIn", "Email"]) await expect(page.locator(".hero .actions").getByRole("link", { name: link })).toBeVisible();
        const { x, y, width, height } = await page.locator(".floor").boundingBox();
        const clip = { x, y, width, height: Math.min(height, options.viewport.height - y) };
        const png = await page.screenshot({ clip });
        shots.push(await sharp(png).removeAlpha().raw().toBuffer());
        words = { width, boxes: await page.evaluate(wordBoxes, clip) };
        await ctx.close();
      }
      // Without the words: a browser can smooth letters in gray above a canvas, and in color
      // above a still picture. The floor around them must be the same.
      const word = (i) => {
        const [px, py] = [i % words.width, Math.floor(i / words.width)];
        return words.boxes.some(([l, t, r, b]) => px >= l && px < r && py >= t && py < b);
      };
      const [still, live] = shots;
      expect(still.length).toBe(live.length);
      let [off, all] = [0, 0];
      for (let i = 0; i < still.length / 3; i++) {
        if (word(i)) continue;
        all++;
        if (Math.abs(still[3 * i] - live[3 * i]) + Math.abs(still[3 * i + 1] - live[3 * i + 1]) + Math.abs(still[3 * i + 2] - live[3 * i + 2]) > 30) off++;
      }
      expect(all / (still.length / 3)).toBeGreaterThan(0.6);
      expect(off / all).toBeLessThan(0.005);
    });
  test("a usual phone shows the heading of the work and a part of what follows", async ({ browser }) => {
    const { ctx, page } = await open(browser, PHONE);
    const h = await page.getByRole("heading", { name: "Selected work" }).boundingBox();
    expect(h.y + h.height).toBeLessThan(844 - 40);
    const role = page.locator(".hero .role");
    const lines = await role.evaluate((el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight));
    expect(Math.round(lines), "the place is on one line").toBe(1);
    await ctx.close();
  });
  test("each line of text stands in the middle", async ({ browser }) => {
    for (const options of [PHONE, DESKTOP]) {
      const { ctx, page } = await open(browser, options);
      const off = await page.evaluate(() =>
        ["h1", ".words", ".line", ".line > span"].map((sel) => {
          const range = document.createRange();
          range.selectNodeContents(document.querySelector(sel));
          const { left, right } = range.getBoundingClientRect();
          return [sel, Math.abs((left + right - document.documentElement.clientWidth) / 2)];
        }),
      );
      // The row of links, by what shows: from the first icon to the fruit.
      off.push(await page.evaluate(() => [".hero .actions", Math.abs((document.querySelector(".hero .actions a").getBoundingClientRect().left + document.querySelector(".hero .feed-btn svg").getBoundingClientRect().right - document.documentElement.clientWidth) / 2)]));
      // On a wide screen the first sentence is only the left part of the line.
      for (const [sel, px] of off) if (sel !== ".line > span" || options === PHONE) expect(px, sel).toBeLessThan(4);
      await ctx.close();
    }
  });
  test("a small phone (375 x 667) shows all links and the button", async ({ browser }) => {
    const { ctx, page } = await open(browser, { viewport: { width: 375, height: 667 }, hasTouch: true });
    // The site can have no resume. Then the hero has no Resume button.
    if (await page.locator(".hero .btn").count()) await expect(page.locator(".hero .btn")).toBeInViewport({ ratio: 1 });
    for (const name of ["GitHub", "LinkedIn", "Email"]) await expect(page.locator(".hero .actions").getByRole("link", { name })).toBeInViewport({ ratio: 1 });
    await expect(button(page)).toBeInViewport({ ratio: 1 });
    for (const box of await page.locator(".hero .btn, .hero .act, .hero .feed-btn").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height)))
      expect(box).toBeGreaterThanOrEqual(44);
    await ctx.close();
  });
  test("the menu ends at the right edge of the page content", async ({ browser }) => {
    for (const options of [PHONE, DESKTOP]) {
      const { ctx, page } = await open(browser, options);
      const [menu, work] = await page.evaluate(() => {
        const work = document.querySelector("#work");
        return [document.querySelector(".mode").getBoundingClientRect().right, work.getBoundingClientRect().right - parseFloat(getComputedStyle(work).paddingRight)];
      });
      expect(Math.abs(menu - work)).toBeLessThanOrEqual(1);
      await ctx.close();
    }
  });
  test("nothing moves when the live floor takes over", async ({ browser, browserName }) => {
    test.skip(browserName !== "chromium", "only Chromium reports layout shifts");
    for (const options of [PHONE, DESKTOP]) {
      const ctx = await browser.newContext(options);
      await ctx.addInitScript(() => {
        window.__shift = 0;
        new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__shift += e.value))).observe({ type: "layout-shift", buffered: true });
      });
      const page = await ctx.newPage();
      await page.goto("/");
      await floorIsLive(page);
      await page.waitForTimeout(800);
      expect(await page.evaluate(() => window.__shift)).toBeLessThan(0.01);
      await ctx.close();
    }
  });
});

test.describe("the feed fruit", () => {
  for (const [name, options] of [["phone", PHONE], ["desktop", DESKTOP], ["a phone with 2.625 screen pixels", { ...PHONE, deviceScaleFactor: 2.625 }], ["a large desktop", { viewport: { width: 1600, height: 900 } }]])
    test(`${name}: a small quiet fruit with no box and no words, sharp, with its name`, async ({ browser }) => {
      for (const season of ["spring", "summer", "autumn", "winter"]) {
        const { ctx, page } = await open(browser, options, `/?season=${season}`);
        await floorIsLive(page);
        await expect(button(page)).toHaveAttribute("title", "Feed the snake");
        expect((await page.locator(".hero .feed").textContent()).trim()).toBe("");
        const area = await button(page).boundingBox();
        expect(Math.min(area.width, area.height)).toBeGreaterThanOrEqual(44);
        const seen = await button(page).evaluate((b) => {
          const s = getComputedStyle(b);
          const svg = b.querySelector("svg");
          const muted = getComputedStyle(document.querySelector(".hero .act .icon")).color;
          const shown = [...svg.querySelectorAll("g")].filter((g) => getComputedStyle(g).display !== "none");
          return {
            box: [s.borderTopWidth, s.borderBottomWidth, s.backgroundColor, s.backgroundImage, s.boxShadow],
            art: svg.getBoundingClientRect().width / 9,
            icon: document.querySelector(".hero .act .icon").getBoundingClientRect().width,
            dpr: devicePixelRatio,
            fruit: shown.map((g) => g.dataset.fruit),
            quiet: [...new Set(shown.flatMap((g) => [...g.querySelectorAll(".px-f, .px-l")].map((r) => getComputedStyle(r).fill)))].join() === muted,
          };
        });
        expect(seen.box).toEqual(["0px", "0px", "rgba(0, 0, 0, 0)", "none", "none"]);
        expect(seen.fruit).toEqual([season]);
        expect(seen.quiet, "the colour of the link icons").toBe(true);
        // About the size of the link icons, in whole screen pixels.
        expect(Math.abs(seen.art * 9 - seen.icon)).toBeLessThan(4);
        expect(Math.abs(seen.art * seen.dpr - Math.round(seen.art * seen.dpr))).toBeLessThan(0.05);
        await ctx.close();
      }
    });
  for (const width of [320, 360, 390, 430, 1280])
    test(`the fruit is the last one in the row of links, and its area touches no link (${width} px)`, async ({ browser }) => {
      const { ctx, page } = await open(browser, { viewport: { width, height: 800 }, hasTouch: width < 600 });
      await page.evaluate(() => document.fonts.ready);
      const boxes = await page.locator(".hero .actions .act, .hero .feed-btn").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
      expect(boxes).toHaveLength(4);
      const middle = (b) => b.top + b.height / 2;
      for (const [i, b] of boxes.entries()) {
        expect(Math.abs(middle(b) - middle(boxes[0])), "one row").toBeLessThan(2);
        if (i) expect(b.left - boxes[i - 1].right).toBeGreaterThan(0);
      }
      expect(boxes[3].right).toBeLessThanOrEqual(width);
      await ctx.close();
    });
  test("the season colour comes with a mouse over it, the keyboard and a press", async ({ browser }) => {
    const { ctx, page } = await open(browser, DESKTOP);
    await floorIsLive(page);
    const fill = () => button(page).evaluate((b) => [...b.querySelectorAll("g")].filter((g) => getComputedStyle(g).display !== "none").map((g) => getComputedStyle(g.querySelector(".px-f")).fill)[0]);
    const quiet = await fill();
    await button(page).hover();
    const full = await fill();
    expect(full).not.toBe(quiet);
    await page.mouse.down();
    expect(await fill()).toBe(full);
    await page.mouse.up();
    await page.mouse.move(2, 400);
    await button(page).evaluate((b) => b.blur());
    await expect.poll(fill).toBe(quiet);
    await page.locator(".hero .actions .act").last().focus();
    await page.keyboard.press("Tab");
    await expect(button(page)).toBeFocused();
    expect(await fill()).toBe(full);
    expect(await button(page).evaluate((b) => getComputedStyle(b).outlineStyle)).not.toBe("none");
    await ctx.close();
  });
  test("a press: the fruit hops out of the key and a new one comes, in less than 400 ms", async ({ browser }) => {
    const { ctx, page } = await open(browser, PHONE);
    await floorIsLive(page);
    const moves = await button(page).evaluate((b) => {
      b.click();
      return b.parentElement.getAnimations({ subtree: true }).filter((a) => !a.transitionProperty && !a.animationName).map((a) => ({
        ms: a.effect.getComputedTiming().endTime,
        props: [...new Set(a.effect.getKeyframes().flatMap((k) => Object.keys(k)))].filter((k) => !["offset", "easing", "composite", "computedOffset"].includes(k)).sort(),
      }));
    });
    expect(moves).toHaveLength(2);
    for (const m of moves) {
      expect(m.ms).toBeLessThan(400);
      expect(m.props).toEqual(["opacity", "transform"]);
    }
    // At rest there is one fruit.
    await expect.poll(() => page.locator(".hero .feed svg").evaluateAll((list) => list.map((s) => getComputedStyle(s).opacity))).toEqual(["1", "0"]);
    await ctx.close();
  });
});

test.describe("feed the snake", () => {
  test("a finger: a tap on a tile answers at once, and the snake eats there", async ({ browser }) => {
    const { ctx, page, errs } = await open(browser, PHONE);
    await floorIsLive(page);
    await expect(floor(page)).toHaveAttribute("data-fed", "0");
    await clock(page);
    const seen = page.evaluate(
      () =>
        new Promise((done) => {
          const canvas = document.querySelector(".floor canvas");
          const read = () => canvas.getContext("2d").getImageData(0, canvas.height - 50, canvas.width, 50).data.join();
          let before;
          let from;
          const hero = document.querySelector(".hero");
          hero.addEventListener("click", () => ((before = read()), (from = performance.now())), { capture: true, once: true });
          hero.addEventListener("click", () => done({ ms: performance.now() - from, changed: read() !== before }), { once: true });
        }),
    );
    // A tile below the words, on the left: far from the snake at the start.
    await page.touchscreen.tap(60, 670);
    const answer = await seen;
    expect(answer.changed).toBe(true);
    expect(answer.ms).toBeLessThan(100);
    await expect(floor(page)).toHaveAttribute("data-fed", "1");
    // At most 4 s on a phone. A test machine without a GPU gets a little more.
    expect(await meal(page)).toBeLessThan(6000);
    expect(await page.evaluate(() => scrollY)).toBe(0);
    expect(errs).toEqual([]);
    await ctx.close();
  });
  for (const [name, options, press] of [
    ["a finger on the button", PHONE, (page) => button(page).tap()],
    ["a mouse on the button", DESKTOP, (page) => button(page).click()],
    ["Enter on the button", DESKTOP, (page) => button(page).press("Enter")],
    ["the space bar on the button", DESKTOP, (page) => button(page).press("Space")],
  ])
    test(`${name}: the reward comes soon`, async ({ browser }) => {
      const { ctx, page, errs } = await open(browser, options);
      await floorIsLive(page);
      await clock(page);
      await press(page);
      const ms = await meal(page);
      expect(ms).toBeGreaterThan(500);
      expect(ms).toBeLessThan(3500);
      await expect(floor(page)).toHaveAttribute("data-fed", "1");
      expect(await page.evaluate(() => scrollY)).toBe(0);
      expect(errs).toEqual([]);
      await ctx.close();
    });
  test("a mouse: the tile under the pointer gets a line, and a click puts food there", async ({ browser }) => {
    const { ctx, page } = await open(browser, { ...DESKTOP, reducedMotion: "reduce" });
    await floorIsLive(page);
    // The strength of the cells around the pointer. Not the full canvas, because the eyes of
    // the snake follow the pointer too.
    const tile = () =>
      page.evaluate(() => {
        const c = document.querySelector(".floor canvas");
        const r = c.getBoundingClientRect();
        const cell = r.width / c.width;
        return c.getContext("2d").getImageData((120 - r.left) / cell - 15, (400 - r.top) / cell - 15, 30, 30).data.filter((_, i) => i % 4 === 3).join();
      });
    const before = await tile();
    await page.mouse.move(120, 400);
    expect(await tile()).not.toBe(before);
    await page.mouse.move(640, 280); // the name
    expect(await tile()).toBe(before);
    await page.mouse.click(120, 400);
    await expect(floor(page)).toHaveAttribute("data-length", "10");
    await ctx.close();
  });
  test("reduced motion: the result comes at once, and nothing else moves", async ({ browser }) => {
    const { ctx, page } = await open(browser, { ...PHONE, reducedMotion: "reduce" });
    await floorIsLive(page);
    const picture = () => page.evaluate(() => document.querySelector(".floor canvas").toDataURL());
    const before = await picture();
    await page.waitForTimeout(700);
    expect(await picture()).toBe(before);
    const said = await button(page).evaluate((b) => (b.click(), { ...document.querySelector(".floor").dataset, moving: b.parentElement.getAnimations({ subtree: true }).filter((a) => !a.transitionProperty).length }));
    expect(said).toEqual({ length: "8", meals: "1", fed: "1", moving: 0 });
    // One soft light lies around the fruit, and goes out.
    await page.waitForTimeout(1700);
    const after = await picture();
    expect(after).not.toBe(before);
    await page.waitForTimeout(700);
    expect(await picture()).toBe(after);
    await ctx.close();
  });
  test("a finger that moves up scrolls the page, and the floor goes with it", async ({ browser, browserName }) => {
    test.skip(browserName !== "chromium", "only Chromium can send the touches of a swipe");
    const { ctx, page } = await open(browser, { ...PHONE, isMobile: true });
    await floorIsLive(page);
    await page.evaluate(() => {
      window.__off = 0;
      const floor = document.querySelector(".floor");
      const top = floor.getBoundingClientRect().top + scrollY;
      const look = () => {
        window.__off = Math.max(window.__off, Math.abs(floor.getBoundingClientRect().top + scrollY - top));
        requestAnimationFrame(look);
      };
      look();
    });
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y ? [{ x: 60, y }] : [] });
    await touch("touchStart", 660);
    for (let y = 620; y >= 260; y -= 40) await touch("touchMove", y);
    await touch("touchEnd");
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(250);
    expect(await page.evaluate(() => window.__off)).toBeLessThan(0.5);
    await expect(floor(page)).toHaveAttribute("data-fed", "0");
    await ctx.close();
  });
  test("the floor takes a new mode and a new width, and the snake stays", async ({ browser }) => {
    const { ctx, page, errs } = await open(browser, { ...DESKTOP, reducedMotion: "reduce", colorScheme: "dark" });
    await floorIsLive(page);
    await button(page).click();
    const long = await floor(page).getAttribute("data-length");
    const color = () => page.evaluate(() => {
      const c = document.querySelector(".floor canvas");
      const d = c.getContext("2d").getImageData(0, 0, 60, 60).data;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] === 110) return [...d.slice(i, i + 3)].join();
    });
    const dark = await color();
    await page.locator(".mode").click();
    await expect.poll(color).not.toBe(dark);
    for (const width of [1500, 800, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await expect.poll(() => page.evaluate(() => {
        const c = document.querySelector(".floor canvas");
        return Math.round(c.getBoundingClientRect().width) >= innerWidth && c.getBoundingClientRect().width < innerWidth + 30;
      })).toBe(true);
      expect((await wordsOnFloor(page)).reduce((sum, w) => sum + w.tiles, 0), `${width} px`).toBe(0);
      // The same floor keeps the snake. A narrow screen has the other floor, with its own start.
      if (width === 1500) await expect(floor(page)).toHaveAttribute("data-length", long);
    }
    // WebKit on Linux reports a texture error of WebGL when the width changes. The floor draws
    // in 2D, so such an error does not come from it.
    expect(errs.filter((e) => !e.startsWith("WebGL:"))).toEqual([]);
    await ctx.close();
  });
});
