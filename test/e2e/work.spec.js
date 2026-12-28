// The work section of the main page: a spider that picks skills, marmots that do tasks, and a
// saola that types what it hears. Each scene works with a finger, a mouse and the keyboard.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { buildIndex, route } from "../../src/lib/router.js";
import { watchErrors } from "./helpers.js";

const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const text = read("src/content/animals.json");
const demo = read("src/content/work-demo.json");
const main = read("src/variants/main.json");
const work = Object.fromEntries(main.work.map((id) => [id, read(`src/content/work/${id}.json`)]));
const ix = buildIndex(read("public/work/skills.json"));
const PROMPTS = text.kumodesu.prompts;
const OWN = "make a powerpoint about whales";
const LONG = "hf cloud sagemaker deployment planner hf cloud sagemaker iam preflight hf cloud sagemaker production defaults";
/** The names that the router gives for a prompt: three at most, the sure ones first. */
const routed = (prompt) => { const r = route(ix, prompt); return [...r.sure, ...r.possible].slice(0, 3).map((h) => h.name).sort(); };

const ideas = text.murmel.more.map((t) => t.title);

const SIZES = [["phone", { width: 390, height: 844 }], ["desktop", { width: 1280, height: 800 }]];
const WAYS = ["finger", "mouse", "keyboard"];
const SLOW = { timeout: 20000 }; // a runner of the gate can be slow
test.describe.configure({ timeout: 90000 });

let errs;
test.beforeEach(({ page }) => { errs = watchErrors(page); });
test.afterEach(() => { expect(errs, "console errors").toEqual([]); });

const scene = (page, id) => page.locator(`[data-wild="${id}"]`);
const prompt = (page) => page.getByRole("textbox", { name: "A prompt for the spider" });
const task = (page) => page.getByRole("textbox", { name: "A task for the marmots" });
const picked = (page) => page.getByRole("list", { name: "Picked skills" }).getByRole("listitem");
/** The names of the picked skills, without the word "maybe" that can follow a name. */
const names = async (page) => (await picked(page).evaluateAll((els) => els.map((e) => e.firstChild.textContent.trim()))).sort();
const none = (page) => scene(page, "kumodesu").locator("[data-none]");
const typed = (page) => scene(page, "saola").locator("[data-typed]");
const heard = (page) => scene(page, "saola").locator("[data-heard]");
const said = (page, id) => scene(page, id).locator("[data-say]");

/** Opens the page with one scene in the middle of the screen, when its script runs. */
async function open(page, id, url = "/") {
  await page.goto(url);
  const s = scene(page, id);
  await s.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect(s.locator("canvas")).toHaveCount(1, SLOW);
  // The list of the skills is there when the script has put its own numbers on the first names.
  if (id === "kumodesu") await expect(picked(page).and(page.locator("[data-i]"))).toHaveCount(routed(PROMPTS[0]).length, SLOW);
  return s;
}
/** Presses a button as a person does it: with a finger, a mouse or the keyboard. */
async function press(way, button) {
  if (way === "finger") return button.tap();
  if (way === "mouse") return button.click();
  await button.focus();
  await button.press("Enter");
}
async function write(way, field, value) {
  await press(way === "keyboard" ? "mouse" : way, field);
  await field.press("ControlOrMeta+a");
  await field.pressSequentially(value, { delay: 5 });
}

for (const [size, viewport] of SIZES)
  for (const way of WAYS)
    test.describe(`${size}, ${way}`, () => {
      test.use({ viewport, hasTouch: way === "finger" });

      test("the spider: a typed prompt gives the skills that the router gives", async ({ page }) => {
        await open(page, "kumodesu");
        await write(way, prompt(page), OWN);
        if (way === "keyboard") await prompt(page).press("Enter");
        await expect(prompt(page)).toHaveValue(OWN); // Enter adds no line
        expect(routed(OWN).length).toBeGreaterThan(0);
        await expect.poll(() => names(page), SLOW).toEqual(routed(OWN));
        await expect(none(page)).toBeHidden();
        await expect(said(page, "kumodesu")).toContainText(routed(OWN)[0]);
      });

      test("the spider: the button types a new prompt and gets its skills", async ({ page }) => {
        await open(page, "kumodesu");
        // Two times: the scene can play one time by itself, so one new prompt is no proof.
        let last = PROMPTS[0];
        for (let i = 0; i < 2; i++) {
          await press(way, page.getByRole("button", { name: text.kumodesu.button }));
          await expect.poll(async () => { const v = await prompt(page).inputValue(); return v !== last && PROMPTS.includes(v); }, SLOW).toBe(true);
          last = await prompt(page).inputValue();
          await expect.poll(() => names(page), SLOW).toEqual(routed(last));
        }
      });

      test("the marmots: a dropped task lands on the hill, and the field asks for the next one", async ({ page }) => {
        const s = await open(page, "murmel");
        await write(way, task(page), "paint the fence");
        await press(way, page.getByRole("button", { name: text.murmel.button }));
        await expect(s.getByText("paint the fence").first()).toBeVisible(SLOW);
        await expect(task(page)).toHaveValue("");
        expect(ideas).toContain(await task(page).getAttribute("placeholder"));
      });

      test("the marmots: an empty field drops the idea that it shows, then shows the next one", async ({ page }) => {
        const s = await open(page, "murmel");
        await expect(task(page)).toHaveAttribute("placeholder", ideas[0]);
        await press(way, page.getByRole("button", { name: text.murmel.button }));
        await expect(s.getByText(ideas[0]).first()).toBeVisible(SLOW);
        await expect(task(page)).toHaveAttribute("placeholder", ideas[1]);
      });

      for (const reply of ["Yes", "No"])
        test(`the marmots: ${reply} lets the work go on, and only Accept ends it`, async ({ page }) => {
          const s = await open(page, "murmel");
          const t = text.murmel.tasks.find((x) => x.ask);
          const button = s.getByRole("button", { name: `${reply}: ${t.ask}` });
          await expect(button).toBeVisible(SLOW);
          await press(way, button);
          await expect(button).toHaveCount(0);
          const accept = s.getByRole("button", { name: `Accept: ${t.title}` });
          await expect(accept).toBeVisible(SLOW);
          await expect(said(page, "murmel")).not.toBeEmpty();
          await press(way, accept);
          await expect(accept).toHaveCount(0);
          // After a key press the focus is on the next thing to do, not lost.
          if (way === "keyboard") expect(await s.evaluate((e) => e.contains(document.activeElement) && document.activeElement.tagName)).toBe("BUTTON");
        });

      test("the saola: it hears while the key is down, and types clean text after that", async ({ page }) => {
        const s = await open(page, "saola");
        const key = s.getByRole("button", { name: text.saola.button });
        if (way === "finger") await key.dispatchEvent("pointerdown", { pointerType: "touch", pointerId: 7, button: 0, isPrimary: true });
        else if (way === "mouse") { await key.hover(); await page.mouse.down(); }
        else { await key.focus(); await page.keyboard.down("Space"); }
        await expect(typed(page)).toBeEmpty();
        // The words come one after the other, as they were said.
        const all = () => heard(page).textContent().then((t) => demo.dictations.find((d) => d.heard === t.trim()));
        await expect.poll(async () => Boolean(await all()), SLOW).toBe(true);
        const d = await all();
        // It waits for the end of the hold, also when all words are there.
        await page.waitForTimeout(900);
        await expect(typed(page)).toBeEmpty();
        if (way === "finger") await key.dispatchEvent("pointerup", { pointerType: "touch", pointerId: 7, button: 0, isPrimary: true });
        else if (way === "mouse") await page.mouse.up();
        else await page.keyboard.up("Space");
        await expect(typed(page)).toHaveText(d.clean, SLOW);
        await expect(s.locator("[data-rec]")).toHaveText(`recorded, ${d.ms} ms`);
        await expect(said(page, "saola")).toHaveText(d.clean);
        // Each word that it corrects stays there, crossed out, with the correct word after it.
        expect(await heard(page).locator("del").count()).toBeGreaterThan(0);
        expect(await heard(page).locator("ins").count()).toBe(await heard(page).locator("del").count());
      });
    });

test.describe("a short press", () => {
  for (const way of WAYS)
    test.describe(way, () => {
      test.use({ viewport: SIZES[0][1], hasTouch: way === "finger" });
      test(`one short press also gives a full sentence (${way})`, async ({ page }) => {
        const s = await open(page, "saola");
        // Two times: the scene can play one time by itself, so one new sentence is no proof.
        let last = await typed(page).textContent();
        for (let i = 0; i < 2; i++) {
          await press(way, s.getByRole("button", { name: text.saola.button }));
          await expect.poll(async () => { const t = await typed(page).textContent(); return t !== last && demo.dictations.some((d) => d.clean === t); }, SLOW).toBe(true);
          last = await typed(page).textContent();
        }
      });
    });
});

test.describe("the spider: a prompt that no skill fits", () => {
  test("hello picks nothing, and the text says so; the next prompt takes the text away", async ({ page }) => {
    await open(page, "kumodesu");
    expect(routed("hello")).toEqual([]);
    await prompt(page).fill("hello");
    await expect(none(page)).toBeVisible(SLOW);
    await expect(none(page)).toHaveText(text.kumodesu.none);
    await expect(picked(page)).toHaveCount(0);
    await expect(said(page, "kumodesu")).toContainText(/nothing fits/i);
    await prompt(page).fill(OWN);
    await expect.poll(() => names(page), SLOW).toEqual(routed(OWN));
    await expect(none(page)).toBeHidden();
  });
  test("an empty field is not a prompt: no picks and no text", async ({ page }) => {
    await open(page, "kumodesu");
    await prompt(page).fill("");
    await expect(picked(page)).toHaveCount(0, SLOW);
    await expect(none(page)).toBeHidden();
  });
  test("a prompt with sure and possible skills marks the possible ones", async ({ page }) => {
    await open(page, "kumodesu");
    const p = PROMPTS.find((x) => route(ix, x).possible.length && route(ix, x).sure.length);
    await prompt(page).fill(p);
    await expect.poll(() => names(page), SLOW).toEqual(routed(p));
    const maybe = route(ix, p).possible.map((h) => h.name);
    for (const li of await picked(page).all()) {
      const name = await li.evaluate((e) => e.firstChild.textContent.trim());
      expect((await li.textContent()).includes("maybe"), name).toBe(maybe.includes(name));
    }
  });
});

test.describe("the marmots: rules of the field", () => {
  test("a dropped task goes to a marmot, which works on it", async ({ page }) => {
    const s = await open(page, "murmel");
    await task(page).fill("paint the fence");
    await task(page).press("Enter");
    // It lies on the grass first. Then it is the work of one marmot, with its criteria.
    await expect(s.locator("[data-job]").filter({ hasText: "paint the fence" })).toBeVisible({ timeout: 25000 });
    await expect(s.getByRole("img", { name: /^\d of \d criteria done$/ }).first()).toBeVisible();
  });
  test("a task is text, not HTML", async ({ page }) => {
    const s = await open(page, "murmel");
    await task(page).fill("<b>bold</b> <img src=x>");
    await task(page).press("Enter");
    await expect(s.getByText("<b>bold</b>").first()).toBeVisible(SLOW);
    await expect(s.locator("b, img[src=x]")).toHaveCount(0);
  });
  test("many tasks at one time: the button stops when the grass is full", async ({ page }) => {
    await open(page, "murmel");
    const button = page.getByRole("button", { name: text.murmel.button });
    for (let i = 0; i < 12 && (await button.isEnabled()); i++) { await task(page).fill(`task ${i}`); await task(page).press("Enter"); }
    await expect(button).toBeDisabled();
  });
});

test.describe("first look, with no script", () => {
  for (const [size, viewport] of SIZES)
    test(`${size}: each scene has its picture and its first state, and no control that does nothing`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport, javaScriptEnabled: false });
      const page = await ctx.newPage();
      await page.goto("/");
      for (const id of main.work) {
        const s = scene(page, id);
        await s.scrollIntoViewIfNeeded();
        await expect(s.getByRole("button", { name: work[id].title, exact: true })).toBeVisible();
        await expect(s.getByText(text[id].line)).toBeVisible();
        await expect(s.getByRole("link", { name: `${work[id].title} on GitHub` })).toHaveAttribute("href", work[id].repo);
        const still = s.locator(".wild-scene > [data-still] img");
        await expect.poll(() => still.evaluate((e) => e.complete && e.naturalWidth), SLOW).toBe(size === "phone" ? 216 : 460);
        await expect(s.locator("canvas")).toHaveCount(0);
      }
      expect(await names(page)).toEqual(routed(PROMPTS[0]));
      // The board starts with one question, one marmot that works, and one that is free.
      const hill = scene(page, "murmel");
      await expect(hill.getByText(text.murmel.tasks.find((t) => t.ask).ask)).toBeVisible();
      await expect(hill.locator("[data-job]").filter({ hasText: /\S/ })).toHaveText([text.murmel.tasks.find((t) => !t.ask).title]);
      await expect(hill.getByRole("img", { name: /^\d of \d criteria done$/ })).toHaveCount(1);
      await expect(typed(page)).toHaveText(demo.dictations[0].clean);
      for (const name of [text.kumodesu.button, text.murmel.button, text.saola.button, "Yes", "No", "Accept"])
        for (const b of await page.locator("[data-wild]").getByRole("button", { name, exact: true }).all()) await expect(b).toBeHidden();
      await expect(prompt(page)).toBeHidden();
      await expect(task(page)).toBeHidden();
      await ctx.close();
    });
});

test.describe("reduced motion", () => {
  for (const [size, viewport] of SIZES)
    test.describe(size, () => {
      test.use({ viewport, contextOptions: { reducedMotion: "reduce" } });

      test("the spider: the picks are there at once", async ({ page }) => {
        await open(page, "kumodesu");
        // One script turn: the press and the look at the result, with no frame between them.
        const got = await scene(page, "kumodesu").locator("[data-next]").evaluate((b) => {
          b.click();
          const s = b.closest("[data-wild]");
          return { prompt: s.querySelector("textarea").value, names: [...s.querySelectorAll("[data-picks] li")].map((e) => e.firstChild.textContent.trim()).sort() };
        });
        expect(got.prompt).toBe(PROMPTS[1]);
        expect(got.names).toEqual(routed(PROMPTS[1]));
      });
      test("the marmots: a dropped task and an answer show their end state at once", async ({ page }) => {
        const s = await open(page, "murmel");
        await task(page).fill("paint the fence");
        // The new task is at its question at once.
        const buttons = await s.locator("[data-drop]").evaluate((f) => { f.requestSubmit(); return [...f.closest("[data-wild]").querySelectorAll("[data-bub] button")].map((x) => x.getAttribute("aria-label")); });
        expect(buttons).toContain(`Yes: ${text.murmel.typed.ask}`);
        const t = text.murmel.tasks.find((x) => x.ask);
        const after = await s.getByRole("button", { name: `Yes: ${t.ask}` }).evaluate((b) => {
          const s = b.closest("[data-wild]");
          b.click();
          return [...s.querySelectorAll("[data-bub] button")].map((x) => x.getAttribute("aria-label"));
        });
        expect(after).not.toContain(`Yes: ${t.ask}`);
        expect(after).toContain(`Accept: ${t.title}`);
      });
      test("the saola: the clean text is there at once", async ({ page }) => {
        const s = await open(page, "saola");
        const got = await s.getByRole("button", { name: text.saola.button }).evaluate((b) => { b.click(); return b.closest("[data-wild]").querySelector("[data-typed]").textContent; });
        expect(got).toBe(demo.dictations[1].clean);
      });
      test("nothing moves by itself", async ({ page }) => {
        for (const id of main.work) {
          const s = await open(page, id);
          const shot = () => s.locator("canvas").evaluate((c) => c.toDataURL());
          const a = await shot();
          await page.waitForTimeout(id === "saola" ? 2200 : 700);
          expect(await shot(), id).toBe(a);
        }
      });
    });
});

test.describe("the page stays steady", () => {
  for (const [size, viewport] of SIZES)
    test.describe(size, () => {
      test.use({ viewport });
      test("no layout shift from the first paint through all three scenes", async ({ page }) => {
        await page.addInitScript(() => {
          window.__shift = [];
          if (PerformanceObserver.supportedEntryTypes?.includes("layout-shift"))
            new PerformanceObserver((l) => {
              // What moves inside a scene is the play itself (names, typed text). The page around it must not move.
              const inScene = (n) => (n?.nodeType === 3 ? n.parentElement : n)?.closest?.("[data-wild]");
              for (const e of l.getEntries()) {
                const at = (e.sources ?? []).map((s) => s.node);
                window.__shift.push({ v: e.value, page: !at.length || at.some((n) => !inScene(n)), at: at.map((n) => inScene(n)?.dataset.wild ?? n?.nodeName) });
              }
            }).observe({ type: "layout-shift", buffered: true });
        });
        await page.goto("/");
        const place = () => page.locator("[data-wild]").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.top + scrollY), Math.round(r.height)]; }));
        const before = await place();
        for (const id of main.work) {
          await scene(page, id).evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
          await expect(scene(page, id).locator("canvas")).toHaveCount(1, SLOW);
          await page.waitForTimeout(300);
        }
        await page.getByRole("button", { name: text.saola.button }).click();
        await page.waitForTimeout(1500);
        // A scene out of view stands still, and WebKit does not scroll to a field that a test fills.
        await scene(page, "kumodesu").evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
        await prompt(page).fill(LONG);
        await expect.poll(() => names(page), SLOW).toEqual(routed(LONG));
        await scene(page, "murmel").evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
        await task(page).fill("a task with a very long name that has 48 letters");
        await task(page).press("Enter");
        await page.waitForTimeout(1500);
        expect(await place()).toEqual(before);
        const shifts = await page.evaluate(() => window.__shift);
        const sum = (list) => list.reduce((a, s) => a + s.v, 0);
        expect(sum(shifts.filter((s) => s.page)), JSON.stringify(shifts)).toBeLessThan(0.01);
        expect(sum(shifts), JSON.stringify(shifts)).toBeLessThan(0.05);
      });
    });

  test.describe("a finger", () => {
    test.use({ viewport: SIZES[0][1], hasTouch: true });
    test("that moves up over a scene scrolls the page", async ({ page, browserName }) => {
      for (const id of main.work) {
        const s = await open(page, id);
        // A browser that has no touch gestures for tests: the rules of the page must let it scroll.
        const lets = await s.evaluate((e) => {
          const bad = [];
          for (const x of [e, ...e.querySelectorAll("canvas, picture, div, p, ul, form")]) if (!/auto|manipulation|pan-y/.test(getComputedStyle(x).touchAction)) bad.push(x.outerHTML.slice(0, 80));
          return bad;
        });
        expect(lets, id).toEqual([]);
        if (browserName !== "chromium") continue;
        const box = await s.locator("canvas").boundingBox();
        const y0 = await page.evaluate(() => scrollY);
        const cdp = await page.context().newCDPSession(page);
        const at = { x: Math.round(box.x + box.width / 2), y: Math.round(Math.min(box.y + box.height * 0.6, 700)) };
        const touch = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: at.x, y }] });
        await touch("touchStart", at.y);
        for (let i = 1; i <= 13; i++) await touch("touchMove", at.y - 20 * i);
        await touch("touchEnd");
        await expect.poll(() => page.evaluate(() => scrollY), id).toBeGreaterThan(y0 + 150);
      }
    });
  });
});

test.describe("all text is inside its box", () => {
  /** Each line of visible text in the scenes, with the box of its element. */
  const lines = (page) =>
    page.locator("[data-wild]").evaluateAll((els) => els.flatMap((root) => {
      const out = [];
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const n = walk.currentNode, e = n.parentElement;
        if (!n.data.trim() || e.closest("[data-say], noscript, style") || !e.checkVisibility({ visibilityProperty: true })) continue;
        const r = document.createRange();
        r.selectNodeContents(n);
        const box = (e.closest("li, button, p, a, h3") ?? e).getBoundingClientRect();
        for (const q of r.getClientRects()) if (q.width > 1) out.push({ text: n.data.trim().slice(0, 40), l: q.left, r: q.right, t: q.top, b: q.bottom, box: [box.left, box.right, box.top, box.bottom] });
      }
      return out;
    }));
  const check = async (page, width) => {
    const out = (await lines(page)).filter((q) => q.l < -0.5 || q.r > width + 0.5 || q.l < q.box[0] - 1.5 || q.r > q.box[1] + 1.5);
    expect(out).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  };
  for (const width of [320, 390, 1280])
    test.describe(`${width} px`, () => {
      test.use({ viewport: { width, height: 800 } });
      test("three long skill names: each on one line, none over another", async ({ page }) => {
        await open(page, "kumodesu");
        expect(routed(LONG)).toHaveLength(3);
        await prompt(page).fill(LONG);
        await expect.poll(() => names(page), SLOW).toEqual(routed(LONG));
        await page.waitForTimeout(600);
        const rows = await picked(page).evaluateAll((els) => els.map((e) => {
          const r = document.createRange();
          r.selectNodeContents(e.firstChild);
          const tops = new Set([...r.getClientRects()].map((q) => Math.round(q.top)));
          const b = e.getBoundingClientRect();
          return { name: e.firstChild.textContent, lines: tops.size, cut: e.scrollWidth > e.clientWidth + 1, box: [b.left, b.right, b.top, b.bottom] };
        }));
        for (const r of rows) { expect(r.lines, r.name).toBe(1); expect(r.cut, r.name).toBe(false); }
        for (const [i, a] of rows.entries())
          for (const b of rows.slice(i + 1)) {
            const over = Math.min(a.box[1], b.box[1]) - Math.max(a.box[0], b.box[0]) > 1 && Math.min(a.box[3], b.box[3]) - Math.max(a.box[2], b.box[2]) > 1;
            expect(over, `${a.name} and ${b.name}`).toBe(false);
          }
        await check(page, width);
      });
      test("the scenes with long texts in them", async ({ page }) => {
        const s = await open(page, "murmel");
        await check(page, width);
        await task(page).fill("a task with a very long name that has 48 letters");
        await task(page).press("Enter");
        await expect(s.getByText("a task with a very long name").first()).toBeVisible(SLOW);
        await page.waitForTimeout(500);
        await check(page, width);
        await scene(page, "saola").evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
        // The scene plays one time by itself.
        await expect.poll(async () => (await typed(page).textContent()) === demo.dictations[1].clean, SLOW).toBe(true);
        await check(page, width);
      });
    });
});
