// Card pictures without three.js (software GL or reduced motion on such devices): the
// same 900 particles, drawn once on a 2D canvas, flat. Redrawn on palette change.
import { visualPoints, PLATE_H } from "../lib/visuals.js";

export function start(cardEls) {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const draw = () => {
    const color = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
    for (const el of cardEls) {
      const c = el.querySelector(".plate-gl");
      const r = c.getBoundingClientRect();
      c.width = Math.round(r.width * dpr);
      c.height = Math.round(r.height * dpr);
      const ctx = c.getContext("2d");
      ctx.fillStyle = color;
      const pw = c.width / 1.16 / 2;
      const ph = c.height / 1.2 / 2 / PLATE_H;
      const pts = visualPoints(el.dataset.kind, 900, Number(el.dataset.seed) || 1, (el.dataset.values || "").split(",").filter(Boolean).map(Number));
      const s = 1.1 * dpr;
      for (const [x, y] of pts) ctx.fillRect(c.width / 2 + x * pw - s / 2, c.height / 2 - y * ph - s / 2, s, s);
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
