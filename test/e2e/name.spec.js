// The name on the first screen: its own letters, as real text, whole at each width.
import { test, expect } from "@playwright/test";
import { watchErrors } from "./helpers.js";

for (const colorScheme of ["dark", "light"])
  for (const [width, height] of [[320, 640], [390, 844], [430, 932], [1280, 800], [1920, 1080]])
    test(`${width} px, ${colorScheme}: the name has its letters, on whole cells, and fits`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width, height }, colorScheme });
      const page = await ctx.newPage();
      const errs = watchErrors(page);
      await page.goto("/");
      const name = page.getByRole("heading", { level: 1 });
      await expect(name).toHaveAccessibleName("Tony Wong");
      await expect(name).toHaveText("Tony Wong"); // one time, as text that a visitor can select
      await page.evaluate(() => document.fonts.ready);
      const got = await page.evaluate(() => {
        const h = document.querySelector("h1");
        const style = getComputedStyle(h);
        const probe = document.createElement("i");
        probe.style.cssText = "position:absolute;width:calc(100 * var(--c))";
        document.body.append(probe);
        const cell = probe.getBoundingClientRect().width / 100;
        probe.remove();
        const pen = document.createElement("canvas").getContext("2d");
        pen.font = `${style.fontWeight} ${style.fontSize} "Place Name"`;
        const range = document.createRange();
        range.selectNodeContents(h);
        const lines = [...range.getClientRects()].map((r) => [r.left, r.right]);
        const faces = [...document.fonts].filter((f) => f.family.includes("Place Name")).map((f) => f.status);
        return {
          faces, cell, lines, wide: document.documentElement.scrollWidth - innerWidth,
          words: ["Tony", "Wong", "Tony Wong"].map((w) => pen.measureText(w).width / cell),
          text: document.querySelector(".hero-text").getBoundingClientRect().toJSON(),
        };
      });
      expect(got.faces).toEqual(["loaded"]);
      const phone = width < 700;
      const want = phone ? [90, 104, 205] : [117, 134, 266]; // in cells, see SIZES in src/lib/name.js
      got.words.forEach((w, i) => expect(w).toBeCloseTo(want[i], 1));
      expect(got.lines).toHaveLength(phone ? 2 : 1);
      for (const [left, right] of got.lines) {
        expect(left).toBeGreaterThanOrEqual(0);
        expect(right).toBeLessThanOrEqual(width);
      }
      expect(got.wide).toBeLessThanOrEqual(0);
      expect(errs).toEqual([]);
      await ctx.close();
    });
