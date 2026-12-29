// Parts that more than one browser test file uses.

/** Collects each script error and each console error of a page. */
export function watchErrors(page) {
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  return errs;
}

/** Waits until the live floor of the first screen runs. */
export const floorIsLive = (page) => page.waitForSelector(".floor.live canvas", { state: "attached", timeout: 15000 });

/**
 * The words of the first screen: for each line of text, the box of its ink (without the empty
 * space that a font has above and below), and for each button its full box. tiles is the
 * number of drawn floor cells in that box, read from the live canvas. The faint tones that a pulse
 * has below the words (PULSE_STRENGTH in src/lib/floor.js: the lines, a raised and a high tile) do
 * not count: test/unit/pulse.test.js has the contrast of the words on them. A word of the top bar is on a
 * solid sign over the floor (bar.spec.js looks at that), so it has none.
 */
export const wordsOnFloor = (page) =>
  page.evaluate(() => {
    const canvas = document.querySelector(".floor canvas");
    const box = canvas.getBoundingClientRect();
    const cell = box.width / canvas.width;
    const px = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
    const faint = [0, 14, 44, 52];
    const found = [...document.querySelectorAll(".hero .btn, .hero .feed-btn > svg, .hero .actions .icon")].map((el) => {
      const { left, right, top, bottom } = el.getBoundingClientRect();
      return { text: el.textContent.trim() || "icon", left, right, top, bottom };
    });
    for (const part of document.querySelectorAll(".top nav, .hero-text")) {
      const walk = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        if (!walk.currentNode.data.trim()) continue;
        const range = document.createRange();
        range.selectNode(walk.currentNode);
        const em = parseFloat(getComputedStyle(walk.currentNode.parentElement).fontSize);
        for (const { left, right, top, bottom } of range.getClientRects())
          found.push({ solid: part.matches(".top nav"), text: walk.currentNode.data.trim(), left, right, top: top + 0.2 * em, bottom: bottom - 0.03 * em });
      }
    }
    for (const w of found) {
      w.tiles = 0;
      if (w.solid) continue;
      for (let y = Math.max(0, Math.floor((w.top - box.top) / cell)); y < Math.min(canvas.height, (w.bottom - box.top) / cell); y++)
        for (let x = Math.max(0, Math.floor((w.left - box.left) / cell)); x < Math.min(canvas.width, (w.right - box.left) / cell); x++)
          if (!faint.includes(px[(y * canvas.width + x) * 4 + 3])) w.tiles++;
    }
    return found;
  });
