import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import sharp from "sharp";
import { cardFails, cardColors } from "../../src/lib/cardcolors.js";
import { contrast, rgbToHex } from "../../src/lib/color.js";
import { sceneOf } from "../../src/lib/worlds.js";
import { watchErrors } from "./helpers.js";

const palettes = JSON.parse(readFileSync("src/content/palettes.json", "utf8"));
const site = JSON.parse(readFileSync("src/content/site.json", "utf8"));
const address = `${site.email.user}@${site.email.domain}`;
const variants = readdirSync("src/variants").map((f) => JSON.parse(readFileSync(`src/variants/${f}`, "utf8")));
const work = Object.fromEntries(readdirSync("src/content/work").map((f) => { const w = JSON.parse(readFileSync(`src/content/work/${f}`, "utf8")); return [w.id, w]; }));
const main = variants.find((v) => v.id === "main");
const hidden = variants.filter((v) => v.slug);
// A project with a working scene shows the scene on each page; the others show their card. The
// tests of the cards run on the role page with the most cards.
const SCENES = ["kumodesu", "murmel", "saola"];
const cardsOf = (v) => v.work.filter((id) => !SCENES.includes(id));
const cardVariant = hidden.reduce((a, b) => (cardsOf(b).length > cardsOf(a).length ? b : a));
const cardIds = cardsOf(cardVariant);
const CARDS = cardIds.length;
const cardPage = `/r/${cardVariant.slug}/`;
const reviewSlug = readdirSync("src/pages/p")[0].replace(".astro", "");
const manifest = JSON.parse(readFileSync("public/resume/manifest.json", "utf8"));
const resumeFile = (id) => manifest.versions.find((v) => v.id === id).file;
// A dialog has finished its fade-in. Poll the number, not the exact string "1": a slow CI
// runner reads 0.29, 0.80, 0.99 while the transition runs.
const opaque = (loc) =>
  expect.poll(() => loc.evaluate((el) => Number(getComputedStyle(el).opacity)), { timeout: 15000 }).toBeGreaterThanOrEqual(0.99);

test.describe("first screen (G1)", () => {
  test("name, line, resume and contacts are visible at 1280x800 with no errors", async ({ page }) => {
    const errs = watchErrors(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tony Wong");
    await expect(page.locator(".line")).toHaveText(main.hero);
    // With scripts, Resume opens a dialog, so it is a button; the others are links.
    await expect(page.locator(".hero .actions").getByRole("button", { name: "Resume" })).toBeInViewport();
    for (const name of ["GitHub", "LinkedIn", "Email"]) {
      const l = page.locator(".hero .actions").getByRole("link", { name });
      await expect(l).toBeInViewport();
    }
    await page.waitForTimeout(2500);
    expect(errs).toEqual([]);
  });
  test("the top of the first project shows at the fold (1440x900)", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const box = await page.locator("[data-wild]").first().boundingBox();
    expect(box.y).toBeLessThan(900 - 40);
  });
  test("email link is built by script and the HTML has no address", async ({ page, request }) => {
    const html = await (await request.get("/")).text();
    expect(html).not.toContain(address);
    await page.goto("/");
    await expect(page.locator(".hero a[data-u]")).toHaveAttribute("href", `mailto:${address}`);
  });
  test("works without JavaScript: content shows and Resume opens the PDF", async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Selected work" })).toBeVisible();
    await expect(page.locator("a[data-resume]")).toHaveAttribute("href", `/resume/${resumeFile(main.resume)}`);
    await expect(page.locator(".noscript-hint")).toBeVisible();
    await ctx.close();
  });
});

test.describe("resume sheet (G5)", () => {
  test("opens, offers new tab and download with the right name, closes with Escape", async ({ page }) => {
    await page.goto("/");
    const btn = page.locator(".hero a[data-resume]");
    await btn.click();
    const sheet = page.locator("dialog#resume");
    await expect(sheet).toBeVisible();
    await opaque(sheet);
    const tab = sheet.getByRole("link", { name: "Open in new tab" });
    await expect(tab).toHaveAttribute("target", "_blank");
    await expect(tab).toHaveAttribute("href", `/resume/${resumeFile("ai-tooling")}`);
    const dl = sheet.getByRole("link", { name: "Download" });
    await expect(dl).toHaveAttribute("download", "TonyWong_Resume.pdf");
    const [download] = await Promise.all([page.waitForEvent("download"), dl.click()]);
    expect(download.suggestedFilename()).toBe("TonyWong_Resume.pdf");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden({ timeout: 10000 });
    await expect(btn).toBeFocused();
  });
  test("Space and Enter on the Resume button open the sheet", async ({ page }) => {
    await page.goto("/");
    const btn = page.locator(".hero a[data-resume]");
    const sheet = page.locator("dialog#resume");
    for (const key of ["Space", "Enter"]) {
      await btn.focus();
      await page.keyboard.press(key);
      await expect(sheet).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden({ timeout: 10000 });
    }
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });
  test("close button and backdrop click close it", async ({ page }) => {
    await page.goto("/");
    const sheet = page.locator("dialog#resume");
    await page.locator(".hero a[data-resume]").click();
    await opaque(sheet);
    await page.getByRole("button", { name: "Close resume" }).click();
    await expect(sheet).toBeHidden({ timeout: 10000 });
    await page.locator(".hero a[data-resume]").click();
    await opaque(sheet);
    // Light dismiss: on a starved runner the first click can land before the page handles
    // pointer events again; a person would click once more, so the test does too.
    await expect(async () => {
      await page.mouse.click(5, 5);
      await expect(sheet).toBeHidden({ timeout: 3000 });
    }).toPass({ timeout: 20000 });
  });
  test("manifest lists the role versions and each PDF carries its version", async ({ request }) => {
    const m = await (await request.get("/resume/manifest.json")).json();
    expect(m.versions.map((v) => v.id)).toEqual(["ai-tooling", "backend", "infra"]);
    for (const v of m.versions) {
      const pdf = await (await request.get(`/resume/${v.file}`)).body();
      const txt = pdf.toString("latin1");
      const hex = (s) => "FEFF" + [...s].map((c) => c.charCodeAt(0).toString(16).padStart(4, "0").toUpperCase()).join("");
      expect(txt.includes(hex(v.version)) || txt.includes(`(${v.version}`)).toBe(true);
      expect(txt.includes(hex("Tony Wong")) || txt.includes("(Tony Wong")).toBe(true);
      const img = await request.get(`/resume/${v.preview[0]}`);
      expect(img.headers()["content-type"]).toContain("image/webp");
    }
  });
  test("a browser with no PDF viewer shows the page pictures in the sheet", async ({ browser }) => {
    const ctx = await browser.newContext();
    await ctx.addInitScript(() => Object.defineProperty(navigator, "pdfViewerEnabled", { get: () => false }));
    const page = await ctx.newPage();
    await page.goto("/");
    await page.locator(".hero a[data-resume]").click();
    const sheet = page.locator("dialog#resume");
    await expect(sheet.locator("iframe")).toHaveCount(0);
    const img = sheet.locator(".pdf-fallback img").first();
    await expect(img).toBeVisible();
    await expect(img).toHaveAttribute("alt", /resume of Tony Wong/);
    expect(await img.evaluate((i) => i.complete && i.naturalWidth)).toBeGreaterThan(1000);
    await ctx.close();
  });
  test("a browser with a PDF viewer gets the PDF inline, over the pictures", async ({ browser }) => {
    const ctx = await browser.newContext();
    await ctx.addInitScript(() => Object.defineProperty(navigator, "pdfViewerEnabled", { get: () => true }));
    const page = await ctx.newPage();
    await page.goto("/");
    await page.locator(".hero a[data-resume]").click();
    const f = page.locator("dialog#resume iframe");
    await expect(f).toHaveAttribute("src", `/resume/${resumeFile("ai-tooling")}#view=FitH&toolbar=0&navpanes=0`);
    await expect(page.locator("dialog#resume .pdf-fallback")).toBeHidden();
    await ctx.close();
  });
});

test.describe("work cards and case studies (G4)", () => {
  for (const id of main.work) {
    test(`the name ${id} opens its case study and returns focus`, async ({ page }) => {
      await page.goto("/");
      const btn = page.getByRole("button", { name: work[id].title, exact: true });
      await btn.click();
      const d = page.locator(`dialog#case-${id}`);
      await expect(d).toBeVisible();
      await opaque(d);
      await expect(d.getByRole("heading", { level: 2 })).toHaveText(work[id].title);
      await expect(d.locator(".case-sum")).toHaveText(work[id].oneLine);
      // The page shows the project at work, so its sheet has the full case study open.
      for (const h of ["Problem", "What I built", "How it works"]) await expect(d.getByRole("heading", { name: h })).toBeVisible();
      await expect(d.locator(".case-more ul").first().locator("li")).toHaveCount(work[id].how.length);
      if (work[id].depth?.length) await expect(d.locator(".case-more ul").nth(1).locator("li")).toHaveText(work[id].depth);
      if (work[id].repo) await expect(d.getByRole("link", { name: "Source on GitHub" })).toHaveAttribute("href", work[id].repo);
      await page.keyboard.press("Escape");
      await expect(d).toBeHidden({ timeout: 10000 });
      await expect(btn).toBeFocused();
    });
  }
  for (const id of cardIds) {
    test(`card ${id} opens its case study and returns focus`, async ({ page }) => {
      await page.goto(cardPage);
      const btn = page.getByRole("button", { name: work[id].title, exact: true });
      await btn.click();
      const d = page.locator(`dialog#case-${id}`);
      await expect(d).toBeVisible();
      await opaque(d);
      await expect(d.getByRole("heading", { level: 2 })).toHaveText(work[id].title);
      // Pass 9: a short case study; the full one opens from a disclosure.
      await expect(d.locator(".case-sum")).toHaveText(work[id].oneLine);
      await d.locator(".case-more summary").click();
      for (const h of ["Problem", "What I built", "How it works"]) await expect(d.getByRole("heading", { name: h })).toBeVisible();
      await expect(d.locator(".case-proof .proof-v")).toHaveText(work[id].proof.value);
      const src = d.locator(".case-src a");
      await expect(src).toHaveAttribute("href", work[id].proof.source.url);
      await expect(src).toContainText(work[id].proof.source.file);
      await expect(src).toContainText(work[id].proof.source.commit.slice(0, 7));
      await expect(d.locator(".case-more ul").first().locator("li")).toHaveCount(work[id].how.length);
      if (work[id].depth?.length) await expect(d.locator(".case-more ul").nth(1).locator("li")).toHaveText(work[id].depth);
      if (work[id].repo) await expect(d.getByRole("link", { name: "Source on GitHub" })).toHaveAttribute("href", work[id].repo);
      await page.keyboard.press("Escape");
      await expect(d).toBeHidden({ timeout: 10000 });
      await expect(btn).toBeFocused();
    });
  }
  test("a case study that opens before the 3D code is ready still closes", async ({ page }) => {
    let send;
    const held = new Promise((done) => (send = done));
    await page.route(/\/cards\.[^/]*\.js/, async (route) => {
      await held;
      await route.continue();
    });
    await page.goto(`/r/${hidden[0].slug}/?gl=1`);
    const cards = page.locator(".card");
    await cards.first().scrollIntoViewIfNeeded();
    const btn = cards.first().getByRole("button");
    const d = page.locator(`dialog#${await btn.getAttribute("commandfor")}`);
    await btn.click();
    await expect(d).toBeVisible();
    send();
    await expect(page.locator(".card.gl")).toHaveCount(await cards.count(), { timeout: 15000 });
    await page.keyboard.press("Escape");
    await expect(d).toBeHidden();
    // The next one is the dive, and it closes too.
    await btn.click();
    await expect(d).toHaveClass(/dive/);
    await d.getByRole("button", { name: /^Close/ }).click();
    await expect(d).toBeHidden({ timeout: 10000 });
  });
  test("cards switch to three.js after load (GPU path)", async ({ page }) => {
    await page.goto(`${cardPage}?gl=1`);
    await page.locator("#work").scrollIntoViewIfNeeded();
    await expect(page.locator(".card.gl")).toHaveCount(CARDS, { timeout: 15000 });
  });
  test("cosmos foil and world: coloured pixels on the plate that change with the tilt", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${cardPage}?gl=1`);
    await page.locator("#work").scrollIntoViewIfNeeded();
    await expect(page.locator(".card.gl")).toHaveCount(CARDS, { timeout: 15000 });
    // Coloured pixels (a channel spread above 40) inside the middle of the first plate.
    const colours = () =>
      page.evaluate(() => {
        const c = document.querySelector(".card .plate-gl");
        const d = c.getContext("2d").getImageData(Math.round(c.width * 0.15), Math.round(c.height * 0.15), Math.round(c.width * 0.7), Math.round(c.height * 0.7)).data;
        const keys = [];
        for (let i = 0; i < d.length; i += 4) {
          const spread = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
          keys.push(spread > 40 ? 1 : 0);
        }
        return keys;
      });
    const plate = await page.locator(".card .plate").first().boundingBox();
    await page.mouse.move(plate.x + plate.width * 0.1, plate.y + plate.height * 0.1, { steps: 4 });
    await page.waitForTimeout(1200);
    const a = await colours();
    await page.mouse.move(plate.x + plate.width * 0.9, plate.y + plate.height * 0.9, { steps: 4 });
    await page.waitForTimeout(1200);
    const b = await colours();
    const on = a.reduce((s, v) => s + v, 0) / a.length;
    expect(on).toBeGreaterThan(0.002);
    // Pass 8: the art window is a world, so the old cap (the plate stays mostly plain) is gone.
    expect(a.some((v, i) => v !== b[i])).toBe(true);
  });
});

test.describe("keyboard (G10)", () => {
  test("tab order and visible focus", async ({ page }) => {
    await page.goto("/");
    const order = [];
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      order.push(await page.evaluate(() => {
        const a = document.activeElement;
        const cs = getComputedStyle(a);
        const after = getComputedStyle(a, "::after");
        const ring = cs.outlineStyle !== "none" || after.outlineStyle !== "none";
        return `${(a.getAttribute("aria-label") || a.textContent).trim()}|${ring}`;
      }));
    }
    const names = order.map((s) => s.split("|")[0]);
    // Pass 9: no season switcher; the light and dark button follows the nav.
    expect(names[4]).toMatch(/^Switch to (light|dark) mode$/);
    expect([...names.slice(0, 4), ...names.slice(5, 9)]).toEqual(["Skip to work", "Work", "About", "Contact", "Resume", "GitHub", "LinkedIn", "Email"]);
    // The first project: its name, its repository, and then the field to try it.
    const { title } = work[main.work[0]];
    expect(names.slice(9, 12)).toEqual([title, `${title} on GitHub`, "A prompt for the spider"]);
    expect(order.every((s) => s.endsWith("|true"))).toBe(true);
  });
  test("skip link moves to the work section", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#work$/);
  });
});

test.describe("modes and seasons (G7)", () => {
  test("system dark by default; toggle switches to light and persists", async ({ browser }) => {
    const ctx = await browser.newContext({ colorScheme: "dark" });
    const page = await ctx.newPage();
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
    await page.getByRole("button", { name: "Switch to light mode" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
    await expect(page.getByRole("button", { name: "Switch to dark mode" })).toBeVisible();
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
    await ctx.close();
  });
  test("system light gives light", async ({ browser }) => {
    const ctx = await browser.newContext({ colorScheme: "light" });
    const page = await ctx.newPage();
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
    await ctx.close();
  });
  for (const [date, season] of [["2026-01-15T12:00:00", "winter"], ["2026-04-10T12:00:00", "spring"], ["2026-07-04T12:00:00", "summer"], ["2026-10-20T12:00:00", "autumn"]]) {
    test(`local date ${date.slice(0, 10)} gives ${season} tokens`, async ({ browser }) => {
      const ctx = await browser.newContext({ colorScheme: "dark" });
      const page = await ctx.newPage();
      await page.clock.setFixedTime(new Date(date));
      await page.goto("/");
      await expect(page.locator("html")).toHaveAttribute("data-season", season);
      const surface = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--surface").trim());
      expect(surface).toBe(palettes[season].dark.surface);
      const bg = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(palettes[season].dark.surface.slice(i, i + 2), 16));
      expect(bg).toBe(`rgb(${r}, ${g}, ${b})`);
      await ctx.close();
    });
  }
  test("?season= overrides the date", async ({ page }) => {
    await page.goto("/?season=summer");
    await expect(page.locator("html")).toHaveAttribute("data-season", "summer");
    await page.goto("/?season=bogus");
    await expect(page.locator("html")).toHaveAttribute("data-season", /^(winter|spring|summer|autumn)$/);
  });
});

// Pass 9: the season switcher is off (site.json "seasonSwitcher": false). The season
// follows the date; ?season= still wins (review and tests).
test.describe("seasons: automatic, no switcher (pass 9)", () => {
  test("no switch button; the date picks the season; a stored choice has no effect", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
    const page = await ctx.newPage();
    const errs = watchErrors(page);
    await page.clock.setFixedTime(new Date("2026-01-15T12:00:00"));
    await page.addInitScript(() => localStorage.setItem("season", "summer"));
    await page.goto("/");
    await expect(page.locator("[data-season-pick]")).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("data-season", "winter");
    const surface = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--surface").trim());
    expect(surface).toBe(palettes.winter.dark.surface);
    await page.clock.setFixedTime(new Date("2026-07-04T12:00:00"));
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-season", "summer");
    expect(errs).toEqual([]);
    await ctx.close();
  });
  test("?season= still picks the season", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-01-15T12:00:00"));
    await page.goto("/?season=autumn");
    await expect(page.locator("html")).toHaveAttribute("data-season", "autumn");
  });
});

test.describe("variants (G6)", () => {
  for (const v of hidden) {
    test(`variant ${v.id} at /r/${v.slug}/ is noindex with its own content`, async ({ page }) => {
      await page.goto(`/r/${v.slug}/`);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
      await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
      await expect(page.locator(".line")).toHaveText(v.hero);
      await expect(page.locator(".hero a[data-resume]")).toHaveAttribute("href", `/resume/${resumeFile(v.resume)}`);
      await expect(page.locator(".about-text p").first()).toHaveText(v.about[0]);
      // The scenes come first, then the cards.
      const titles = await page.locator("#work h3").getByRole("button").allTextContents();
      expect(titles.map((t) => t.trim())).toEqual([...v.work.filter((id) => SCENES.includes(id)), ...cardsOf(v)].map((id) => work[id].title));
    });
  }
  test("main page, sitemap and robots name no hidden path", async ({ request }) => {
    const pages = await Promise.all(["/", "/sitemap.xml", "/robots.txt"].map(async (u) => (await request.get(u)).text()));
    for (const t of pages) for (const s of [...hidden.map((v) => v.slug), reviewSlug]) expect(t).not.toContain(s);
    expect(pages[1]).toContain("<loc>https://tonywonguf.github.io/</loc>");
    expect((pages[1].match(/<loc>/g) || []).length).toBe(1);
  });
  test("main page is indexable with a canonical link", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://tonywonguf.github.io/");
  });
});

test.describe("field (G2, G9)", () => {
  test("starts after load, plays, and draws a frame quickly", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("/?gl=1");
    await expect(page.locator("#field.on")).toHaveCount(1, { timeout: 10000 });
    const r = await page.evaluate(async () => {
      const f = document.getElementById("field").__field;
      const s0 = f.snake.steps;
      let frames = 0;
      const count = () => { frames++; requestAnimationFrame(count); };
      requestAnimationFrame(count);
      // About 4 steps per second, and a short stop after each meal.
      await new Promise((res) => setTimeout(res, 2500));
      const gl = document.getElementById("field").getContext("webgl2");
      const px = new Uint8Array(4);
      const t0 = performance.now();
      for (let i = 0; i < 20; i++) { f.draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
      return { frames, steps: f.snake.steps - s0, ms: (performance.now() - t0) / 20, tiles: f.tiles };
    });
    expect(r.steps, `${r.frames} browser frames in 2.5 s, ${r.ms.toFixed(1)} ms for each field frame`).toBeGreaterThan(3);
    expect(r.tiles).toBeGreaterThan(1000);
    console.log(`field frame (software GL, CPU): ${r.ms.toFixed(2)} ms at 1920x1080`);
  });
  // Reads the live field canvas and counts the drawn pixels inside a page box.
  const drawnIn = (page, sel) =>
    page.evaluate((sel) => {
      const c = document.getElementById("field");
      const f = c.__field;
      const gl = c.getContext("webgl2");
      f.draw();
      const px = new Uint8Array(c.width * c.height * 4);
      gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let on = 0;
      let all = 0;
      // The box of the text itself (a block can be wider than its text).
      const boxes = [...document.querySelectorAll(sel)].map((e) => {
        const r = document.createRange();
        r.selectNodeContents(e);
        return r.getBoundingClientRect();
      });
      for (const r of boxes)
        for (let y = Math.max(0, Math.floor(r.top / 3)); y < Math.min(c.height, Math.ceil(r.bottom / 3)); y++)
          for (let x = Math.max(0, Math.floor(r.left / 3)); x < Math.min(c.width, Math.ceil(r.right / 3)); x++) {
            all++;
            if (px[((c.height - 1 - y) * c.width + x) * 4 + 3] > 0) on++;
          }
      let total = 0;
      for (let i = 3; i < px.length; i += 4) if (px[i] > 0) total++;
      return { on, all, total };
    }, sel);
  test("calm zones: no texture behind the hero text, the work text or the field note", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/?gl=1");
    await expect(page.locator("#field.on")).toHaveCount(1, { timeout: 10000 });
    await page.waitForTimeout(800);
    const hero = await drawnIn(page, ".hero h1, .hero .line, .hero .sub, .hero .role, .hero .actions > *");
    expect(hero.all).toBeGreaterThan(5000);
    expect(hero.on).toBe(0);
    expect(hero.total).toBeGreaterThan(5000); // the field is on the right
    await page.locator("#work").evaluate((e) => e.scrollIntoView());
    await page.waitForTimeout(400);
    const work = await drawnIn(page, ".work h2, [data-wild] h3, [data-wild] form, [data-wild] [data-talk], .more");
    expect(work.all).toBeGreaterThan(5000);
    expect(work.on).toBe(0);
  });
  for (const [scheme, motion] of [["dark", "no-preference"], ["light", "no-preference"], ["light", "reduce"]]) {
    test(`the field is on the screen, not only in the canvas (${scheme}, motion ${motion})`, async ({ browser }) => {
      // readPixels sees the canvas buffer even when CSS clips the canvas away; a screenshot does not.
      // Reduced motion uses the still canvas, which has its own position.
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: scheme, reducedMotion: motion });
      const page = await ctx.newPage();
      await page.goto("/?gl=1");
      await expect(page.locator("#field.on")).toHaveCount(1, { timeout: 10000 });
      await page.waitForTimeout(1200);
      const png = await page.screenshot({ clip: { x: 820, y: 140, width: 480, height: 400 } });
      const { data } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const bg = [data[0], data[1], data[2]]; // the top left corner is plain surface
      let off = 0;
      for (let i = 0; i < data.length; i += 3)
        if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > 40) off++;
      expect(off / (data.length / 3)).toBeGreaterThan(0.05);
      await ctx.close();
    });
  }
  test("the snake has a face and a planned route; the route reaches the food", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/?gl=1");
    await expect(page.locator("#field.on")).toHaveCount(1, { timeout: 10000 });
    // The route shows after its reveal.
    await expect.poll(() => page.evaluate(() => document.getElementById("field").__field.route), { timeout: 10000 }).toBeGreaterThan(0);
    // The face shows only where the zone is strong; near the hero text the whole snake
    // dissolves. So read frames until the head is in the strong zone (a few seconds at most).
    const read = () => page.evaluate(() => {
      const c = document.getElementById("field");
      const f = c.__field;
      const gl = c.getContext("webgl2");
      f.draw();
      const px = new Uint8Array(c.width * c.height * 4);
      gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const [hx, hy] = f.head;
      const ink = f.colors.ink.map((v) => Math.round(v * 255));
      const acc = f.colors.accent.map((v) => Math.round(v * 255));
      let eyes = 0;
      let head = 0;
      for (let y = Math.floor(hy) - 9; y <= hy + 9; y++)
        for (let x = Math.floor(hx) - 9; x <= hx + 9; x++) {
          if (x < 0 || y < 0 || x >= c.width || y >= c.height) continue;
          const i = ((c.height - 1 - y) * c.width + x) * 4;
          if (px[i + 3] < 250) continue;
          const d = (q) => Math.abs(px[i] - q[0]) + Math.abs(px[i + 1] - q[1]) + Math.abs(px[i + 2] - q[2]);
          if (d(ink) < 12) eyes++;
          if (d(acc) < 12) head++;
        }
      return { eyes, head, route: f.route };
    });
    // Two eyes of 2 x 2 (at least 3 ink pixels: a blink can hide some) on a head tile that is
    // filled solid in the accent colour (pass 5: no round cap in the signal colour).
    let r;
    await expect.poll(async () => {
      r = await read();
      return r.eyes >= 3 && r.head > 25;
    }, { timeout: 20000, intervals: [300] }).toBe(true);
    expect(r.route).toBeGreaterThan(0);
  });
  // The seasonal layer and the snake in every season and mode: no errors, the field shows,
  // and no effect pixel lies on text. The screenshots are kept with the test results.
  for (const season of ["spring", "summer", "autumn", "winter"])
    for (const mode of ["dark", "light"])
      test(`seasonal effect and snake: ${season} ${mode}`, async ({ browser }, info) => {
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: mode });
        const page = await ctx.newPage();
        const errs = watchErrors(page);
        await page.goto(`/?gl=1&season=${season}`);
        await expect(page.locator("#field.on")).toHaveCount(1, { timeout: 10000 });
        await expect(page.locator("html")).toHaveAttribute("data-season", season);
        await expect(page.locator("html")).toHaveAttribute("data-mode", mode);
        await expect(page.locator("#fx.on")).toHaveCount(1);
        await page.waitForTimeout(1500);
        const r = await page.evaluate(() => {
          const c = document.getElementById("fx");
          const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
          let total = 0;
          for (let i = 3; i < d.length; i += 4) if (d[i]) total++;
          const boxes = [...document.querySelectorAll(".hero h1, .hero .line, .hero .sub, .hero .role, .hero .actions > *, header.top a")].map((e) => {
            const r = document.createRange();
            r.selectNodeContents(e);
            return r.getBoundingClientRect();
          });
          let on = 0;
          for (const b of boxes)
            for (let y = Math.max(0, Math.floor(b.top / 3)); y < Math.min(c.height, Math.ceil(b.bottom / 3)); y++)
              for (let x = Math.max(0, Math.floor(b.left / 3)); x < Math.min(c.width, Math.ceil(b.right / 3)); x++)
                if (d[(y * c.width + x) * 4 + 3]) on++;
          return { total, on, share: total / (c.width * c.height) };
        });
        expect(r.on).toBe(0);
        expect(r.total).toBeGreaterThan(0);
        // Sparse: a few dozen pixels, far below one per cent of the canvas.
        expect(r.share).toBeLessThan(0.005);
        const png = await page.screenshot({ clip: { x: 640, y: 80, width: 800, height: 620 } });
        await info.attach(`p4-${season}-${mode}`, { body: png, contentType: "image/png" });
        const { data } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
        const bg = [data[0], data[1], data[2]];
        let off = 0;
        for (let i = 0; i < data.length; i += 3)
          if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > 40) off++;
        expect(off / (data.length / 3)).toBeGreaterThan(0.03);
        expect(errs).toEqual([]);
        await ctx.close();
      });
  test("reduced motion: no seasonal effect layer", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto("/?gl=1");
    await expect(page.locator("#field.on")).toHaveCount(1, { timeout: 10000 });
    await page.waitForTimeout(500);
    await expect(page.locator("#fx")).toHaveCount(0);
    await ctx.close();
  });
  test("phone: the field stays in the band below the actions", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.goto("/?gl=1");
    await expect(page.locator("#field.on")).toHaveCount(1, { timeout: 10000 });
    await page.waitForTimeout(800);
    const text = await drawnIn(page, ".hero h1, .hero .line, .hero .sub, .hero .role, .hero .actions > *");
    expect(text.on).toBe(0);
    expect(text.total).toBeGreaterThan(500);
    expect(await page.evaluate(() => document.getElementById("field").__field.snake)).not.toBeNull();
    await ctx.close();
  });
  test("reduced motion: one still frame, the snake does not move", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto("/");
    await expect(page.locator("#field.on")).toHaveCount(1, { timeout: 10000 });
    const a = await page.evaluate(() => document.getElementById("field").__field.snake.steps);
    await page.waitForTimeout(1000);
    const b = await page.evaluate(() => document.getElementById("field").__field.snake.steps);
    expect(a).toBe(b);
    expect(a).toBeGreaterThan(0);
    await ctx.close();
  });
  test("no WebGL: the page works and logs no error", async ({ browser }) => {
    const ctx = await browser.newContext();
    await ctx.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (t, ...a) {
        return /webgl/.test(t) ? null : orig.call(this, t, ...a);
      };
    });
    const page = await ctx.newPage();
    const errs = watchErrors(page);
    await page.goto(cardPage);
    await page.locator("#work").scrollIntoViewIfNeeded();
    await page.waitForTimeout(2500);
    await expect(page.locator(".card .dots").first()).toBeVisible();
    await expect(page.locator(".card.gl")).toHaveCount(0);
    expect(errs).toEqual([]);
    await ctx.close();
  });

  test("software GL: still field, static card pictures, no three.js download", async ({ page, browserName }) => {
    test.skip(browserName === "webkit", "WebKit hides the name of the GPU, so the page cannot see a software GPU");
    const urls = [];
    page.on("request", (r) => urls.push(r.url()));
    await page.goto(cardPage);
    await expect(page.locator("#field.on")).toHaveCount(1, { timeout: 10000 });
    await expect(page.locator("html")).toHaveAttribute("data-gpu", "soft");
    const a = await page.evaluate(() => document.getElementById("field").__field.snake.steps);
    await page.locator("#work").scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    const b = await page.evaluate(() => document.getElementById("field").__field.snake.steps);
    expect(a).toBe(b);
    await expect(page.locator(".card.gl")).toHaveCount(0);
    expect(urls.some((u) => /cards\./.test(u))).toBe(false);
    // Pass 9: each card shows a still frame of its world (raw WebGL, no three.js): many
    // colors, and the most common color of the art window is the card face.
    await expect(page.locator(".card.drawn")).toHaveCount(CARDS, { timeout: 10000 });
    const read = () =>
      page.evaluate(() => {
        const face = getComputedStyle(document.documentElement).getPropertyValue("--card-face").trim();
        return [...document.querySelectorAll(".card .plate-gl")].map((c) => {
          const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
          const counts = new Map();
          // The art window: the middle of the plate (the canvas is 116% x 120% of it).
          for (let y = Math.round(c.height * 0.38); y < c.height * 0.62; y += 2)
            for (let x = Math.round(c.width * 0.2); x < c.width * 0.8; x += 2) {
              const i = (y * c.width + x) * 4;
              const k = "#" + [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, "0")).join("");
              counts.set(k, (counts.get(k) ?? 0) + 1);
            }
          const top = [...counts].sort((a, b) => b[1] - a[1])[0][0];
          return { colors: counts.size, top, face, sum: d.reduce((a, v, i) => (i % 97 === 0 ? a + v : a), 0) };
        });
      });
    const a1 = await read();
    for (const r of a1) {
      expect(r.colors).toBeGreaterThan(6);
      expect(r.top).toBe(r.face);
    }
    // No loop: the frame does not change; a mode change draws the new colors.
    await page.waitForTimeout(1200);
    expect((await read()).map((r) => r.sum)).toEqual(a1.map((r) => r.sum));
    await page.locator(".mode").click();
    // The cards draw one after another: wait until each one shows the new face color.
    await expect
      .poll(async () => (await read()).every((r, i) => r.top !== a1[i].top && r.top === r.face), { timeout: 10000 })
      .toBe(true);
  });
});

// Pass 6: the cards are measured in all 8 palette and mode combinations: the card vars
// pass the gates, and in the drawn pixels the face stands out from the page and the
// subject marks stand out from the face. The screenshots are kept with the test results.
test.describe("cards: contrast in all 8 combinations (pass 6)", () => {
  for (const season of ["spring", "summer", "autumn", "winter"])
    for (const mode of ["dark", "light"])
      test(`cards: ${season} ${mode}`, async ({ browser }, info) => {
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: mode });
        const page = await ctx.newPage();
        const errs = watchErrors(page);
        await page.goto(`${cardPage}?gl=1&season=${season}`);
        await expect(page.locator("html")).toHaveAttribute("data-mode", mode);
        await page.locator("#work").scrollIntoViewIfNeeded();
        await expect(page.locator(".card.gl")).toHaveCount(CARDS, { timeout: 15000 });
        await page.waitForTimeout(2500);
        const t = palettes[season][mode];
        // The CSS vars are the measured card colors.
        const vars = await page.evaluate(() => {
          const cs = getComputedStyle(document.documentElement);
          const g = (n) => cs.getPropertyValue(n).trim();
          return { face: g("--card-face"), band: g("--card-band"), frame: g("--card-frame"), subject: g("--card-subject"), second: g("--card-second"), text: g("--card-text"), textMuted: g("--card-text-muted") };
        });
        expect(vars).toEqual(cardColors(t));
        expect(cardFails(t, vars)).toEqual([]);
        // The drawn pixels of each card (pass 8: all worlds): the most common color of
        // the window is the face, and enough marks have 3:1 or more against the face.
        for (let k = 0; k < CARDS; k++) {
          const plate = await page.locator(".card .plate").nth(k).boundingBox();
          const shot = await page.screenshot({ clip: { x: plate.x - 24, y: plate.y - 24, width: plate.width + 48, height: plate.height + 48 } });
          await info.attach(`cards-${season}-${mode}-${k}`, { body: shot, contentType: "image/png" });
          const { data, info: im } = await sharp(shot).removeAlpha().raw().toBuffer({ resolveWithObject: true });
          const px = (x, y) => { const i = (y * im.width + x) * 3; return rgbToHex([data[i], data[i + 1], data[i + 2]]); };
          const page0 = px(4, 4);
          const counts = new Map();
          const x0 = Math.round(24 + plate.width * 0.1), x1 = Math.round(24 + plate.width * 0.9);
          const y0 = Math.round(24 + plate.height * 0.3), y1 = Math.round(24 + plate.height * 0.7);
          for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { const c = px(x, y); counts.set(c, (counts.get(c) ?? 0) + 1); }
          const face = [...counts].sort((a, b) => b[1] - a[1])[0][0];
          expect(face).toBe(vars.face);
          expect(contrast(face, page0)).toBeGreaterThanOrEqual(1.25);
          let marks = 0, total = 0;
          for (const [c, n] of counts) { total += n; if (contrast(c, face) >= 3) marks += n; }
          expect(marks / total, `card ${k}`).toBeGreaterThan(0.03);
        }
        expect(errs).toEqual([]);
        await ctx.close();
      });
});

test.describe("hero (pass 6)", () => {
  test("no field note: the box and its text are gone", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".field-note")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText("Behind this page");
  });
  test("the hero line: one sentence per line, and it fits at 320 px", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 320, height: 700 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto("/");
    await expect(page.locator(".line")).toHaveText(main.hero);
    // Tony's words keep their case: the rendered text starts with a lowercase "y"
    // (innerText follows text-transform), and no style changes the case.
    const shown = await page.evaluate(() => {
      const l = document.querySelector(".line");
      const cs = getComputedStyle(l);
      return { text: l.innerText.trim(), tt: cs.textTransform, first: getComputedStyle(l.firstElementChild, "::first-letter").textTransform };
    });
    expect(shown.text.startsWith("y")).toBe(true);
    expect(main.hero.startsWith("yapper")).toBe(true);
    expect(shown.tt).toBe("none");
    expect(shown.first).toBe("none");
    await expect(page.locator(".line > span")).toHaveCount(main.hero.split(/(?<=\.)\s+/).length);
    const r = await page.evaluate(() => {
      const l = document.querySelector(".line");
      const b = l.getBoundingClientRect();
      const spans = [...l.children].map((e) => e.getBoundingClientRect());
      return { sw: document.documentElement.scrollWidth, right: b.right, over: l.scrollWidth - l.clientWidth, tops: spans.map((s) => s.top), maxRight: Math.max(...spans.map((s) => s.right)) };
    });
    expect(r.sw).toBeLessThanOrEqual(320);
    expect(r.over).toBeLessThanOrEqual(0);
    expect(r.maxRight).toBeLessThanOrEqual(320);
    expect(r.tops[1]).toBeGreaterThan(r.tops[0]); // the second sentence starts a new line
    await ctx.close();
  });
});

test.describe("phones (G9)", () => {
  test("390 px: no horizontal scroll, cards in one column, first card tilts not", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.goto("/");
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(sw).toBeLessThanOrEqual(390);
    await page.goto(cardPage);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const boxes = await page.locator(".card").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().x));
    expect(new Set(boxes.map(Math.round)).size).toBe(1);
    await ctx.close();
  });
});

test.describe("about and koi pond (G8)", () => {
  test("the pond loads near the view, uses the page tokens and follows the mode toggle", async ({ page }) => {
    const errs = watchErrors(page);
    const urls = [];
    page.on("request", (r) => urls.push(new URL(r.url()).pathname));
    await page.goto("/?gl=1");
    const fig = page.locator("figure[data-koi-slot]");
    await expect(fig.locator("figcaption .koi-cap-text")).toHaveText("This koi grows from my GitHub activity, rebuilt daily.");
    await expect(fig.locator("figcaption .koi-cap-tag")).toHaveText("koi-grain");
    // Not loaded while far from the view.
    await page.waitForTimeout(1500);
    expect(urls.some((u) => u.startsWith("/pond/koi-pond"))).toBe(false);
    await fig.scrollIntoViewIfNeeded();
    const canvas = fig.locator(".koi-stage canvas");
    await expect(canvas).toHaveCount(1, { timeout: 15000 });
    await expect(fig).toHaveClass(/has-pond/);
    await expect(canvas).toHaveAttribute("role", "img");
    // The stage keeps its size: no layout shift.
    const box = await fig.locator(".koi-stage").boundingBox();
    expect(box.width / box.height).toBeCloseTo(34 / 25, 1);
    // The caption contrast: muted token on the surface, 4.5:1 or more.
    const ratio = await page.evaluate(() => {
      const cs = getComputedStyle(document.documentElement);
      const lum = (hex) => {
        const n = parseInt(hex.trim().slice(1), 16);
        const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
          v /= 255;
          return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
      };
      const a = lum(cs.getPropertyValue("--muted"));
      const b = lum(cs.getPropertyValue("--surface"));
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    });
    expect(ratio).toBeGreaterThanOrEqual(4.5);
    const before = await canvas.evaluate((c) => c.toDataURL());
    await page.locator(".mode").click();
    await page.waitForTimeout(600);
    const after = await canvas.evaluate((c) => c.toDataURL());
    expect(after).not.toBe(before);
    expect(errs).toEqual([]);
  });
});

// Pass 7: a bigger pixel-art pond with a thin rim and a seasonal detail.
const pondBox = (page) =>
  page.evaluate(() => {
    const c = document.querySelector(".koi-stage canvas");
    const k = document.createElement("canvas");
    k.width = c.width;
    k.height = c.height;
    const x = k.getContext("2d");
    x.drawImage(c, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, x1 = -1;
    const colors = new Set();
    for (let y = 0; y < c.height; y++)
      for (let i = 0; i < c.width; i++) {
        const j = (y * c.width + i) * 4;
        if (d[j + 3]) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); colors.add(`${d[j]},${d[j + 1]},${d[j + 2]}`); }
      }
    const r = c.getBoundingClientRect();
    const st = document.querySelector(".koi-stage").getBoundingClientRect();
    const t = document.querySelector(".about-text").getBoundingClientRect();
    return { pondW: ((x1 - x0 + 1) * r.width) / c.width, stageW: st.width, left: st.left, right: innerWidth - st.right, textW: t.width, gap: st.left - t.right, colors: colors.size };
  });
test.describe("koi pond, pass 7", () => {
  test("desktop: the pond is 680 to 720 px wide, and the About text keeps its room", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/?gl=1");
    const fig = page.locator("figure[data-koi-slot]");
    await fig.scrollIntoViewIfNeeded();
    await expect(fig).toHaveClass(/has-pond/, { timeout: 15000 });
    await page.waitForTimeout(500);
    const b = await pondBox(page);
    expect(b.pondW).toBeGreaterThanOrEqual(680);
    expect(b.pondW).toBeLessThanOrEqual(720);
    expect(b.textW).toBeGreaterThanOrEqual(352); // 22rem
    expect(b.gap).toBeGreaterThanOrEqual(48);
    // Flat pixel art: a fixed set of pond colors, not a dither of many.
    expect(b.colors).toBeLessThanOrEqual(24);
  });
  test("phone: the pond is full width with the page margins", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.goto("/?gl=1");
    const fig = page.locator("figure[data-koi-slot]");
    await fig.scrollIntoViewIfNeeded();
    await expect(fig).toHaveClass(/has-pond/, { timeout: 15000 });
    await page.waitForTimeout(500);
    const b = await pondBox(page);
    expect(b.left).toBeGreaterThanOrEqual(16);
    expect(Math.abs(b.left - b.right)).toBeLessThan(2);
    expect(b.pondW).toBeGreaterThanOrEqual(b.stageW * 0.9);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await ctx.close();
  });
  test("the seasonal detail follows the season", async ({ browser }) => {
    // Reduced motion: one still frame, so only the season changes the pixels.
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", colorScheme: "light" });
    const page = await ctx.newPage();
    const errs = watchErrors(page);
    await page.goto("/?season=spring");
    const fig = page.locator("figure[data-koi-slot]");
    await fig.scrollIntoViewIfNeeded();
    await expect(fig).toHaveClass(/has-pond/, { timeout: 15000 });
    await page.waitForTimeout(400);
    const canvas = fig.locator(".koi-stage canvas");
    const shots = { spring: await canvas.evaluate((c) => c.toDataURL()) };
    // No switcher (pass 9): ?season= picks each season.
    for (const season of ["summer", "autumn", "winter"]) {
      await page.goto(`/?season=${season}`);
      await expect(page.locator("html")).toHaveAttribute("data-season", season);
      await fig.scrollIntoViewIfNeeded();
      await expect(fig).toHaveClass(/has-pond/, { timeout: 15000 });
      await page.waitForTimeout(400);
      shots[season] = await canvas.evaluate((c) => c.toDataURL());
    }
    expect(new Set(Object.values(shots)).size).toBe(4);
    expect(errs).toEqual([]);
    await ctx.close();
  });
});

test.describe("page counts (GoatCounter)", () => {
  test("no counter on a local preview, and the page names the endpoint", async ({ page }) => {
    const urls = [];
    page.on("request", (r) => urls.push(r.url()));
    await page.goto("/");
    await expect(page.locator('meta[name="gc-endpoint"]')).toHaveAttribute("content", "https://tonyyywwwong.goatcounter.com/count");
    await page.waitForTimeout(2500);
    expect(urls.some((u) => /goatcounter|gc\.zgo|\/gc\/count\.js/.test(u))).toBe(false);
    await expect(page.locator("script[data-goatcounter]")).toHaveCount(0);
  });
  test("on the public host it loads the self-hosted script after load and counts the variant path", async ({ browser }) => {
    const ctx = await browser.newContext();
    const hits = [];
    // Serve the site as the public host; catch the count request (nothing leaves the machine).
    await ctx.route("https://tonywonguf.github.io/**", async (route) => {
      const u = new URL(route.request().url());
      // Read the body before fulfilling: a response object can be disposed while the route
      // waits. A route that runs after the test ends is ignored.
      try {
        const r = await ctx.request.get(`http://127.0.0.1:4321${u.pathname}`);
        const body = await r.body();
        await route.fulfill({ status: r.status(), headers: r.headers(), body });
      } catch {}
    });
    await ctx.route("https://tonyyywwwong.goatcounter.com/**", (route) => {
      hits.push(route.request().url());
      route.fulfill({ status: 200, body: "" });
    });
    await ctx.route("https://gc.zgo.at/**", (route) => {
      hits.push("third-party:" + route.request().url());
      route.abort();
    });
    const page = await ctx.newPage();
    const v = hidden[0];
    await page.goto(`https://tonywonguf.github.io/r/${v.slug}/`);
    await expect(page.locator("script[data-goatcounter]")).toHaveAttribute("src", "/gc/count.js", { timeout: 10000 });
    await expect(page.locator("script[data-goatcounter]")).toHaveAttribute("data-goatcounter", "https://tonyyywwwong.goatcounter.com/count");
    // count.js skips headless browsers (navigator.webdriver); call the count URL builder to check the path.
    const url = await page.evaluate(() => window.goatcounter.url());
    expect(new URL(url).origin + new URL(url).pathname).toBe("https://tonyyywwwong.goatcounter.com/count");
    expect(new URL(url).searchParams.get("p")).toBe(`/r/${v.slug}/`);
    expect(hits.filter((h) => h.startsWith("third-party"))).toEqual([]);
    await ctx.unrouteAll({ behavior: "ignoreErrors" });
    await ctx.close();
  });
});

test.describe("fonts", () => {
  test("the first screen does not move when the web font replaces the fallback", async ({ browser }) => {
    for (const width of [1350, 1024, 390]) {
      for (const path of ["/", ...hidden.map((v) => `/r/${v.slug}/`)]) {
        const tops = [];
        for (const block of [true, false]) {
          const ctx = await browser.newContext({ viewport: { width, height: 900 } });
          const page = await ctx.newPage();
          if (block) await page.route("**/fonts/*.woff2", (r) => r.abort());
          await page.goto(path);
          await page.evaluate(() => document.fonts.ready);
          tops.push(await page.evaluate(() => [".hero .actions", "#work"].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().top))));
          await ctx.close();
        }
        expect(tops[0], `${path} at ${width}`).toEqual(tops[1]);
      }
    }
  });
  test("every character on every page is in the web font", async ({ page }) => {
    for (const path of ["/", ...hidden.map((v) => `/r/${v.slug}/`)]) {
      await page.goto(path);
      const missing = await page.evaluate(async () => {
        const out = new Set();
        for (const [w, url] of [[400, "/fonts/schibsted-grotesk-400.woff2"], [700, "/fonts/schibsted-grotesk-700.woff2"]]) {
          const f = new FontFace(`SGT${w}`, `url(${url})`);
          await f.load();
          document.fonts.add(f);
          const ctx = document.createElement("canvas").getContext("2d");
          const text = document.body.textContent + [...document.querySelectorAll("[aria-label],[alt],[title]")].map((e) => e.getAttribute("aria-label") || e.getAttribute("alt") || e.title).join("");
          for (const ch of new Set(text.replace(/\s/g, ""))) {
            ctx.font = `40px SGT${w}, monospace`;
            const a = ctx.measureText(ch).width;
            ctx.font = `40px SGT${w}, serif`;
            if (Math.abs(a - ctx.measureText(ch).width) > 0.01) out.add(ch);
          }
        }
        return [...out].join("");
      });
      expect(missing, path).toBe("");
    }
  });
});

test.describe("palette review page (G7)", () => {
  test("is hidden, shows repaired candidates and counts picks", async ({ page }) => {
    await page.goto(`/p/${reviewSlug}/`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    expect(await page.locator(".pr-card").count()).toBeGreaterThan(600);
    await expect(page.locator(".pr-fix").first()).toBeVisible();
    await page.locator('input[name="winter-dark"]').nth(1).check({ force: true });
    await expect(page.locator("#count")).toHaveText("1 of 8 picked");
    expect(JSON.parse(await page.locator("#out").inputValue()).winter.dark.surface).toMatch(/^#/);
  });
  test("shows the 8 chosen sets, each with its seasonal effect", async ({ page }) => {
    await page.goto(`/p/${reviewSlug}/`);
    const live = page.locator(".pr-live");
    await expect(live).toHaveCount(8);
    await live.first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    const drawn = await page.evaluate(() =>
      [...document.querySelectorAll(".pr-live")].slice(0, 2).map((li) => {
        const c = li.querySelector(".pr-fx");
        const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
        return { season: li.dataset.season, mode: li.dataset.mode, n };
      }),
    );
    expect(drawn.map((d) => `${d.season}-${d.mode}`)).toEqual(["winter-light", "winter-dark"]);
    for (const d of drawn) expect(d.n).toBeGreaterThan(0);
    // The tokens on each card are the live set.
    const t = JSON.parse(await live.first().getAttribute("data-tokens"));
    expect(t).toEqual(palettes.winter.light);
  });
});

test.describe("card worlds (pass 8)", () => {
  const ready = async (page, url = `${cardPage}?gl=1`) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(url);
    await page.locator("#work").scrollIntoViewIfNeeded();
    await expect(page.locator(".card.gl")).toHaveCount(CARDS, { timeout: 15000 });
  };
  const pixels = (page, k = 0) =>
    page.evaluate((k) => {
      const c = document.querySelectorAll(".card .plate-gl")[k];
      return Array.from(c.getContext("2d").getImageData(0, 0, c.width, c.height).data.filter((_, i) => i % 16 === 0)).join(",");
    }, k);

  test("one shared WebGL context draws all cards", async ({ page }) => {
    await page.addInitScript(() => {
      window.__gl = [];
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (t, ...a) {
        const r = orig.call(this, t, ...a);
        if (r && /webgl/.test(t) && !window.__gl.some((e) => e.c === this)) window.__gl.push({ c: this, g: r });
        return r;
      };
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${cardPage}?gl=1`);
    await page.locator("#work").scrollIntoViewIfNeeded();
    await expect(page.locator(".card.gl")).toHaveCount(CARDS, { timeout: 15000 });
    await page.waitForTimeout(1500);
    // The field and the pond draw on canvases in the page; the GPU check loses its context.
    // What stays is the one off-page context that the cards share.
    const live = await page.evaluate(() => window.__gl.filter((e) => !e.c.isConnected && !e.g.isContextLost()).length);
    expect(live).toBe(1);
    // Each card draws into a 2D canvas (a copy), never into its own WebGL context.
    const own = await page.evaluate(() => [...document.querySelectorAll(".card canvas")].filter((c) => window.__gl.some((e) => e.c === c)).length);
    expect(own).toBe(0);
  });

  test("the worlds travel on screen, pause off screen, and each card has the scene of its kind", async ({ page }) => {
    await ready(page);
    const travel = () => page.evaluate(() => document.querySelector(".cards").worlds.cards.map((c) => c.travel));
    const scenes = await page.evaluate(() => document.querySelector(".cards").worlds.cards.map((c) => c.plateMat.uniforms.uScene.value));
    expect(scenes).toEqual(cardIds.map((id) => sceneOf(work[id].visual.type)));
    const a = await travel();
    const pa = await pixels(page);
    await page.waitForTimeout(1000);
    const b = await travel();
    b.forEach((v, i) => expect(v - a[i]).toBeGreaterThan(0.5));
    expect(await pixels(page)).not.toBe(pa);
    // Off screen (the cards are near the top, so go to the end): no travel, no draw.
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(400);
    const c = await travel();
    await page.waitForTimeout(1000);
    expect(await travel()).toEqual(c);
  });

  test("reduced motion: one still frame that does not change", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(`${cardPage}?gl=1`);
    await page.locator("#work").scrollIntoViewIfNeeded();
    await expect(page.locator(".card.gl")).toHaveCount(CARDS, { timeout: 15000 });
    const t = await page.evaluate(() => document.querySelector(".cards").worlds.cards.map((c) => c.travel));
    expect(t).toEqual(cardIds.map(() => 21));
    // The first draws come while the page settles (fonts, size); wait for two equal reads.
    let a = await pixels(page, 1);
    await expect.poll(async () => { const b = await pixels(page, 1); const same = b === a; a = b; return same; }, { intervals: [700], timeout: 10000 }).toBe(true);
    await page.waitForTimeout(1200);
    expect(await pixels(page, 1)).toBe(a);
    await ctx.close();
  });

  // Hotfix 2026-12-09 (CI, software GL): a slow page must not starve the field. The worlds
  // back off (half rate, then a still frame), and the snake keeps time, not frames.
  test("a slow page: the worlds back off to a still frame and the snake keeps time", async ({ page }) => {
    await page.addInitScript(() => {
      // Each browser frame takes at least 250 ms (4 fps), as on a very slow software GPU.
      const burn = () => { const t = performance.now(); while (performance.now() - t < 250); requestAnimationFrame(burn); };
      requestAnimationFrame(burn);
    });
    await ready(page);
    const level = () => page.evaluate(() => document.querySelector(".cards").worlds.pace.level);
    await expect.poll(level, { timeout: 15000 }).toBe(2);
    const travel = () => page.evaluate(() => document.querySelector(".cards").worlds.cards.map((c) => c.travel));
    const a = await travel();
    // The plate may still settle (tilt, lift) after the step down; then the frame stays.
    let pa = await pixels(page);
    await expect.poll(async () => { const pb = await pixels(page); const same = pb === pa; pa = pb; return same; }, { intervals: [700], timeout: 10000 }).toBe(true);
    await page.waitForTimeout(1200);
    expect(await pixels(page)).toBe(pa);
    expect(await travel()).toEqual(a);
    // The still frame takes a new palette at once (the loop does not run at level 2).
    const face0 = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--card-face").trim());
    await page.evaluate(() => document.querySelector(".mode").click());
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--card-face").trim())).not.toBe(face0);
    await expect.poll(() => pixels(page), { timeout: 5000 }).not.toBe(pa);
    expect(await travel()).toEqual(a);
    await page.evaluate(() => scrollTo(0, 0));
    await expect(page.locator("#field.on")).toHaveCount(1, { timeout: 15000 });
    const steps = await page.evaluate(async () => {
      const f = document.getElementById("field").__field;
      const s0 = f.snake.steps;
      await new Promise((res) => setTimeout(res, 2500));
      return f.snake.steps - s0;
    });
    // STEP_MS 260: 2.5 s is 9 steps; at 4 fps a frame-tied snake (100 ms a frame) made 3.
    expect(steps).toBeGreaterThan(5);
    await page.locator("#work").scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    expect(await travel()).toEqual(a);
    expect(await level()).toBe(2);
  });

  // Pass 9: the shadow of a lifted card is not cut off, by its canvas or by the page.
  test("hover: the shadow of the lifted card is not clipped", async ({ page }) => {
    await ready(page);
    const plate = await page.locator(".card .plate").nth(1).boundingBox();
    await page.mouse.move(plate.x + plate.width * 0.5, plate.y + plate.height * 0.6);
    await expect.poll(() => page.evaluate(() => document.querySelector(".cards").worlds.cards[1].hover), { timeout: 5000 }).toBeGreaterThan(0.97);
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const card = document.querySelectorAll(".card")[1];
      const c = card.querySelector(".plate-gl");
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      // The alpha on the 2 outer rows and columns of the canvas: the shadow must end inside.
      let edge = 0;
      for (let x = 0; x < c.width; x++) for (const y of [0, 1, c.height - 2, c.height - 1]) edge = Math.max(edge, d[(y * c.width + x) * 4 + 3]);
      for (let y = 0; y < c.height; y++) for (const x of [0, 1, c.width - 2, c.width - 1]) edge = Math.max(edge, d[(y * c.width + x) * 4 + 3]);
      // The shadow is there: alpha below the plate, in the middle.
      const pr = card.querySelector(".plate").getBoundingClientRect();
      const cr = c.getBoundingClientRect();
      const sy = Math.round(((pr.bottom + 4 - cr.top) / cr.height) * c.height);
      const below = d[(sy * c.width + Math.round(c.width / 2)) * 4 + 3];
      // Nothing from outside the card paints over the shadow band under the plate.
      const over = [];
      for (const fx of [0.1, 0.3, 0.5, 0.7, 0.9])
        for (const dy of [2, 6, 10]) {
          const el = document.elementFromPoint(pr.left + pr.width * fx, pr.bottom + dy);
          if (el && !card.contains(el)) over.push(el.className || el.tagName);
        }
      return { edge, below, over };
    });
    expect(r.edge).toBeLessThan(3);
    expect(r.below).toBeGreaterThan(20);
    expect(r.over).toEqual([]);
  });

  test("the loop has no seam: the world at LOOP seconds (unwrapped) is the world at 0", async ({ page, browserName }) => {
    // Mesa, the software GL of WebKit on Linux, rounds a few pixels in a different way at a large
    // offset. A real seam changes most of the picture.
    const limit = browserName === "webkit" ? 0.0001 : 0;
    await ready(page);
    for (let k = 0; k < CARDS; k++) {
      const diff = await page.evaluate(async (k) => {
        const { cards, render } = document.querySelector(".cards").worlds;
        const c = cards[k];
        const pu = c.plateMat.uniforms;
        const read = () => Array.from(c.ctx.getImageData(0, 0, c.out.width, c.out.height).data).join(",");
        const speeds = [0.5, 1.5, 3, 6, 10, 14];
        const at = (time, wrap) => {
          c.x = c.y = c.sy = c.hover = 0;
          for (let i = 0; i < 6; i++) {
            pu.uLay.value[i * 2] = wrap ? 0 : (time * speeds[i]) % 1e9;
            pu.uLay.value[i * 2 + 1] = 0;
          }
          pu.uSteer.value[0] = pu.uSteer.value[1] = 0;
          pu.uTime.value = time;
          // forward() wraps at 2048 (REPEAT); the unit tests show LOOP x FWD_SPEED is a multiple.
          pu.uFwd.value = wrap ? 0 : 2048;
          render(c, true);
          return read();
        };
        at(0, true); // one draw first: the plate comes to rest (no tilt, no lift)
        const zero = at(0, true);
        const loop = at(4096, false); // offsets 2048, 6144, ... (multiples of 2048)
        const a = zero.split(",");
        const b = loop.split(",");
        const far = a.map((v, i) => Math.abs(v - b[i])).filter((d) => d > 0);
        return { share: far.length / a.length, values: far.length, max: Math.max(0, ...far) };
      }, k);
      expect(diff.share, `card ${k}: ${JSON.stringify(diff)}`).toBeLessThanOrEqual(limit);
    }
  });
});

// Pass 9: a click on a card dives into its world (src/scripts/dive.js, src/lib/dive.js).
test.describe("card dive (pass 9)", () => {
  const ready = async (page, url = `${cardPage}?gl=1`) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(url);
    await page.locator("#work").scrollIntoViewIfNeeded();
    await expect(page.locator(".card.gl")).toHaveCount(CARDS, { timeout: 15000 });
    // The cards come after the animal scenes, so a click would scroll the page. Go there first.
    await page.locator(".card").nth(1).evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
  };
  const state = (page) =>
    page.evaluate(() => {
      const w = document.querySelector(".cards").worlds;
      const s = w.dive.state;
      return { on: !!s.c, k: w.cards.indexOf(s.c), log: s.log.slice(), cols: s.cols, rows: s.rows, travel: w.cards.map((c) => c.travel) };
    });
  const id = cardIds[1];

  test("the card grows into its own live world, then Escape returns to the card", async ({ page, browserName }) => {
    await page.addInitScript(() => {
      window.__gl = [];
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (t, ...a) {
        const r = orig.call(this, t, ...a);
        if (r && /webgl/.test(t) && !window.__gl.some((e) => e.c === this)) window.__gl.push({ c: this, g: r });
        return r;
      };
    });
    await ready(page);
    const from = await page.evaluate(() => { const w = document.querySelector(".cards").worlds; return w.dive.from(w.cards[1]); });
    const t0 = (await state(page)).travel[1];
    const btn = page.getByRole("button", { name: work[id].title, exact: true });
    await btn.click();
    const d = page.locator(`dialog#case-${id}`);
    await expect(d).toBeVisible();
    await expect(d).toHaveClass(/dive/);
    // The first frame of the dive is the card's art window (2 CSS px per art pixel).
    await expect.poll(async () => (await state(page)).log.length).toBeGreaterThan(0);
    const s0 = await state(page);
    expect(s0.k).toBe(1);
    const a = s0.log[0];
    expect(Math.abs(a.ax * 2 - from.x)).toBeLessThanOrEqual(3);
    expect(Math.abs(a.ay * 2 - from.y)).toBeLessThanOrEqual(3);
    expect(Math.abs(a.aw * 2 - from.w)).toBeLessThanOrEqual(3);
    expect(Math.abs(a.ah * 2 - from.h)).toBeLessThanOrEqual(3);
    // It grows to the full view.
    await expect.poll(async () => { const s = await state(page); return s.log.at(-1); }, { timeout: 10000 }).toEqual({ ax: 0, ay: 0, aw: 720, ah: 450 });
    const sizes = (await state(page)).log.map((r) => r.aw);
    const times = await page.evaluate(() => { const t = document.querySelector(".cards").worlds.dive.state.trace; return t.map((f) => Math.round(f.t - t[0].t)); });
    // WebKit on a machine with no GPU needs about 770 ms for the first full frame, and the move takes 420 ms.
    const seesMove = browserName !== "webkit";
    if (seesMove) expect(sizes.some((w) => w > a.aw && w < 720), `widths ${sizes.slice(0, 12)} at ${times.slice(0, 12)} ms`).toBe(true);
    // The same world: the card's own uniforms, and the travel goes on from where the card
    // was (no new scene; on a slow page the back-off may hold it still).
    const s1 = await state(page);
    expect(s1.travel[1]).toBeGreaterThanOrEqual(t0);
    expect(s1.travel[1] - t0).toBeLessThan(20);
    // The world is drawn in the dive canvas.
    const lit = await page.evaluate((id) => {
      const c = document.querySelector(`#case-${id} .dive-gl`);
      const p = c.getContext("2d").getImageData(c.width >> 1, c.height >> 1, 1, 1).data;
      return p[3];
    }, id);
    expect(lit).toBe(255);
    // A window smaller than the view shows the world inside it and nothing outside it.
    const part = await page.evaluate(({ id, from }) => {
      const w = document.querySelector(".cards").worlds;
      w.dive.set(from);
      const c = document.querySelector(`#case-${id} .dive-gl`);
      const x = c.getContext("2d");
      const at = (px, py) => x.getImageData(Math.round(px / 2), Math.round(py / 2), 1, 1).data[3];
      const r = { inside: at(from.x + from.w / 2, from.y + from.h / 2), corner: at(from.x + 4, from.y + 4), outside: at(from.x + from.w / 2, from.y + from.h + 40) };
      w.dive.set({ x: 0, y: 0, w: innerWidth, h: innerHeight });
      return r;
    }, { id, from });
    expect(part).toEqual({ inside: 255, corner: 255, outside: 0 });
    // Still one shared WebGL context.
    expect(await page.evaluate(() => window.__gl.filter((e) => !e.c.isConnected && !e.g.isContextLost()).length)).toBe(1);
    // The short case study: what it is, the key number, the links.
    await expect(d.getByRole("heading", { level: 2 })).toHaveText(work[id].title);
    await expect(d.locator(".case-sum")).toHaveText(work[id].oneLine);
    await expect(d.locator(".case-proof .proof-v")).toHaveText(work[id].proof.value);
    await expect(d.getByRole("link", { name: "Source on GitHub" })).toHaveAttribute("href", work[id].repo);
    const n = (await state(page)).log.length;
    await page.keyboard.press("Escape");
    // The reverse move: the window shrinks back to the card, then the dialog closes.
    await expect(d).toBeHidden({ timeout: 10000 });
    await expect(btn).toBeFocused();
    const back = await page.evaluate(() => document.querySelector(".cards").worlds.dive.state.log.slice());
    if (seesMove) expect(back.slice(n - 1).some((r) => r.aw < 720 && r.aw > a.aw)).toBe(true);
    await expect.poll(async () => (await state(page)).on).toBe(false);
    // The cards draw again (the renderer is back at the card size).
    const drawn = await page.evaluate(() => {
      const c = document.querySelectorAll(".card .plate-gl")[1];
      return c.getContext("2d").getImageData(c.width >> 1, c.height >> 1, 1, 1).data[3];
    });
    expect(drawn).toBe(255);
  });

  test("the back button, the close button and a click outside the panel return", async ({ page }) => {
    await ready(page);
    const btn = page.getByRole("button", { name: work[id].title, exact: true });
    const d = page.locator(`dialog#case-${id}`);
    const url = page.url();
    await btn.click();
    await expect(d).toBeVisible();
    await page.goBack();
    await expect(d).toBeHidden({ timeout: 10000 });
    expect(page.url()).toBe(url);
    await btn.click();
    await expect(d).toBeVisible();
    await page.waitForTimeout(600);
    await d.getByRole("button", { name: `Close ${work[id].title}` }).click();
    await expect(d).toBeHidden({ timeout: 10000 });
    await btn.click();
    await expect(d).toBeVisible();
    await page.waitForTimeout(600);
    await page.mouse.click(120, 450); // on the world, left of the panel
    await expect(d).toBeHidden({ timeout: 10000 });
    // No dive entry is left in the history.
    expect(await page.evaluate(() => history.state?.dive ?? null)).toBe(null);
    await expect.poll(async () => (await state(page)).on).toBe(false);
  });

  test("after the dive the card draws the same frame as before", async ({ page }) => {
    await ready(page);
    // A fixed frame: the uniforms set by hand (as in the seam test), drawn raw.
    const frame = () =>
      page.evaluate(() => {
        const { cards, render } = document.querySelector(".cards").worlds;
        const c = cards[1];
        const pu = c.plateMat.uniforms;
        c.x = c.y = c.sy = c.hover = c.tx = c.ty = c.th = 0;
        for (let i = 0; i < 12; i++) pu.uLay.value[i] = 0;
        pu.uSteer.value[0] = pu.uSteer.value[1] = 0;
        pu.uTime.value = 5;
        pu.uFwd.value = 12.5;
        render(c, true);
        return Array.from(c.ctx.getImageData(0, 0, c.out.width, c.out.height).data.filter((_, i) => i % 8 === 0)).join(",");
      });
    const before = await frame();
    const btn = page.getByRole("button", { name: work[id].title, exact: true });
    await btn.click();
    const d = page.locator(`dialog#case-${id}`);
    await expect(d).toBeVisible();
    await expect.poll(async () => (await state(page)).log.at(-1)?.aw, { timeout: 10000 }).toBe(720);
    await page.keyboard.press("Escape");
    await expect(d).toBeHidden({ timeout: 10000 });
    await expect.poll(async () => (await state(page)).on).toBe(false);
    expect(await frame()).toBe(before);
  });

  test("keyboard: Enter dives, focus stays in the dive, Escape returns focus", async ({ page }) => {
    await ready(page);
    const btn = page.getByRole("button", { name: work[id].title, exact: true });
    await btn.focus();
    await page.keyboard.press("Enter");
    const d = page.locator(`dialog#case-${id}`);
    await expect(d).toBeVisible();
    // The panel: close, the source link, Source on GitHub, the full case study.
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press("Tab");
      expect(await page.evaluate((id) => document.getElementById(`case-${id}`).contains(document.activeElement), id)).toBe(true);
    }
    // The full case study opens from the keyboard too.
    await d.locator(".case-more summary").focus();
    await page.keyboard.press("Enter");
    for (const h of ["Problem", "What I built", "How it works"]) await expect(d.getByRole("heading", { name: h })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(d).toBeHidden({ timeout: 10000 });
    await expect(btn).toBeFocused();
  });

  test("reduced motion: a fade, no grow, and a still world", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(`${cardPage}?gl=1`);
    await page.locator("#work").scrollIntoViewIfNeeded();
    await expect(page.locator(".card.gl")).toHaveCount(CARDS, { timeout: 15000 });
    await page.getByRole("button", { name: work[id].title, exact: true }).click();
    const d = page.locator(`dialog#case-${id}`);
    await expect(d).toBeVisible();
    const s = await state(page);
    expect(s.log[0]).toEqual({ ax: 0, ay: 0, aw: 720, ah: 450 });
    expect(s.travel[1]).toBe(21);
    const fade = await d.evaluate((e) => { const cs = getComputedStyle(e); return { p: cs.transitionProperty, t: cs.transitionDuration }; });
    expect(fade.p).toContain("opacity");
    expect(fade.t).toContain("0.2s");
    // The pointer leaves the card when the dialog opens, and that can draw the same frame once more.
    await page.waitForTimeout(300);
    const drawn = (await state(page)).log.length;
    await page.waitForTimeout(800);
    expect((await state(page)).log.length).toBe(drawn); // a still frame: no redraw
    await page.keyboard.press("Escape");
    await expect(d).toBeHidden({ timeout: 10000 });
    await ctx.close();
  });

  test("phone: the dive fills the screen and the panel sits at the bottom", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(`${cardPage}?gl=1`);
    await page.locator(".card").nth(1).scrollIntoViewIfNeeded();
    await expect(page.locator(".card.gl").nth(1)).toHaveCount(1, { timeout: 15000 });
    await page.getByRole("button", { name: work[id].title, exact: true }).tap();
    const d = page.locator(`dialog#case-${id}`);
    await expect(d).toBeVisible();
    await expect.poll(async () => (await state(page)).log.at(-1), { timeout: 10000 }).toEqual({ ax: 0, ay: 0, aw: 195, ah: 422 });
    const box = await d.locator(".case-panel").boundingBox();
    expect(box.y + box.height).toBeGreaterThan(800);
    expect(box.width).toBeGreaterThan(360);
    await page.goBack();
    await expect(d).toBeHidden({ timeout: 10000 });
    await ctx.close();
  });

  // Fix 2026-12-09 (Tony): a scroll during the dive made the return land off the card.
  // The page is locked under the dive, and the return tracks the card each frame.
  const trace = (page) => page.evaluate(() => document.querySelector(".cards").worlds.dive.state.trace.slice());
  const cardRect = (page) => page.evaluate(() => { const w = document.querySelector(".cards").worlds; return w.dive.from(w.cards[1]); });
  // No frame of a move jumps: each step is at most 4.5 times the mean speed of the move
  // (the steepest part of the sheet curve is 4.2 times) for its frame time, plus 4 px.
  const jumps = (frames, from, to, ms) => {
    const D = Math.max(...["x", "y", "w", "h"].map((k) => Math.abs(to[k] - from[k])));
    const bad = [];
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1], b = frames[i];
      const step = Math.max(...["x", "y", "w", "h"].map((k) => Math.abs(b[k] - a[k])));
      const limit = (4.5 * D * Math.max(16.7, b.t - a.t)) / ms + 4;
      if (step > limit) bad.push({ i, step: Math.round(step), limit: Math.round(limit) });
    }
    return bad;
  };
  const lands = (last, card) => ["x", "y", "w", "h"].every((k) => Math.abs(last[k] - card[k]) <= 1);

  test("a wheel scroll during the dive: the page stays, the return lands on the card", async ({ page }) => {
    await ready(page);
    const y0 = await page.evaluate(() => scrollY);
    const cw = await page.evaluate(() => document.documentElement.clientWidth);
    const btn = page.getByRole("button", { name: work[id].title, exact: true });
    await btn.click();
    const d = page.locator(`dialog#case-${id}`);
    await expect.poll(async () => (await state(page)).log.at(-1)?.aw, { timeout: 10000 }).toBe(720);
    // The lock moves nothing (the scrollbar gutter stays).
    expect(await page.evaluate(() => document.documentElement.clientWidth)).toBe(cw);
    await page.mouse.move(300, 450);
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => scrollY)).toBe(y0);
    // A scroll inside the long case study stays in the panel.
    await d.locator(".case-more summary").click();
    const body = d.locator(".case-body");
    const bb = await body.boundingBox();
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.mouse.wheel(0, 3000);
    await expect.poll(() => body.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => scrollY)).toBe(y0);
    const open = await trace(page);
    const n = open.length;
    await page.mouse.move(300, 450);
    await page.keyboard.press("Escape");
    await expect(d).toBeHidden({ timeout: 10000 });
    await expect.poll(async () => (await state(page)).on).toBe(false);
    const card = await cardRect(page);
    const frames = (await trace(page)).slice(n - 1);
    expect(frames.length).toBeGreaterThan(2);
    expect(lands(frames.at(-1), card), JSON.stringify({ last: frames.at(-1), card })).toBe(true);
    expect(jumps(frames, frames[0], card, 360)).toEqual([]);
    expect(await page.evaluate(() => scrollY)).toBe(y0);
    expect(await page.evaluate(() => document.documentElement.classList.contains("dive-open"))).toBe(false);
  });

  test("the card moves during the return: the world still lands on the card where it is now", async ({ page }) => {
    await ready(page);
    await page.getByRole("button", { name: work[id].title, exact: true }).click();
    const d = page.locator(`dialog#case-${id}`);
    await expect.poll(async () => (await state(page)).log.at(-1)?.aw, { timeout: 10000 }).toBe(720);
    const before = await cardRect(page);
    const n = (await trace(page)).length;
    // Right after the return starts (the dialog gets "leaving"), the cards move 60 px, as a
    // layout change or a resize would move them.
    await page.evaluate((id) => {
      const d = document.getElementById(`case-${id}`);
      const mo = new MutationObserver(() => {
        if (!d.classList.contains("leaving")) return;
        mo.disconnect();
        document.querySelector(".cards").style.translate = "60px 40px";
      });
      mo.observe(d, { attributes: true, attributeFilter: ["class"] });
    }, id);
    await page.keyboard.press("Escape");
    await expect(d).toBeHidden({ timeout: 10000 });
    await expect.poll(async () => (await state(page)).on).toBe(false);
    const card = await cardRect(page);
    expect(card.x - before.x).toBeCloseTo(60, 0);
    const frames = (await trace(page)).slice(n);
    expect(frames.length).toBeGreaterThan(1);
    expect(lands(frames.at(-1), card), JSON.stringify({ last: frames.at(-1), card })).toBe(true);
  });

  test("a click during the return dives in again with no jump", async ({ page }) => {
    await ready(page);
    const len = await page.evaluate(() => history.length);
    await page.getByRole("button", { name: work[id].title, exact: true }).click();
    const d = page.locator(`dialog#case-${id}`);
    await expect.poll(async () => (await state(page)).log.at(-1)?.aw, { timeout: 10000 }).toBe(720);
    const n = (await trace(page)).length;
    // A click on the world as soon as the return starts (dispatched in the page from the
    // class change, so it lands during the move also on a slow machine).
    await page.evaluate((id) => {
      const d = document.getElementById(`case-${id}`);
      new MutationObserver((_, ob) => {
        if (!d.classList.contains("leaving")) return;
        ob.disconnect();
        d.querySelector(".dive-gl").dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 200, clientY: 700 }));
      }).observe(d, { attributes: true, attributeFilter: ["class"] });
    }, id);
    await page.keyboard.press("Escape");
    await expect.poll(async () => (await state(page)).log.at(-1)?.aw, { timeout: 10000 }).toBe(720);
    await page.waitForTimeout(600);
    await expect(d).toBeVisible();
    // The back of the return lands async; then the popstate puts the dive entry back.
    await expect.poll(() => page.evaluate(() => history.state?.dive ?? null)).toBe(`case-${id}`);
    const frames = (await trace(page)).slice(n - 1);
    const full = { x: 0, y: 0, w: 1440, h: 900 };
    expect(jumps(frames, full, await cardRect(page), 360)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(d).toBeHidden({ timeout: 10000 });
    // No dive entry stays in the history: the back button does not open a closed dive.
    await expect.poll(() => page.evaluate(() => history.state?.dive ?? null)).toBe(null);
    expect(await page.evaluate(() => history.length)).toBe(len + 1);
  });

  test("a slow page: the return scales one copy of the full view and ends on its last frame", async ({ page }) => {
    await ready(page);
    await page.getByRole("button", { name: work[id].title, exact: true }).click();
    const d = page.locator(`dialog#case-${id}`);
    await expect.poll(async () => (await state(page)).log.at(-1)?.aw, { timeout: 10000 }).toBe(720);
    const n = (await trace(page)).length;
    await page.evaluate((id) => {
      const w = document.querySelector(".cards").worlds, d = document.getElementById(`case-${id}`);
      // The dive back-off as on a slow page (the level only goes up).
      w.dive.state.pace.level = 1;
      // The dive is over when the dialog closes, not one close event later.
      const close = d.close.bind(d);
      d.close = () => {
        close();
        queueMicrotask(() => (window.__endedAtClose = !w.dive.state.c));
      };
    }, id);
    await page.keyboard.press("Escape");
    await expect(d).toBeHidden({ timeout: 10000 });
    expect(await page.evaluate(() => window.__endedAtClose)).toBe(true);
    const frames = (await trace(page)).slice(n);
    // Each frame of the move scales the copy; the last frame (on the card) is the live world.
    expect(frames.length).toBeGreaterThan(1);
    expect(frames.slice(0, -1).map((f) => f.s)).toEqual(frames.slice(0, -1).map(() => true));
    const card = await cardRect(page);
    expect(lands(frames.at(-1), card), JSON.stringify({ last: frames.at(-1), card })).toBe(true);
  });

  test("phone: a touch scroll during the dive moves nothing, the return lands on the card", async ({ browser, browserName }) => {
    test.skip(browserName !== "chromium", "CDP touch gestures");
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(`${cardPage}?gl=1`);
    await page.locator(".card").nth(1).scrollIntoViewIfNeeded();
    await expect(page.locator(".card.gl").nth(1)).toHaveCount(1, { timeout: 15000 });
    const y0 = await page.evaluate(() => scrollY);
    await page.getByRole("button", { name: work[id].title, exact: true }).tap();
    const d = page.locator(`dialog#case-${id}`);
    await expect.poll(async () => (await state(page)).log.at(-1)?.aw, { timeout: 10000 }).toBe(195);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Input.synthesizeScrollGesture", { x: 195, y: 200, yDistance: -300, speed: 1500, gestureSourceType: "touch" });
    await cdp.send("Input.synthesizeScrollGesture", { x: 195, y: 200, yDistance: 300, speed: 1500, gestureSourceType: "touch" });
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => scrollY)).toBe(y0);
    const n = (await trace(page)).length;
    await page.goBack();
    await expect(d).toBeHidden({ timeout: 10000 });
    await expect.poll(async () => (await state(page)).on).toBe(false);
    const card = await cardRect(page);
    const frames = (await trace(page)).slice(n - 1);
    expect(lands(frames.at(-1), card), JSON.stringify({ last: frames.at(-1), card })).toBe(true);
    expect(jumps(frames, frames[0], card, 360)).toEqual([]);
    expect(await page.evaluate(() => scrollY)).toBe(y0);
    await ctx.close();
  });
});

// Hotfix 2026-12-09: a fast touch fling on a phone must not make the snake field jitter.
// Each frame (rAF) compares where the field draws its page content with where the page
// is. A fixed canvas that the main thread redraws for each scroll position lags the page
// in a fling; on a phone the canvas now scrolls with the page. Gate: band error at most
// 1 device px, the field never moves against the scroll. Chromium only (CDP gestures);
// the iPhone profile is the iPhone size and touch in Chromium.
test.describe("field: fast fling on a phone (hotfix)", () => {
  const profiles = {
    android: { viewport: { width: 412, height: 915 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
    iphone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  };
  const pages = ["/", ...hidden.map((v) => `/r/${v.slug}/`)];
  for (const [name, profile] of Object.entries(profiles))
    for (const path of pages)
      test(`${name} ${path}: the field stays in step with the page`, async ({ browser, browserName }) => {
        test.skip(browserName !== "chromium", "CDP scroll gestures");
        const ctx = await browser.newContext(profile);
        await ctx.addInitScript(() => {
          const rec = (window.__rec = { frames: [], drawScroll: null, off: null, on: false });
          const P = WebGL2RenderingContext.prototype;
          const u2 = P.uniform2i;
          P.uniform2i = function (loc, x, y) { if (this.canvas.id === "field") rec.off = y; return u2.call(this, loc, x, y); };
          const da = P.drawArrays;
          P.drawArrays = function (...a) { if (this.canvas.id === "field") rec.drawScroll = scrollY; return da.apply(this, a); };
          const loop = () => {
            const c = document.getElementById("field");
            if (c && rec.on) {
              const r = c.getBoundingClientRect();
              rec.frames.push({ sy: scrollY, top: r.top, off: rec.off, ds: rec.drawScroll, paged: c.classList.contains("paged"), cell: parseFloat(c.style.width) / c.width });
            }
            requestAnimationFrame(loop);
          };
          requestAnimationFrame(loop);
        });
        const page = await ctx.newPage();
        await page.goto(`${path}?gl=1`);
        await page.waitForFunction(() => document.getElementById("field")?.classList.contains("on"), null, { timeout: 20000 });
        await page.waitForTimeout(800);
        const cdp = await ctx.newCDPSession(page);
        const fling = (dy, speed) => cdp.send("Input.synthesizeScrollGesture", { x: 200, y: 600, yDistance: dy, speed, gestureSourceType: "default", preventFling: false });
        await page.evaluate(() => (window.__rec.on = true));
        await fling(-500, 3000);
        await fling(-1400, 6000);
        await fling(1400, 5000); // a reverse fling
        const mid = fling(-1200, 4500);
        await page.waitForTimeout(100);
        await page.setViewportSize({ width: profile.viewport.width, height: profile.viewport.height - 55 }); // the URL bar collapses
        await mid;
        await page.waitForTimeout(300);
        const frames = await page.evaluate(() => window.__rec.frames);
        await ctx.close();
        const H = profile.viewport.height;
        let maxErr = 0, flips = 0, moving = 0, prev = null;
        for (const f of frames.filter((f) => f.sy < H)) {
          const err = f.paged ? f.top + f.sy : f.sy - (f.ds ?? f.sy);
          maxErr = Math.max(maxErr, Math.abs(err) * profile.deviceScaleFactor);
          const pos = f.paged ? f.top : -(f.off ?? 0) * f.cell;
          if (prev && Math.abs(f.sy - prev.sy) > 0.5) {
            moving++;
            if ((pos - prev.pos) * (f.sy - prev.sy) > 0) flips++;
          }
          prev = { ...f, pos };
        }
        expect(moving, "frames with scroll in the hero").toBeGreaterThan(1);
        expect(maxErr, "band error in device px").toBeLessThanOrEqual(1);
        expect(flips, "the field moves against the scroll").toBe(0);
      });
});
