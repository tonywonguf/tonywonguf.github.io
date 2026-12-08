// Card pictures without three.js (software GL or reduced motion on such devices): the
// same CARD_POINTS particles, drawn once on a 2D canvas, flat. Redrawn on palette change.
import { visualPoints, PLATE_H, isTone, CARD_POINTS, POINT_SIZE } from "../lib/visuals.js";

export function start(cardEls) {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const draw = () => {
    const cs = getComputedStyle(document.documentElement);
    const color = cs.getPropertyValue("--card-subject").trim();
    const color2 = cs.getPropertyValue("--card-second").trim();
    for (const el of cardEls) {
      const c = el.querySelector(".plate-gl");
      const r = c.getBoundingClientRect();
      c.width = Math.round(r.width * dpr);
      c.height = Math.round(r.height * dpr);
      const ctx = c.getContext("2d");
      const pw = c.width / 1.16 / 2;
      const ph = c.height / 1.2 / 2 / PLATE_H;
      const pts = visualPoints(el.dataset.kind, CARD_POINTS, Number(el.dataset.seed) || 1);
      // The same size and alpha rule as the GL points (cards.js): lit points (w = 1) are
      // bigger and solid. The second state (isTone) uses the second card colour.
      for (const [x, y, , w] of pts) {
        const s = POINT_SIZE * (0.7 + 0.5 * w) * dpr;
        ctx.fillStyle = isTone(w) ? color2 : color;
        ctx.globalAlpha = isTone(w) ? 1 : 0.55 + 0.45 * w;
        ctx.fillRect(c.width / 2 + x * pw - s / 2, c.height / 2 - y * ph - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
      el.classList.add("drawn");
    }
  };
  draw();
  addEventListener("palette", draw);
  let t = 0;
  addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(draw, 200);
  });
}
