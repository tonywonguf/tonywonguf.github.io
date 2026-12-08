// Card pictures without three.js (software GL or reduced motion on such devices): the
// same 900 particles, drawn once on a 2D canvas, flat. Redrawn on palette change.
import { visualPoints, PLATE_H, isTone } from "../lib/visuals.js";

export function start(cardEls) {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const draw = () => {
    const cs = getComputedStyle(document.documentElement);
    const color = cs.getPropertyValue("--accent").trim();
    const color2 = cs.getPropertyValue("--signal").trim();
    for (const el of cardEls) {
      const c = el.querySelector(".plate-gl");
      const r = c.getBoundingClientRect();
      c.width = Math.round(r.width * dpr);
      c.height = Math.round(r.height * dpr);
      const ctx = c.getContext("2d");
      const pw = c.width / 1.16 / 2;
      const ph = c.height / 1.2 / 2 / PLATE_H;
      const pts = visualPoints(el.dataset.kind, 900, Number(el.dataset.seed) || 1);
      // Lit points (w = 1) are bigger and solid; quiet points small and faint. The second
      // state (isTone) uses the signal colour.
      for (const [x, y, , w] of pts) {
        const s = (0.7 + 0.8 * w) * dpr;
        ctx.fillStyle = isTone(w) ? color2 : color;
        ctx.globalAlpha = isTone(w) ? 1 : 0.3 + 0.7 * w;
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
