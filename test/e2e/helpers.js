// Helpers for the browser tests.

/** The errors of a page, from its scripts and from the console. */
export function watchErrors(page) {
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  return errs;
}

/** Waits until the live floor of the first screen runs. */
export const floorIsLive = (page) => page.waitForSelector(".floor.live canvas", { state: "attached", timeout: 15000 });

/**
 * The words of the first screen: for each text, its box and the number of drawn floor cells
 * in that box, read from the live canvas.
 */
export const wordsOnFloor = (page) =>
  page.evaluate(() => {
    const canvas = document.querySelector(".floor canvas");
    const box = canvas.getBoundingClientRect();
    const cell = box.width / canvas.width;
    const px = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
    const parts = document.querySelectorAll(".top a, .hero h1, .hero .line, .hero .sub, .hero .role, .hero .actions > *, .hero .feed > *");
    return [...parts].flatMap((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return [...range.getClientRects()].map((r) => {
        let tiles = 0;
        for (let y = Math.max(0, Math.floor((r.top - box.top) / cell)); y < Math.min(canvas.height, (r.bottom - box.top) / cell); y++)
          for (let x = Math.max(0, Math.floor((r.left - box.left) / cell)); x < Math.min(canvas.width, (r.right - box.left) / cell); x++)
            if (px[(y * canvas.width + x) * 4 + 3]) tiles++;
        return { text: el.textContent.trim(), tiles, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      });
    });
  });
