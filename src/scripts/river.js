// Connects the river (miltoast and harness-loop) to the page. The nearest fish come from the
// miltoast engine in WebAssembly; the verdict on a log comes from the gate of harness-loop.
import text from "../content/river.json";
import { TONES, grid } from "../lib/animals/pixel.js";
import { CATCH, FISH } from "../lib/river/layout.js";
import { diving, drift, inPool, jump, lively, plain, point, stepPool, strike } from "../lib/river/pool.js";
import { send, settle, stepDam } from "../lib/river/dam.js";
import { verdict as inWords } from "../lib/river/words.js";
import { createRiver, paintRiver } from "../lib/river/paint.js";
import { loadVectors } from "../lib/vectors.js";

const setText = (e, t) => { if (e.textContent !== t) e.textContent = t; };
const layout = () => (matchMedia("(min-width: 76rem)").matches ? "wide" : "narrow");

export function start(root, { reduced = false } = {}) {
  const $ = (s) => root.querySelector(s);
  const box = $(".wild-scene"), pool = $("[data-pool]"), found = $("[data-found]"), tag = $("[data-fix]"), verdict = $("[data-verdict]"), say = $("[data-say]");
  let v, g, canvas, ctx, img, px, lut, engine, over = false, aim = null, pending = null, turn = 0;

  const shows = [
    { el: pool, wait: 1, run: () => dive(v.L.pool.x1 * 0.4, v.L.pool.top + 62) },
    { el: $("[data-cases]"), wait: 1.6, run: () => go("real") },
  ];
  const tones = () => {
    const css = getComputedStyle(document.documentElement);
    lut = Uint32Array.of(0, ...TONES.map((t) => {
      const c = parseInt(css.getPropertyValue(`--pw-${t}`).trim().slice(1), 16);
      return ((255 << 24) | ((c & 255) << 16) | (c & 0xff00) | (c >> 16)) >>> 0;
    }));
  };
  const draw = () => {
    paintRiver(v, g);
    for (let i = 0; i < g.a.length; i++) px[i] = lut[g.a[i]];
    ctx.putImageData(img, 0, 0);
    const { log, mode } = v.dam, { L } = v;
    const { u } = v.dam;
    tag.hidden = mode === "gone" || mode === "come" || mode === "build" || (mode === "over" && (u < 0.6 || u > 1.4));
    tag.style.left = `clamp(5.2rem, calc(50% + ${(log.x - L.w / 2).toFixed(1)} * var(--c)), 100% - 5.2rem)`;
    tag.style.top = `calc(${(log.y - 7).toFixed(1)} * var(--c))`;
  };
  const mount = () => {
    const kind = layout();
    if (v?.kind === kind) return;
    const call = v?.pool.call ?? true;
    v = createRiver(kind, v?.dam);
    v.pool.call = call;
    aim = pending = null;
    setText(tag, text.next);
    verdict.replaceChildren();
    g = grid(v.L.w, v.L.h);
    canvas?.remove();
    canvas = document.createElement("canvas");
    Object.assign(canvas, { width: g.w, height: g.h });
    canvas.setAttribute("aria-hidden", "true");
    ctx = canvas.getContext("2d");
    img = ctx.createImageData(g.w, g.h);
    px = new Uint32Array(img.data.buffer);
    // The river itself takes a tap too: the log is on it. The pool has its own button.
    canvas.addEventListener("click", () => { shows[1].used = true; go(["real", "lucky"][turn++ % 2]); });
    box.prepend(canvas);
    draw();
    box.classList.add("moving");
  };

  // The clock of a browser has steps of up to 1 ms, so the time is a mean over 3 ms of searches,
  // and the page shows the best of the last four means: the others had to share the processor.
  let ms = 0, runs = 0, means = [], told = 0;
  /** The nearest fish of this moment: a new index, because the fish move. */
  const search = (x, y, now) => {
    if (!engine) return plain(v.pool.f, x, y);
    const ix = engine.createIndex(v.pool.f.map((q) => [q.x, q.y]));
    const t0 = performance.now();
    const hits = ix.nearest(x, y, CATCH);
    ms += performance.now() - t0;
    runs++;
    do {
      while (now && ms < 3) { const t1 = performance.now(); ix.nearest(x, y, CATCH); ms += performance.now() - t1; runs++; }
      if (ms < 3) break;
      means = [...means, ms / runs].slice(-4);
      ms = runs = 0;
      // The first searches run before the browser has its fast code, so they do not show.
      if (means.length === 4 && (now || t0 - told > 1500)) {
        told = t0;
        setText(found, `${FISH.toLocaleString("en-US")} compared in ${Math.min(...means).toFixed(2)} ms`);
      }
    } while (now && means.length < 4);
    ix.free();
    return hits;
  };
  const dive = (x, y) => {
    [x, y] = inPool(v.L, x, y);
    const hits = search(x, y, true);
    if (reduced) { jump(v.pool, x, y, hits); draw(); }
    else strike(v.pool, x, y, hits);
  };
  const cell = (e) => {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * g.w, ((e.clientY - r.top) / r.height) * g.h];
  };
  pool.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { over = true; aim = inPool(v.L, ...cell(e)); } });
  pool.addEventListener("pointerleave", () => { over = false; });
  pool.addEventListener("click", (e) => {
    shows[0].used = true;
    v.pool.call = false;
    if (e.detail) aim = inPool(v.L, ...cell(e));
    dive(...(aim ?? v.pool.aim ?? [v.L.pool.x1 / 2, v.L.pool.top + 50]));
    if (!e.detail) setText(say, `${CATCH} fish caught. ${found.textContent}`);
  });
  pool.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
    if (!step) return;
    e.preventDefault();
    const [x, y] = aim ?? v.pool.aim ?? [v.L.pool.x1 / 2, v.L.pool.top + 50];
    aim = inPool(v.L, x + step[0], y + step[1]);
    over = true;
    if (reduced) { point(v.pool, ...aim, search(...aim)); draw(); }
  });
  pool.addEventListener("blur", () => { over = false; });

  const speak = () => {
    const { word, why } = inWords(v.dam.result);
    const b = document.createElement("b");
    b.textContent = word;
    verdict.replaceChildren(b, ` ${why}`);
  };
  const go = (kind) => {
    if (!send(v.dam, kind)) { pending = kind; return; }
    pending = null;
    verdict.replaceChildren();
    setText(tag, v.dam.result.name);
    if (!reduced) return;
    settle(v.dam);
    speak();
    setText(tag, text.next);
    draw();
  };
  for (const b of root.querySelectorAll("[data-send]")) b.addEventListener("click", () => { shows[1].used = true; go(b.dataset.send); });

  tones();
  mount();
  matchMedia("(min-width: 76rem)").addEventListener("change", mount);
  for (const ev of ["palette", "season"]) addEventListener(ev, () => { tones(); draw(); });
  loadVectors().then((e) => {
    engine = e;
    if (reduced) search(...v.pool.aim, true);
  }).catch(() => {});
  if (reduced) return;

  const frame = (dt) => {
    const p = v.pool;
    if (!diving(p) && !p.load.length && p.bird.mode === "sit") {
      // With no pointer in the water the ring goes its own way.
      const [x, y] = over && aim ? aim : drift(p);
      point(p, x, y, search(x, y));
    }
    stepPool(p, dt);
    const e = stepDam(v.dam, dt * (pending ? 2.5 : 1));
    if (e === "result") speak();
    if (e === "next") setText(tag, text.next);
    if (pending && v.dam.mode === "wait") go(pending);
  };
  let raf = 0, last = 0, on = false, odd = false, rest = 0;
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    raf = 0;
    // A visitor who does nothing sees each animal at work one time.
    for (const s of shows) if (s.on && !s.used && (s.wait -= dt) < 0) { s.used = true; s.run(); }
    // With nothing going on, the river moves at half the rate.
    odd = !odd;
    rest += dt;
    if (odd || lively(v.pool) || v.dam.mode !== "wait") { frame(rest); rest = 0; draw(); }
    run();
  };
  function run() {
    if (raf || document.hidden || !on) return;
    if (performance.now() - last > 200) last = performance.now();
    raf = requestAnimationFrame(loop);
  }
  new IntersectionObserver((es) => {
    on = es.at(-1).isIntersecting;
    run();
  }).observe(box);
  const seen = new IntersectionObserver((es) => { for (const e of es) shows.find((s) => s.el === e.target).on = e.isIntersecting; }, { threshold: 0.9 });
  for (const s of shows) seen.observe(s.el);
  document.addEventListener("visibilitychange", run);
}
