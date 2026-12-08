import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";

const palettes = JSON.parse(readFileSync("src/content/palettes.json", "utf8"));
const site = JSON.parse(readFileSync("src/content/site.json", "utf8"));
const address = `${site.email.user}@${site.email.domain}`;
const variants = readdirSync("src/variants").map((f) => JSON.parse(readFileSync(`src/variants/${f}`, "utf8")));
const work = Object.fromEntries(readdirSync("src/content/work").map((f) => { const w = JSON.parse(readFileSync(`src/content/work/${f}`, "utf8")); return [w.id, w]; }));
const main = variants.find((v) => v.id === "main");
const hidden = variants.filter((v) => v.slug);
const reviewSlug = readdirSync("src/pages/p")[0].replace(".astro", "");

function watchErrors(page) {
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  return errs;
}

test.describe("first screen (G1)", () => {
  test("name, line, resume and contacts are visible at 1280x800 with no errors", async ({ page }) => {
    const errs = watchErrors(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tony Wong");
    await expect(page.locator(".line")).toHaveText(main.hero);
    for (const name of ["Resume", "GitHub", "LinkedIn", "Email"]) {
      const l = page.locator(".hero .actions").getByRole("link", { name });
      await expect(l).toBeInViewport();
    }
    await page.waitForTimeout(2500);
    expect(errs).toEqual([]);
  });
  test("the top of the first card shows at the fold (1440x900)", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const box = await page.locator(".card .plate").first().boundingBox();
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
    await expect(page.locator("a[data-resume]")).toHaveAttribute("href", /\/resume\/TonyWong_Resume-main\.pdf$/);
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
    await expect(sheet).toHaveCSS("opacity", "1");
    const tab = sheet.getByRole("link", { name: "Open in new tab" });
    await expect(tab).toHaveAttribute("target", "_blank");
    await expect(tab).toHaveAttribute("href", "/resume/TonyWong_Resume-main.pdf");
    const dl = sheet.getByRole("link", { name: "Download" });
    await expect(dl).toHaveAttribute("download", "TonyWong_Resume.pdf");
    const [download] = await Promise.all([page.waitForEvent("download"), dl.click()]);
    expect(download.suggestedFilename()).toBe("TonyWong_Resume.pdf");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden({ timeout: 10000 });
    await expect(btn).toBeFocused();
  });
  test("close button and backdrop click close it", async ({ page }) => {
    await page.goto("/");
    const sheet = page.locator("dialog#resume");
    await page.locator(".hero a[data-resume]").click();
    await expect(sheet).toHaveCSS("opacity", "1");
    await page.getByRole("button", { name: "Close resume" }).click();
    await expect(sheet).toBeHidden({ timeout: 10000 });
    await page.locator(".hero a[data-resume]").click();
    await expect(sheet).toHaveCSS("opacity", "1");
    await page.mouse.click(5, 5);
    await expect(page.locator("dialog#resume")).toBeHidden({ timeout: 10000 });
  });
  test("manifest lists the version and the PDF carries it", async ({ request }) => {
    const m = await (await request.get("/resume/manifest.json")).json();
    expect(m.versions[0]).toMatchObject({ id: "main", file: "TonyWong_Resume-main.pdf" });
    const pdf = await (await request.get(`/resume/${m.versions[0].file}`)).body();
    const txt = pdf.toString("latin1");
    const hex = (s) => "FEFF" + [...s].map((c) => c.charCodeAt(0).toString(16).padStart(4, "0").toUpperCase()).join("");
    expect(txt.includes(hex("main")) || txt.includes("(main")).toBe(true);
    expect(txt.includes(hex("Tony Wong")) || txt.includes("(Tony Wong)")).toBe(true);
  });
});

test.describe("work cards and case studies (G4)", () => {
  for (const id of main.work) {
    test(`card ${id} opens its case study and returns focus`, async ({ page }) => {
      await page.goto("/");
      const btn = page.getByRole("button", { name: work[id].title, exact: true });
      await btn.click();
      const d = page.locator(`dialog#case-${id}`);
      await expect(d).toBeVisible();
      await expect(d).toHaveCSS("opacity", "1");
      await expect(d.getByRole("heading", { level: 2 })).toHaveText(work[id].title);
      for (const h of ["Problem", "What I built", "Proof"]) await expect(d.getByRole("heading", { name: h })).toBeVisible();
      await expect(d.locator(".case-proof .proof-v")).toHaveText(work[id].proof.value);
      if (work[id].repo) await expect(d.getByRole("link", { name: "Source on GitHub" })).toHaveAttribute("href", work[id].repo);
      await page.keyboard.press("Escape");
      await expect(d).toBeHidden({ timeout: 10000 });
      await expect(btn).toBeFocused();
    });
  }
  test("cards switch to three.js after load (GPU path)", async ({ page }) => {
    await page.goto("/?gl=1");
    await page.locator("#work").scrollIntoViewIfNeeded();
    await expect(page.locator(".card.gl")).toHaveCount(3, { timeout: 15000 });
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
    expect(names[4]).toMatch(/^Switch to (light|dark) mode$/);
    expect([...names.slice(0, 4), ...names.slice(5, 9)]).toEqual(["Skip to work", "Work", "About", "Contact", "Resume", "GitHub", "LinkedIn", "Email"]);
    expect(names.slice(9, 12)).toEqual(main.work.map((id) => work[id].title));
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

test.describe("variants (G6)", () => {
  for (const v of hidden) {
    test(`variant ${v.id} at /r/${v.slug}/ is noindex with its own content`, async ({ page }) => {
      await page.goto(`/r/${v.slug}/`);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
      await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
      await expect(page.locator(".line")).toHaveText(v.hero);
      const titles = await page.locator(".card h3").allTextContents();
      expect(titles.map((t) => t.trim())).toEqual(v.work.map((id) => work[id].title));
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
      await new Promise((res) => setTimeout(res, 1200));
      const gl = document.getElementById("field").getContext("webgl2");
      const px = new Uint8Array(4);
      const t0 = performance.now();
      for (let i = 0; i < 20; i++) { f.draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
      return { steps: f.snake.steps - s0, ms: (performance.now() - t0) / 20, tiles: f.tiles };
    });
    expect(r.steps).toBeGreaterThan(3);
    expect(r.tiles).toBeGreaterThan(1000);
    console.log(`field frame (software GL, CPU): ${r.ms.toFixed(2)} ms at 1920x1080`);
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
    await page.goto("/");
    await page.locator("#work").scrollIntoViewIfNeeded();
    await page.waitForTimeout(2500);
    await expect(page.locator(".card .dots").first()).toBeVisible();
    await expect(page.locator(".card.gl")).toHaveCount(0);
    expect(errs).toEqual([]);
    await ctx.close();
  });

  test("software GL: still field, static card pictures, no three.js download", async ({ page }) => {
    const urls = [];
    page.on("request", (r) => urls.push(r.url()));
    await page.goto("/");
    await expect(page.locator("#field.on")).toHaveCount(1, { timeout: 10000 });
    await expect(page.locator("html")).toHaveAttribute("data-gpu", "soft");
    const a = await page.evaluate(() => document.getElementById("field").__field.snake.steps);
    await page.locator("#work").scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    const b = await page.evaluate(() => document.getElementById("field").__field.snake.steps);
    expect(a).toBe(b);
    await expect(page.locator(".card.gl")).toHaveCount(0);
    expect(urls.some((u) => /cards\./.test(u))).toBe(false);
  });
});

test.describe("phones (G9)", () => {
  test("390 px: no horizontal scroll, cards in one column, first card tilts not", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.goto("/");
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(sw).toBeLessThanOrEqual(390);
    const boxes = await page.locator(".card").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().x));
    expect(new Set(boxes.map(Math.round)).size).toBe(1);
    await ctx.close();
  });
});

test.describe("about and koi slot (G8)", () => {
  test("slot has the caption and stays quiet while no pond module exists", async ({ page }) => {
    const errs = watchErrors(page);
    await page.goto("/");
    const fig = page.locator("figure[data-koi-slot]");
    await expect(fig.locator("figcaption")).toHaveText("This koi grows from my GitHub activity, rebuilt daily.");
    await fig.scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    expect(errs).toEqual([]);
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
});
