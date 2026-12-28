// Connects the 600 papers of the About section to the page: one canvas, three keys and the
// things in the picture that say a fact. The rules and the picture are in src/lib.
import data from "../content/papers.json";
import { TONES, grid } from "../lib/animals/pixel.js";
import { TOTAL, bump, byHand, createPapers, finished, lively, paintPapers, runScript, settle, sheetAt, stepPapers } from "../lib/animals/papers.js";

const wide = matchMedia("(min-width: 76rem)");

export function start(root, { reduced = false } = {}) {
  const $ = (sel) => root.querySelector(sel);
  const box = $("[data-scene]"), count = $("[data-count]"), line = $("[data-line]");
  const keys = ["one", "run", "again"].map((k) => $(`[data-${k}]`));
  const [one, run, again] = keys;
  const things = [...root.querySelectorAll("[data-fact]")];
  let s, g, canvas, ctx, img, px, lut, shown = -1, was = "", odd = false, on = false, raf = 0, last = 0;

  function readTones() {
    const css = getComputedStyle(document.documentElement);
    lut = Uint32Array.of(0, ...TONES.map((t) => {
      const n = parseInt(css.getPropertyValue(`--pw-${t}`).trim().slice(1), 16);
      return ((255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
    }));
  }
  function draw() {
    s.light = document.documentElement.dataset.mode === "light";
    paintPapers(s, g);
    for (let i = 0; i < g.a.length; i++) px[i] = lut[g.a[i]];
    ctx.putImageData(img, 0, 0);
  }
  /** A new pile, or the same pile in the other layout. */
  function mount(old) {
    s = createPapers(wide.matches ? "wide" : "narrow");
    if (old) {
      // The sheets have other places there, so only their number goes along.
      for (let i = 0; i < old.done - old.queue.length && old.run == null; i++) { byHand(s); settle(s); }
      if (old.run != null) { runScript(s); settle(s); s.run = 9; }
    }
    g = grid(s.L.w, s.L.h);
    canvas?.remove();
    canvas = Object.assign(document.createElement("canvas"), { width: s.L.w, height: s.L.h });
    canvas.setAttribute("aria-hidden", "true");
    canvas.addEventListener("click", touch);
    ctx = canvas.getContext("2d");
    img = ctx.createImageData(s.L.w, s.L.h);
    px = new Uint32Array(img.data.buffer);
    box.prepend(canvas);
    draw();
    box.classList.add("moving");
    words();
  }
  const say = (text, from = null) => {
    if (line.textContent !== text) line.textContent = text;
    for (const t of things) t.classList.toggle("on", t === from);
  };
  const show = (key, yes) => {
    if (key.hidden !== yes) return;
    key.hidden = !yes;
    key.classList.toggle("new", yes);
  };
  /** The count, the line below it and the keys follow the papers. */
  function words() {
    if (s.done !== shown) {
      shown = s.done;
      count.textContent = shown;
    }
    const state = finished(s) ? "end" : s.run != null ? "run" : s.done ? `hand${s.done}` : "start";
    if (state === was) return;
    was = state;
    if (state === "end") say(data.done);
    else if (state === "run" || state === "start") say("");
    else say(`${TOTAL - s.done} ${data.left}`);
    const focus = keys.includes(document.activeElement);
    show(one, !finished(s) && s.run == null);
    show(run, s.done > 0 && !finished(s));
    show(again, finished(s));
    one.classList.toggle("slow", s.done > 0);
    run.classList.toggle("down", s.run != null);
    if (focus && (keys.every((k) => k !== document.activeElement) || document.activeElement.hidden)) (finished(s) ? again : s.done ? run : one).focus({ preventScroll: true });
  }
  function after() {
    if (reduced) settle(s);
    draw();
    words();
    go();
  }
  function touch(e) {
    const r = canvas.getBoundingClientRect();
    const [x, y] = [((e.clientX - r.left) / r.width) * s.L.w, ((e.clientY - r.top) / r.height) * s.L.h];
    const p = sheetAt(s, x, y);
    if (!p || !byHand(s, p)) bump(s, x, y);
    after();
  }
  one.addEventListener("click", () => { byHand(s); after(); });
  run.addEventListener("click", () => { runScript(s); after(); });
  again.addEventListener("click", () => { mount(); after(); });
  for (const t of things) t.addEventListener("click", () => say(data.things[t.dataset.fact].fact, t));

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    raf = 0;
    stepPapers(s, dt);
    words();
    // At rest only the wind and the breath move, so half the rate is sufficient.
    odd = !odd;
    if (odd || lively(s)) draw();
    go();
  }
  function go() {
    if (reduced || raf || !on || document.hidden) return;
    if (performance.now() - last > 200) last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  readTones();
  mount();
  wide.addEventListener("change", () => mount(s));
  for (const ev of ["palette", "season"]) addEventListener(ev, () => { readTones(); draw(); });
  new IntersectionObserver((es) => { on = es.at(-1).isIntersecting; go(); }).observe(box);
  document.addEventListener("visibilitychange", go);
}
