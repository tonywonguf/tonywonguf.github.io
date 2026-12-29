// The page and its windows on phones: each size, both orientations, the notch, larger text.
// The site can have no resume, so the windows are tested on a copy of the site with a made-up
// one (scripts/resume-fixture.mjs).
import { test, expect } from "@playwright/test";

const SAMPLE = process.env.SAMPLE_URL ?? "http://127.0.0.1:4322/";
const SLOW = { timeout: 15000 };
const PHONES = [[320, 568], [390, 664], [402, 874], [568, 320], [844, 390]];
const WINDOWS = [["resume", ".hero a[data-resume]"], ...["kumodesu", "murmel", "saola"].map((id) => [`case-${id}`, `.wild-${id} .wild-name`])];

/** The page in the browser of a phone. An iPhone says that it can show a PDF. */
async function phone(browser, [width, height], { touch = true, url = SAMPLE, before } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: "reduce" });
  await context.addInitScript(() => Object.defineProperty(navigator, "pdfViewerEnabled", { get: () => true }));
  const page = await context.newPage();
  await before?.(await context.newCDPSession(page));
  await page.goto(url);
  // motion.js opens the case studies. It comes after the first input.
  await page.mouse.move(20, 20);
  await page.mouse.move(30, 30);
  await page.evaluate(() => dispatchEvent(new Event("scroll")));
  await expect(page.locator("#case-saola")).toHaveClass(/stage/, SLOW);
  return page;
}
async function openWindow(page, [id, button]) {
  await page.locator(button).scrollIntoViewIfNeeded();
  await page.locator(button).click();
  await expect(page.locator(`#${id} .x`)).toBeInViewport({ ratio: 1, ...SLOW });
  // The window grows a little while it opens.
  await expect.poll(() => page.locator(`#${id}`).evaluate((d) => [getComputedStyle(d).transform, getComputedStyle(d).opacity].join()), SLOW).toBe("none,1");
}
const closeWindow = async (page, [id]) => {
  await page.locator(`#${id} .x`).click();
  await expect(page.locator(`#${id}`)).toBeHidden(SLOW);
};

/** The faults of an open window, in words. An empty list is good. */
const faults = (page, id) =>
  page.evaluate((id) => {
    const d = document.getElementById(id), box = (e) => e.getBoundingClientRect(), out = [];
    const frame = box(d.querySelector(".case-panel") ?? d), x = d.querySelector(".x"), bar = d.querySelector(".sheet-bar");
    const inside = (r) => r.left > -1 && r.top > -1 && r.right < innerWidth + 1 && r.bottom < innerHeight + 1;
    if (!inside(frame)) out.push(`the window goes out of the screen: ${JSON.stringify(frame)}`);
    const c = box(x);
    if (!x.contains(document.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2))) out.push("Close is covered");
    for (const e of bar.querySelectorAll("a, button")) {
      const r = box(e);
      if (!inside(r) || r.width < 43.9 || r.height < 43.9) out.push(`${e.getAttribute("aria-label")} is ${r.width} by ${r.height} at ${r.left}`);
    }
    if (bar.scrollWidth > bar.clientWidth) out.push("the bar is wider than the window");
    if (box(bar).height > 72) out.push(`the bar is ${box(bar).height} px high`);
    const body = d.querySelector(".case-body, .pdf-fallback");
    if (body.scrollWidth > body.clientWidth + 1) out.push("the content is wider than the window");
    body.scrollTop = 1e6;
    if (box([...body.children].at(-1)).bottom > box(body).bottom + 1 || box(body).bottom > innerHeight + 1) out.push("the end of the content is out of reach");
    body.scrollTop = 0;
    return out;
  }, id);

test.describe("each window fits the phone", () => {
  for (const size of PHONES)
    test(`${size.join(" by ")}`, async ({ browser }) => {
      const page = await phone(browser, size);
      for (const w of WINDOWS) {
        await openWindow(page, w);
        expect(await faults(page, w[0]), w[0]).toEqual([]);
        await closeWindow(page, w);
      }
      await page.context().close();
    });

  test("on a small phone that lies, the words stand beside the picture", async ({ browser }) => {
    const page = await phone(browser, [568, 320]);
    await openWindow(page, WINDOWS[1]);
    const r = await page.locator("#case-kumodesu .case-panel").boundingBox();
    expect(r.x).toBeGreaterThan(568 * 0.3);
    expect(r.height).toBeGreaterThan(320 * 0.8);
    await page.context().close();
  });

  test("the page behind a window does not scroll", async ({ browser }) => {
    // A mouse, because WebKit has no wheel in its phone mode.
    const page = await phone(browser, [402, 874], { touch: false });
    for (const w of WINDOWS) {
      await openWindow(page, w);
      const y = await page.evaluate(() => scrollY);
      for (const at of [[200, 700], [3, 3]]) {
        await page.mouse.move(...at);
        for (let i = 0; i < 3; i++) await page.mouse.wheel(0, 4000);
      }
      await page.waitForTimeout(400);
      expect(await page.evaluate(() => scrollY), w[0]).toBe(y);
      await closeWindow(page, w);
      expect(await page.evaluate(() => scrollY), w[0]).toBe(y);
    }
    await page.context().close();
  });

  test("the phone turns while a window is open, and turns back", async ({ browser }) => {
    const page = await phone(browser, [402, 874]);
    for (const w of WINDOWS) {
      await openWindow(page, w);
      for (const [width, height] of [[874, 402], [402, 874], [874, 402]]) {
        await page.setViewportSize({ width, height });
        await expect.poll(() => faults(page, w[0]), SLOW).toEqual([]);
        if (w[0] === "resume") continue;
        // The picture behind the words has no empty edge.
        await expect.poll(() => page.locator(`#${w[0]} .dive-gl`).evaluate((c) => {
          const r = c.getBoundingClientRect();
          return r.left <= 0 && r.top <= 0 && r.right >= innerWidth && r.bottom >= innerHeight;
        }), SLOW).toBe(true);
      }
      await closeWindow(page, w);
      await expect(page.locator(w[1])).toBeFocused();
      if (w[0] !== "resume") await expect(page.locator(w[1])).toBeInViewport();
      await page.setViewportSize({ width: 402, height: 874 });
    }
    await page.context().close();
  });
});

test.describe("the resume on a phone", () => {
  const pageBox = (page) => page.locator("#resume .pages img").first().boundingBox();

  test("shows its page at the full width, and a tap makes it larger at that place", async ({ browser }) => {
    const page = await phone(browser, [402, 874]);
    await openWindow(page, WINDOWS[0]);
    await expect(page.locator("#resume iframe")).toHaveCount(0);
    await expect.poll(async () => (await pageBox(page)).width, SLOW).toBe(402);
    const small = await pageBox(page);
    expect(small.x).toBe(0);
    const at = [300, small.y + 300];
    await page.touchscreen.tap(...at);
    await expect.poll(async () => (await pageBox(page)).width, SLOW).toBeGreaterThan(800);
    const large = await pageBox(page);
    // The place under the finger is the same place of the page.
    expect(Math.abs((at[0] - large.x) / large.width - at[0] / 402)).toBeLessThan(0.01);
    expect(Math.abs((at[1] - large.y) / large.height - 300 / small.height)).toBeLessThan(0.01);
    await expect(page.locator("#resume .x")).toBeInViewport({ ratio: 1 });
    // The page goes to its edges and not farther.
    const edges = await page.locator("#resume .pdf-fallback").evaluate((p) => {
      p.scrollTo(1e6, 0);
      const right = p.querySelector("img").getBoundingClientRect().right;
      p.scrollTo(0, 0);
      return [p.querySelector("img").getBoundingClientRect().left, right];
    });
    expect(edges.map(Math.round)).toEqual([0, 402]);
    await page.waitForTimeout(400);
    await page.touchscreen.tap(...at);
    await expect.poll(async () => (await pageBox(page)).width, SLOW).toBe(402);
    await page.context().close();
  });

  test("two fingers make it larger, and Close stays", async ({ browser, browserName }) => {
    test.skip(browserName !== "chromium", "only Chromium can send two fingers");
    const page = await phone(browser, [402, 874]);
    await openWindow(page, WINDOWS[0]);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, half) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: half ? [{ x: 200 - half, y: 400, id: 1 }, { x: 200 + half, y: 400, id: 2 }] : [] });
    await touch("touchStart", 40);
    for (const half of [60, 80, 100]) await touch("touchMove", half);
    await expect.poll(async () => Math.round((await pageBox(page)).width), SLOW).toBe(1005);
    await touch("touchEnd");
    expect(await page.evaluate(() => visualViewport.scale)).toBe(1);
    await expect(page.locator("#resume .x")).toBeInViewport({ ratio: 1 });
    await closeWindow(page, WINDOWS[0]);
    await openWindow(page, WINDOWS[0]);
    await expect.poll(async () => (await pageBox(page)).width, SLOW).toBe(402);
    await page.context().close();
  });

  test("a device with a mouse shows the PDF as before", async ({ browser }) => {
    const page = await phone(browser, [1280, 800], { touch: false });
    await openWindow(page, WINDOWS[0]);
    await expect(page.locator("#resume iframe")).toHaveAttribute("src", /-sample\.pdf#view=FitH/);
    await expect(page.locator("#resume .pdf-fallback")).toBeHidden();
    for (const name of ["Open in new tab", "Download"]) await expect(page.locator("#resume").getByText(name, { exact: true })).toBeVisible();
    await page.context().close();
  });

  test("the sample is not on the site", async ({ request }) => {
    for (const end of [".pdf", "-p1.webp"]) {
      expect((await request.get(`${SAMPLE}resume/TonyWong_Resume-sample${end}`)).status()).toBe(200);
      expect((await request.get(`/resume/TonyWong_Resume-sample${end}`)).status()).toBe(404);
    }
  });
});

test.describe("the page itself", () => {
  /** Words and controls that the visitor sees, with their place and size. */
  const things = (page, root = "body") =>
    page.evaluate((root) => {
      const out = [], R = document.querySelector(root);
      const seen = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest(".sr, .papers-facts, .skip, .noscript-hint, [aria-hidden=true]") && (R.matches("dialog") || !e.closest("dialog"));
      const walk = document.createTreeWalker(R, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const e = walk.currentNode.parentElement, text = walk.currentNode.data.trim();
        if (!text || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(e.tagName) || !seen(e)) continue;
        const range = document.createRange();
        range.selectNodeContents(walk.currentNode);
        for (const r of range.getClientRects()) if (r.width) out.push({ text, left: r.left, right: r.right, font: parseFloat(getComputedStyle(e).fontSize) });
      }
      for (const e of R.querySelectorAll("a[href], button:not(.pool), input, textarea")) {
        if (!seen(e)) continue;
        const r = e.getBoundingClientRect();
        out.push({ text: e.getAttribute("aria-label") ?? e.textContent.trim(), left: r.left, right: r.right, font: e.matches("input, textarea") ? parseFloat(getComputedStyle(e).fontSize) - 4 : 12 });
      }
      return out;
    }, root);

  for (const [width, height] of [[320, 568], [402, 874], [844, 390]])
    test(`${width} by ${height}: no small text, no cut word`, async ({ browser }) => {
      const page = await phone(browser, [width, height], { url: "/" });
      const all = await things(page);
      expect(all.length).toBeGreaterThan(40);
      expect(all.filter((t) => t.font < 12)).toEqual([]);
      expect(all.filter((t) => t.left < -0.5 || t.right > width + 0.5)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await page.context().close();
    });

  test("with text at 200 percent, no word and no control is cut", async ({ browser, browserName }) => {
    test.skip(browserName !== "chromium", "only Chromium has a command for the text size");
    for (const size of [[320, 568], [402, 874], [844, 390]]) {
      const page = await phone(browser, size, { before: (cdp) => cdp.send("Page.enable").then(() => cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } })) });
      expect((await things(page)).filter((t) => t.left < -0.5 || t.right > size[0] + 0.5)).toEqual([]);
      for (const w of WINDOWS) {
        await openWindow(page, w);
        expect((await things(page, `#${w[0]}`)).filter((t) => t.left < -0.5 || t.right > size[0] + 0.5)).toEqual([]);
        await closeWindow(page, w);
      }
      await page.context().close();
    }
  });

  test("the page goes to the edges of the glass, and no word is under the notch or the home bar", async ({ browser, browserName }) => {
    test.skip(browserName !== "chromium", "only Chromium has a command for the safe areas");
    for (const [size, insets] of [[[874, 402], { top: 0, left: 59, right: 59, bottom: 21 }], [[402, 874], { top: 59, left: 0, right: 0, bottom: 34 }]]) {
      const page = await phone(browser, size, { before: (cdp) => cdp.send("Emulation.setSafeAreaInsetsOverride", { insets }) });
      await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", /viewport-fit=cover/);
      const out = (list) => list.filter((t) => t.left < insets.left - 0.5 || t.right > size[0] - insets.right + 0.5);
      expect(out(await things(page))).toEqual([]);
      const foot = await page.locator(".foot p").evaluate((e) => document.documentElement.scrollHeight - e.getBoundingClientRect().bottom - scrollY);
      expect(foot).toBeGreaterThan(insets.bottom - 1);
      for (const w of WINDOWS) {
        await openWindow(page, w);
        expect(out(await things(page, `#${w[0]}`)), w[0]).toEqual([]);
        const [top, end] = await page.locator(`#${w[0]}`).evaluate((d) => {
          const body = d.querySelector(".case-body, .pdf-fallback");
          body.scrollTop = 1e6;
          return [d.querySelector(".x").getBoundingClientRect().top, innerHeight - [...body.children].at(-1).getBoundingClientRect().bottom];
        });
        expect(top, w[0]).toBeGreaterThanOrEqual(insets.top);
        expect(end, w[0]).toBeGreaterThanOrEqual(insets.bottom);
        await closeWindow(page, w);
      }
      await page.context().close();
    }
  });
});
