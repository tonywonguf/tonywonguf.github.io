// The guest book at the end of the main page. The page is on its real address here, because the
// store answers only that one, but no request leaves the test: the files come from the preview
// server, the store is a list in this file, and each other request gets an empty answer.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { encodeArt } from "../../src/lib/mark.js";
import { isSolved } from "../../src/lib/pow.js";
import { watchErrors } from "./helpers.js";

const site = JSON.parse(readFileSync("src/content/site.json", "utf8"));
const HOME = new URL(site.siteUrl).origin;
const STORE = site.guestStore;
const SIZES = [["phone", { width: 390, height: 844 }], ["desktop", { width: 1280, height: 800 }]];
const SLOW = { timeout: 20000 };
const DAY = "2026-12-24";
const art = (...on) => encodeArt(Array.from({ length: 96 }, (_, i) => (on.includes(i) ? 1 + (i % 3) : 0)));
const row = (id, name = "", text = "") => [id, art(id % 90, (id % 90) + 1, (id % 90) + 2), name, text, DAY];
const rows = (n) => Array.from({ length: n }, (_, i) => row(i + 1, `guest ${i + 1}`, i % 2 ? `hello ${i + 1}` : ""));

test.describe.configure({ timeout: 90000 });
// A file of the page can still be on its way when a test ends.
test.afterEach(({ page }) => page.unrouteAll({ behavior: "ignoreErrors" }));

/** Opens the page. `store` can be "away", or it gives the state of a new mark: "shown" or "held". */
async function visit(page, baseURL, { marks = [], newer = [], store = "shown", files = {} } = {}) {
  const net = { posts: [], asked: [], store };
  const json = (body, status = 200) => ({ status, contentType: "application/json", headers: { "Access-Control-Allow-Origin": HOME, "Access-Control-Allow-Headers": "content-type" }, body: JSON.stringify(body) });
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === HOME) {
      if (url.pathname.startsWith("/guest/")) net.asked.push(url.pathname);
      if (url.pathname === "/guest/latest.json") return route.fulfill(json({ v: 1, total: marks.length, marks: marks.slice(-200).reverse() }));
      if (files[url.pathname]) return route.fulfill(json({ v: 1, total: marks.length, marks: files[url.pathname] }));
      return route.fulfill({ response: await route.fetch({ url: baseURL + url.pathname + url.search }) });
    }
    if (url.origin !== STORE) return route.fulfill({ status: 200, body: "" });
    if (net.store === "away") return route.abort();
    if (request.method() === "OPTIONS") return route.fulfill(json({}));
    if (url.pathname === "/v1/ticket") return route.fulfill(json({ ticket: "ticket", bits: 6 }));
    if (request.method() === "POST") {
      net.posts.push(request.postDataJSON());
      return route.fulfill(json({ id: marks.length + newer.length + net.posts.length, day: DAY, state: net.store }, 201));
    }
    return route.fulfill(json({ v: 1, total: marks.length + newer.length, marks: newer }));
  });
  await page.goto(`${HOME}/`);
  await reach(page);
  return net;
}
const book = (page) => page.getByRole("region", { name: "Guest book" });
const dig = (page) => page.getByRole("button", { name: "Dig a room" });
const wall = (page) => page.getByRole("application", { name: /The wall/ });
const words = (page) => page.getByRole("textbox", { name: "A line of words, optional" });
const own = (page) => page.getByRole("textbox", { name: "Your name, optional" });
const leave = (page) => page.getByRole("button", { name: "Leave it" });
const bubble = (page) => book(page).locator(".say");
const room = (page, id) => page.getByRole("button", { name: new RegExp(`^Room ${id},`) });
async function reach(page) {
  await page.locator("[data-guest]").evaluate((e) => e.scrollIntoView({ block: "end", behavior: "instant" }));
  await expect(page.locator(".burrow.live")).toBeVisible(SLOW);
}
/** The color in the middle of a cell of the wall. */
const colorAt = (page, col, line) => wall(page).evaluate((c, [x, y]) => {
  const s = c.width / 12;
  const d = c.getContext("2d").getImageData(Math.floor((x + 0.5) * s), Math.floor((y + 0.3) * s), 1, 1).data;
  return `rgb(${d[0]}, ${d[1]}, ${d[2]})`;
}, [col, line]);
const point = async (page, col, line) => {
  const b = await wall(page).boundingBox();
  return { x: b.width * ((col + 0.5) / 12), y: b.height * ((line + 0.5) / 8) };
};
async function press(way, button) {
  if (way === "finger") return button.tap();
  if (way === "mouse") return button.click();
  await button.focus();
  await button.press("Enter");
}
/** Paints four cells of one row, from column 2, in the way of the visitor. */
async function paint(page, way) {
  if (way === "finger") for (const x of [2, 3, 4, 5]) await wall(page).tap({ position: await point(page, x, 2) });
  else if (way === "mouse") {
    const b = await wall(page).boundingBox();
    const [from, to] = [await point(page, 2, 2), await point(page, 5, 2)];
    await page.mouse.move(b.x + from.x, b.y + from.y);
    await page.mouse.down();
    await page.mouse.move(b.x + to.x, b.y + to.y, { steps: 4 });
    await page.mouse.up();
  } else {
    // The cursor starts in column 5, row 3 (from 0).
    for (const key of ["ArrowUp", "ArrowLeft", "ArrowLeft", "ArrowLeft", "Space", "ArrowRight", "1", "ArrowRight", "1", "ArrowRight", "1"]) await wall(page).press(key);
  }
}
const PAINTED = encodeArt(Array.from({ length: 96 }, (_, i) => (i >= 26 && i <= 29 ? 1 : 0)));

for (const [size, viewport] of SIZES)
  for (const way of ["finger", "mouse", "keyboard"])
    test.describe(`${size}, ${way}`, () => {
      test.use({ viewport, hasTouch: way === "finger" });

      test("a visitor digs a room, paints it, and it is there after a reload", async ({ page, baseURL }) => {
        const errs = watchErrors(page);
        const net = await visit(page, baseURL, { marks: rows(3) });
        await expect(room(page, 3)).toBeVisible(SLOW);
        await press(way, dig(page));
        await expect(wall(page)).toBeVisible(SLOW);
        await expect(dig(page)).toBeHidden();
        await paint(page, way);
        await words(page).fill("hello from the ground");
        await own(page).fill("mira");
        await press(way, leave(page));
        await expect(bubble(page)).toContainText("hello from the ground", SLOW);
        await expect(bubble(page)).toContainText("mira, room 4, December 24, 2026", SLOW);
        await expect(bubble(page)).not.toContainText("word check");
        await expect(wall(page)).toBeHidden();
        expect(net.posts).toHaveLength(1);
        const { ticket, nonce, ...mark } = net.posts[0];
        expect(mark).toEqual({ v: 1, art: PAINTED, name: "mira", text: "hello from the ground" });
        expect(isSolved(ticket, nonce, 6)).toBe(true);
        // The next place is free again.
        await expect(dig(page)).toBeVisible(SLOW);

        await page.reload();
        await reach(page);
        const yours = page.getByRole("button", { name: "Your room" });
        await expect(yours).toBeVisible(SLOW);
        await press(way, yours);
        await expect(bubble(page)).toContainText("hello from the ground");
        expect(net.posts).toHaveLength(1);
        expect(errs).toEqual([]);
      });

      test("the words of a room open on it, and a second press closes them", async ({ page, baseURL }) => {
        await visit(page, baseURL, { marks: rows(4) });
        await expect(bubble(page)).toBeHidden();
        for (const id of [4, 2]) {
          await press(way, room(page, id));
          await expect(bubble(page)).toHaveText(`hello ${id}guest ${id}, room ${id}, December 24, 2026`);
          await expect(bubble(page)).toHaveAttribute("aria-label", "Written by a visitor");
          await expect(room(page, id)).toHaveAttribute("aria-expanded", "true");
          // The words touch the ring of their own room.
          const [b, r] = [await bubble(page).boundingBox(), await room(page, id).boundingBox()];
          const gap = Math.max(r.y - (b.y + b.height), b.y - (r.y + r.height));
          expect(gap).toBeGreaterThanOrEqual(0);
          expect(gap).toBeLessThan(20);
          expect(r.x + r.width / 2).toBeGreaterThan(b.x);
          expect(r.x + r.width / 2).toBeLessThan(b.x + b.width);
        }
        await press(way, room(page, 2));
        await expect(bubble(page)).toBeHidden();
      });
    });

test.describe("the painter", () => {
  test.use({ viewport: SIZES[0][1] });
  const start = async (page, baseURL, more) => {
    const net = await visit(page, baseURL, { marks: rows(1), ...more });
    await dig(page).click();
    await expect(wall(page)).toBeVisible(SLOW);
    return net;
  };
  test("three inks, a second press takes a cell away, undo and empty", async ({ page, baseURL }) => {
    await start(page, baseURL);
    const bare = await colorAt(page, 6, 4);
    const seen = [];
    for (const n of [1, 2, 3]) {
      await page.getByRole("button", { name: `Ink ${n}` }).click();
      await expect(page.getByRole("button", { name: `Ink ${n}` })).toHaveAttribute("aria-pressed", "true");
      await wall(page).click({ position: await point(page, 6, 4) });
      seen.push(await colorAt(page, 6, 4));
    }
    expect(new Set([...seen, bare]).size).toBe(4);
    await wall(page).click({ position: await point(page, 6, 4) });
    expect(await colorAt(page, 6, 4)).toBe(bare);
    await page.getByRole("button", { name: "Undo" }).click();
    expect(await colorAt(page, 6, 4)).toBe(seen[2]);
    await page.getByRole("button", { name: "Empty the wall" }).click();
    expect(await colorAt(page, 6, 4)).toBe(bare);
    await wall(page).press("ControlOrMeta+z");
    expect(await colorAt(page, 6, 4)).toBe(seen[2]);
  });
  test("it says what is wrong, and sends nothing until it is good", async ({ page, baseURL }) => {
    const net = await start(page, baseURL);
    const note = book(page).locator(".wall-note");
    await expect(note).toContainText("are public and stay");
    await leave(page).click();
    await expect(note).toHaveText("Paint something on the wall first.");
    await paint(page, "mouse");
    await expect(note).toContainText("are public and stay");
    for (const [value, says] of [["see evil.com", /no links/], ["a <b>", /only letters/], ["x".repeat(81), /too long/], ["call 555 123 4567", /no long numbers/]]) {
      await words(page).fill(value);
      await expect(note).toHaveText(says);
      await leave(page).click();
    }
    await words(page).fill("x".repeat(75));
    await expect(book(page).locator("output")).toHaveText("5");
    await own(page).fill("a@b");
    await expect(note).toHaveText(/The name/);
    await own(page).fill("Ana");
    await own(page).press("Enter"); // a mark stays for good, so Enter does not send it
    await expect(wall(page)).toBeVisible();
    expect(net.posts).toEqual([]);
  });
  test("Escape fills the room with earth again", async ({ page, baseURL }) => {
    const net = await start(page, baseURL);
    const tall = await book(page).evaluate((e) => e.offsetHeight);
    await wall(page).press("Escape");
    await expect(dig(page)).toBeFocused(SLOW);
    await expect(wall(page)).toBeHidden();
    expect(await book(page).evaluate((e) => e.offsetHeight)).toBeLessThan(tall);
    expect(net.posts).toEqual([]);
  });
  test("a held mark says so, and only on this device", async ({ page, baseURL }) => {
    await start(page, baseURL, { store: "held" });
    await paint(page, "mouse");
    await words(page).fill("hm");
    await leave(page).click();
    await expect(bubble(page)).toContainText("room 2", SLOW);
    await expect(bubble(page)).toContainText("Others see it after a word check.");
  });
  test("with no store the mark waits, and goes when the connection is back", async ({ page, baseURL }) => {
    const net = await start(page, baseURL, { store: "away" });
    await paint(page, "mouse");
    await leave(page).click();
    await expect(bubble(page)).toContainText("Not sent yet", SLOW);
    net.store = "shown";
    await page.evaluate(() => dispatchEvent(new Event("online")));
    await expect.poll(() => net.posts.length, SLOW).toBe(1);
  });
});

test.describe("the page around it", () => {
  test("no mark yet: a true empty hill, one key, and no invented room", async ({ page, baseURL }) => {
    const errs = watchErrors(page);
    await visit(page, baseURL);
    await expect(dig(page)).toBeVisible(SLOW);
    await expect(book(page).locator(".room")).toHaveCount(0);
    await expect(page.getByText("This hill is my guest book.")).toBeVisible();
    expect(errs).toEqual([]);
  });
  test("a different address (a preview, the speed gate) never asks the store", async ({ page }) => {
    const errs = watchErrors(page);
    const asked = [];
    page.on("request", (r) => r.url().startsWith(STORE) && asked.push(r.url()));
    await page.goto("/");
    await reach(page);
    await dig(page).click();
    await paint(page, "mouse");
    await leave(page).click();
    await expect(bubble(page)).toContainText("Not sent yet", SLOW);
    expect([asked, errs]).toEqual([[], []]);
  });
  test("the marks of the store join the ones of the last build, and the words are only text", async ({ page, baseURL }) => {
    await visit(page, baseURL, { marks: rows(2), newer: [row(3, "Ana", "3 (three) & more"), [4, art(1, 2, 3), "x", "<img src=x>", DAY]] });
    await room(page, 3).click(SLOW);
    await expect(bubble(page)).toContainText("3 (three) & more");
    await expect(room(page, 4)).toHaveCount(0); // a row with a fault
    expect(await bubble(page).getAttribute("data-nosnippet")).toBe("");
  });
  test("deeper: the old rooms come from the file with their numbers", async ({ page, baseURL }) => {
    const marks = rows(1300);
    const net = await visit(page, baseURL, { marks, files: { "/guest/all/000.json": marks.slice(0, 1000), "/guest/all/001.json": marks.slice(1000) } });
    const down = page.getByRole("button", { name: "Deeper" });
    await expect(down).toBeVisible(SLOW);
    expect(net.asked.filter((p) => p !== "/guest/latest.json")).toEqual([]);
    for (let i = 0; i < 40 && (await down.isEnabled()); i++) await down.click();
    await expect(room(page, 1)).toBeVisible(SLOW);
    expect(net.asked).toContain("/guest/all/000.json");
    await room(page, 2).click();
    await expect(bubble(page)).toContainText("hello 2");
    const up = page.getByRole("button", { name: "Up" });
    for (let i = 0; i < 40 && (await up.isEnabled()); i++) await up.click();
    await expect(dig(page)).toBeVisible(SLOW);
  });
  test("the words of visitors are not in the first HTML", async ({ request }) => {
    const html = await (await request.get("/")).text();
    expect(html).toContain("data-guest=");
    expect(html).not.toContain("data-nosnippet");
  });
  for (const [size, viewport] of SIZES)
    test(`${size}: with no script the hill is a still picture, with no key and the same size`, async ({ browser, page, baseURL }) => {
      const ctx = await browser.newContext({ viewport, javaScriptEnabled: false });
      const still = await ctx.newPage();
      await still.goto("/");
      const box = await still.locator("[data-guest]").boundingBox();
      await expect(still.locator(".burrow-still:visible")).toHaveCount(1);
      await expect(still.locator("[data-guest] button")).toHaveCount(0);
      await expect(still.getByRole("link", { name: "Email" }).last()).toBeVisible();
      await ctx.close();
      await page.setViewportSize(viewport);
      await visit(page, baseURL, { marks: rows(4) });
      const live = await page.locator("[data-guest]").boundingBox();
      expect([live.width, live.height]).toEqual([box.width, box.height]);
    });
  test("reduced motion: the room and the words are there at once", async ({ page, baseURL }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize(SIZES[0][1]);
    await visit(page, baseURL, { marks: rows(2) });
    const open = await dig(page).evaluate(async (b) => { b.click(); await null; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return !document.querySelector(".wall").hidden; });
    expect(open).toBe(true);
    await paint(page, "mouse");
    const told = await leave(page).evaluate(async (b) => { b.click(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return !document.querySelector(".say").hidden; });
    expect(told).toBe(true);
  });
  test("no layout shift when it comes into view, and a press gives an answer in less than 100 ms", async ({ page, baseURL, browserName }) => {
    test.skip(browserName !== "chromium", "only Chromium has the layout-shift entries");
    await page.addInitScript(() => {
      window.shift = 0;
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.shift += e.value; }).observe({ type: "layout-shift", buffered: true });
    });
    await visit(page, baseURL, { marks: rows(30) });
    await expect(dig(page)).toBeVisible(SLOW);
    expect(await page.evaluate(() => window.shift)).toBeLessThan(0.01);
    const ms = await dig(page).evaluate((b) => { const t = performance.now(); b.click(); return performance.now() - t; });
    expect(ms).toBeLessThan(100);
  });
  test("a finger that moves up over the hill scrolls the page, and on the wall it paints", async ({ page, baseURL }) => {
    await page.setViewportSize(SIZES[0][1]);
    await visit(page, baseURL, { marks: rows(1) });
    const pans = (sel) => page.locator(sel).evaluate((e) => getComputedStyle(e).touchAction);
    for (const sel of [".burrow-world", ".plot", ".room"]) expect(await pans(sel)).toBe("manipulation");
    await dig(page).click();
    await expect(wall(page)).toBeVisible(SLOW);
    expect(await pans(".wall-grid")).toBe("none");
  });
  test("at 320 px everything is inside the page, and each target has 44 px", async ({ page, baseURL }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await visit(page, baseURL, { marks: rows(30) });
    const inside = (sel) => page.locator(sel).evaluateAll((els) => els.filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect()).filter((r) => r.left < 0 || r.right > document.documentElement.clientWidth || r.height < 44).length);
    expect(await inside(".plot, .room, .lift button")).toBe(0);
    await room(page, 30).click();
    const b = await bubble(page).boundingBox();
    expect(b.x >= 0 && b.x + b.width <= 320).toBe(true);
    await page.keyboard.press("Escape");
    await dig(page).click();
    await expect(wall(page)).toBeVisible(SLOW);
    expect(await inside(".wall button, .wall input, .wall-grid")).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  });
});
