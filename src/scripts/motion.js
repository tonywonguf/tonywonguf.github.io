// The life of the one place behind the page: small things in the air that answer to the cursor
// and to the way down, the last place at the lake, and the step into a scene. The pictures and
// the rules are in src/lib/motion; the scroll itself moves the layers (src/styles/motion.css).
import { TONES, grid } from "../lib/animals/pixel.js";
import { HILL } from "../lib/animals/hill.js";
import { add, clear, countOf, createAir, drawOne, KEEP_CLEAR, kindOf, push, stepAir } from "../lib/motion/air.js";
import { createEnd, gaze, paintEnd, ring, scare, send, stepEnd } from "../lib/motion/end.js";
import { cropOf, stepFrom } from "../lib/motion/step.js";

const root = document.documentElement;
const wide = matchMedia("(min-width: 76rem)");
const cell = () => (innerWidth < 600 ? 2 : 3);
const kind = () => (wide.matches ? "wide" : "narrow");

let css = [], lut = new Uint32Array(TONES.length + 1);
function readTones() {
  const st = getComputedStyle(root);
  css = ["", ...TONES.map((t) => st.getPropertyValue(`--pw-${t}`).trim())];
  lut = Uint32Array.of(0, ...css.slice(1).map((c) => {
    const n = parseInt(c.slice(1), 16);
    return ((255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
  }));
}
/** The pictures of the place in the season set that shows now. */
function dress() {
  for (const s of document.querySelectorAll(".deep [data-still] > *")) {
    const at = s.srcset ? "srcset" : "src";
    const url = s.getAttribute(at).replace(/-(winter|spring|summer|autumn)-(dark|light)\.png/, `-${root.dataset.season}-${root.dataset.mode}.png`);
    if (url !== s.getAttribute(at)) s.setAttribute(at, url);
    if (s.loading) s.loading = "eager";
  }
}

export function start({ reduced = false } = {}) {
  readTones();
  dress();
  for (const ev of ["palette", "season"]) addEventListener(ev, () => { readTones(); dress(); });
  cases(reduced);
  const end = lastPlace(reduced);
  if (reduced) return;
  resume();
  const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle("awake", e.isIntersecting)), { rootMargin: "80px" });
  document.querySelectorAll(".water").forEach((w) => io.observe(w));
  air(end);
}

/** Leaves, crumbs, drops and sheets. They fall between the words, never over them or the pond. */
function air(end) {
  const host = document.querySelector("[data-air]");
  if (!host) return;
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  host.append(c);
  const a = createAir();
  let px, raf = 0, last = 0, words = [], hill = [], read = 0, places = [], drawn = false;
  const size = () => {
    px = cell();
    c.width = Math.ceil(innerWidth / px);
    c.height = Math.ceil(innerHeight / px);
    c.style.width = `${c.width * px}px`;
    c.style.height = `${c.height * px}px`;
    read = 0;
  };
  size();
  addEventListener("resize", size);
  const main = document.getElementById("main");
  const box = (e) => {
    const r = e.getBoundingClientRect(), Y = scrollY;
    return r.width > 2 && r.height > 2 && r.bottom > -200 && r.top < innerHeight + 200 && [(r.left - 6) / px, (r.top + Y - 6) / px, (r.right + 6) / px, (r.bottom + Y + 6) / px];
  };
  function measure(now) {
    if (now - read < 500 && read) return;
    read = now;
    const Y = scrollY;
    words = [...main.querySelectorAll(KEEP_CLEAR)].map(box).filter(Boolean);
    hill = [...main.querySelectorAll(".papers-field")].map(box).filter(Boolean);
    const top = (sel) => { const e = document.querySelector(sel); return e ? e.getBoundingClientRect().top + Y : null; };
    const holes = top(".wild-murmel .wild-scene");
    places = [["canopy", top("#work")], ["earth", holes && holes + HILL[kind()].top(0) * px], ["wood", top(".wild-saola")], ["river", top("[data-river]")], ["hill", top("#about")], ["end", top("#contact")]].filter((p) => p[1]);
  }
  const placeAt = (y) => places.findLast((p) => p[1] <= y)?.[0];
  const things = (y) => { const p = placeAt(y); return p && kindOf(p, root.dataset.season, Math.random()); };

  function frame(now) {
    const dt = Math.min(0.06, (now - last) / 1000);
    last = now;
    raf = 0;
    measure(now);
    stepAir(a, dt);
    const Y = Math.round(scrollY / px);
    ctx.clearRect(0, 0, c.width, c.height);
    for (const p of a.list) {
      if (p.y < Y - 8 || p.y > Y + c.height + 8 || !clear(p, words) || (p.fell && !clear(p, hill))) continue;
      drawOne(p, (x, y, w, h, t) => { ctx.fillStyle = css[t]; ctx.fillRect(x, y - Y, w, h); });
    }
    drawn = a.list.length > 0;
    if (drawn && !document.hidden) raf = requestAnimationFrame(frame);
  }
  const wake = () => {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };

  let was = null, gone = 0;
  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const now = performance.now(), x = e.clientX / px, y = (e.clientY + scrollY) / px;
    measure(now);
    const dt = was ? Math.max(8, now - was.t) / 1000 : 1;
    const vx = was ? (x - was.x) / dt : 0, vy = was ? (y - was.y) / dt : 0;
    if (was) gone += Math.hypot(x - was.x, y - was.y);
    was = { x, y, t: now };
    const speed = Math.hypot(vx, vy);
    const go = (v, m) => Math.max(-m, Math.min(m, v * 0.32));
    push(a, x, y, go(vx, 90), go(vy, 70));
    end?.look(e);
    if (gone < 6) return;
    const n = countOf(gone, speed);
    gone = 0;
    const k = things(e.clientY + scrollY);
    if (!k) return;
    const up = k === "crumb" || k === "drop" ? -52 : 0;
    for (let i = 0; i < n; i++) {
      const u = Math.random() * Math.min(dt, 0.1); // back along the way of the cursor
      add(a, k, x - vx * u + (Math.random() - 0.5) * 16, y - vy * u + (Math.random() - 0.5) * 12, go(vx, 60) + (Math.random() - 0.5) * 34, go(vy, 50) + up - Math.random() * 18);
    }
    wake();
  }, { passive: true });
  addEventListener("pointerdown", (e) => {
    measure(performance.now());
    const k = things(e.clientY + scrollY);
    if (!k || root.classList.contains("dive-open")) return;
    for (let i = 0; i < 9; i++) add(a, k, e.clientX / px, (e.clientY + scrollY) / px, (i - 4) * 13, -30 - Math.random() * 46);
    wake();
  }, { passive: true });
  // The way down shakes the place: here and there a leaf, a crumb or a sheet falls.
  let from = scrollY;
  addEventListener("scroll", () => {
    const d = scrollY - from;
    if (Math.abs(d) < 180) return;
    from = scrollY;
    measure(performance.now());
    for (let i = innerWidth < 600 ? 1 : 2; i--; ) {
      const y = scrollY + innerHeight * (0.1 + Math.random() * 0.6), k = things(y);
      if (!k || k === "drop" || k === "spark") continue;
      add(a, k, Math.random() * c.width, y / px, (Math.random() - 0.5) * 20, k === "crumb" ? 20 : 8).fell = true;
    }
    wake();
  }, { passive: true });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && a.list.length) wake(); });
}

/** Contact: one canvas, from the time when the visitor comes near. */
function lastPlace(reduced) {
  const host = document.querySelector("[data-end]");
  const box = host?.querySelector('[data-piece="end"]');
  if (!box) return null;
  let s, g, c, ctx, img, px, on = false, raf = 0, last = 0, due = 0;
  const mount = () => {
    s = createEnd(kind(), { all: reduced });
    g = grid(s.L.w, s.L.h);
    const n = Object.assign(document.createElement("canvas"), { width: g.w, height: g.h });
    (c ?? box.querySelector("picture")).replaceWith(n);
    c = n;
    ctx = c.getContext("2d");
    img = ctx.createImageData(g.w, g.h);
    px = new Uint32Array(img.data.buffer);
    draw();
  };
  function draw() {
    // Only the columns that are on the screen.
    const half = Math.min(g.w / 2, Math.ceil(innerWidth / cell() / 2) + 4);
    s.view = [Math.floor(g.w / 2 - half), Math.ceil(g.w / 2 + half)];
    paintEnd(s, g);
    for (let y = 0; y < g.h; y++) for (let x = s.view[0], i = y * g.w + x; x < s.view[1]; x++, i++) px[i] = lut[g.a[i]];
    ctx.putImageData(img, 0, 0);
  }
  const at = (e) => {
    const r = c.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * g.w, ((e.clientY - r.top) / r.height) * g.h];
  };
  const loop = (now) => {
    raf = 0;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!on || document.hidden) return;
    const r = c.getBoundingClientRect(), k = r.height / g.h;
    stepEnd(s, dt, (innerHeight - r.top - (s.L.ground - 60) * k) / (innerHeight * 0.34));
    if ((due -= dt) <= 0) { due = 0.055; draw(); }
    raf = requestAnimationFrame(loop);
  };
  const run = () => { if (!raf && on && !reduced && s) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  new IntersectionObserver((es) => {
    on = es.at(-1).isIntersecting;
    if (on && !s) mount();
    run();
  }, { rootMargin: "200px" }).observe(host);
  document.addEventListener("visibilitychange", run);
  wide.addEventListener("change", () => s && (mount(), run()));
  for (const ev of ["palette", "season"]) addEventListener(ev, () => s && draw());

  const mail = host.querySelector("[data-mail]");
  const want = (v) => { if (s) { s.want = v; if (reduced) { s.mail = v; draw(); } } };
  for (const ev of ["pointerenter", "focus"]) mail.addEventListener(ev, () => want(1));
  for (const ev of ["pointerleave", "blur"]) mail.addEventListener(ev, () => want(0));
  mail.addEventListener("click", () => { if (s && !reduced) send(s); });
  for (const a of host.querySelectorAll("[data-hello]"))
    for (const ev of ["pointerenter", "focus"]) a.addEventListener(ev, () => { if (s) s.wave[a.dataset.hello] = s.t; });
  if (reduced) return null;
  host.addEventListener("pointerdown", (e) => {
    if (!s || e.target.closest("a")) return;
    const [x, y] = at(e);
    gaze(s, x, y);
    if (y > s.L.lake) ring(s, x, y, 2);
    else { scare(s, x, y); s.wave.one = s.wave.two = s.wave.beaver = s.t; }
  });
  let far = 0, was = [0, 0];
  return {
    look(e) {
      if (!s || !on) return;
      const [x, y] = at(e);
      if (y < 0) return;
      s.look = Math.sign(Math.round((x - s.L.box - s.L.off) / 60));
      gaze(s, x, y);
      scare(s, x, y);
      far += Math.hypot(x - was[0], y - was[1]);
      was = [x, y];
      if (far > 16 && y > s.L.lake + 2) { far = 0; ring(s, x, y, 0.6); }
    },
  };
}

/** A press on the name of a scene: the picture of the scene comes near until it fills the screen. */
function cases(reduced) {
  let now = null, skip = false;
  for (const art of document.querySelectorAll("[data-wild]")) {
    const btn = art.querySelector(".wild-name");
    const d = document.getElementById(`case-${art.dataset.wild}`);
    const c = d?.querySelector(".dive-gl"), x = d?.querySelector(".x");
    if (!c || !(d instanceof HTMLDialogElement) || d.open) continue;
    d.classList.add("dive", "stage");
    for (const b of [btn, x]) { b.removeAttribute("commandfor"); b.removeAttribute("command"); }
    const ctx = c.getContext("2d");
    /** The picture for the screen as it is now, and its way there from the page. */
    const lay = () => {
      const src = art.querySelector(".wild-scene > canvas") ?? art.querySelector(".still");
      const w = src.width || src.naturalWidth, h = src.height || src.naturalHeight;
      const r = src.getBoundingClientRect();
      const k = cropOf(art.dataset.wild, w > 300 ? "wide" : "narrow", [w, h], [innerWidth, innerHeight], cell() * 2);
      c.width = k.w;
      c.height = k.h;
      c.style.cssText = `width:${k.w * k.size}px;height:${k.h * k.size}px;left:${-k.x * k.size}px;top:${-k.y * k.size}px`;
      ctx.imageSmoothingEnabled = false;
      let raf = 0;
      const copy = () => {
        ctx.clearRect(0, 0, k.w, k.h);
        if (art.dataset.wild === "murmel") { ctx.fillStyle = css[TONES.indexOf("g1") + 1]; ctx.fillRect(0, h - 26, k.w, k.h); }
        ctx.drawImage(src, 0, 0, w, h);
        raf = reduced ? 0 : requestAnimationFrame(copy);
      };
      now.stop = () => cancelAnimationFrame(raf);
      copy();
      if (!reduced) now.move = c.animate([{ transform: stepFrom(r, w, k) }, { transform: "none" }], { duration: 460, easing: "cubic-bezier(0.32, 0.72, 0, 1)", fill: "both" });
    };
    const open = () => {
      btn.focus({ preventScroll: true });
      root.classList.add("dive-open");
      d.showModal();
      // Close goes back in the history. The browser must not scroll then: after a turn of the phone,
      // the old place is a different part of the page.
      history.scrollRestoration = "manual";
      history.pushState({ ...history.state, step: d.id }, "");
      history.scrollRestoration = "auto";
      now = { d, stop() {}, turn };
      lay();
      if (reduced) return d.classList.add("in");
      requestAnimationFrame(() => { if (now?.d === d && !now.closing) d.classList.add("in"); });
    };
    // The phone turns, or the window gets a new size: a new picture, and the same way back.
    const turn = () => {
      if (now.closing) return;
      now.turned = true;
      now.stop();
      now.move?.cancel();
      lay();
      now.move?.finish();
    };
    const finish = () => {
      now?.stop();
      now?.move?.cancel();
      now = null;
      d.classList.remove("in");
      root.classList.remove("dive-open");
      if (d.open) d.close();
    };
    const close = ({ pop = false } = {}) => {
      if (now?.d !== d || now.closing) return;
      if (now.turned) {
        // The page has another height now, so the scene can be off the screen. The picture hides the jump.
        btn.scrollIntoView({ block: "center", behavior: "instant" });
        turn();
      }
      now.closing = true;
      if (!pop && history.state?.step === d.id) { skip = true; history.back(); }
      d.classList.remove("in");
      if (!now.move) return finish();
      now.move.updatePlaybackRate(-1.25);
      now.move.play();
      now.move.finished.then(finish, () => {});
    };
    art.shut = close;
    btn.addEventListener("click", () => { if (!now) open(); });
    x.addEventListener("click", () => close());
    d.addEventListener("cancel", (e) => { if (e.target === d) { e.preventDefault(); close(); } });
    d.addEventListener("click", (e) => { if (!e.target.closest(".case-panel")) close(); });
    d.addEventListener("close", () => { if (now?.d === d) finish(); });
  }
  addEventListener("resize", () => now?.turn());
  addEventListener("popstate", () => {
    // WebKit puts the scroll back after this event, so the usual mode waits for the next frames.
    requestAnimationFrame(() => requestAnimationFrame(() => { if (!now || now.closing) history.scrollRestoration = "auto"; }));
    if (skip) { skip = false; return; }
    if (now) document.querySelector(`[data-wild="${now.d.dataset.case}"]`)?.shut({ pop: true });
  });
}

/** The resume grows out of its button and goes back to it. */
function resume() {
  const sheet = document.getElementById("resume"), btn = document.querySelector("a[data-resume]");
  if (!sheet || !btn || !document.startViewTransition) return;
  const show = sheet.showModal.bind(sheet), x = sheet.querySelector(".x");
  let run = null;
  const flow = (from, to, fn) => {
    run?.skipTransition();
    sheet.classList.add("flow");
    from.style.viewTransitionName = "sheet";
    const t = document.startViewTransition(() => {
      from.style.viewTransitionName = "";
      fn();
      to.style.viewTransitionName = "sheet";
    });
    run = t;
    t.finished.finally(() => { to.style.viewTransitionName = ""; if (run === t) run = null; });
  };
  sheet.showModal = () => { btn.focus({ preventScroll: true }); flow(btn, sheet, show); };
  const close = () => { if (sheet.open) flow(sheet, btn, () => sheet.close()); };
  x.removeAttribute("commandfor");
  x.removeAttribute("command");
  x.addEventListener("click", close);
  sheet.addEventListener("cancel", (e) => { if (e.target === sheet) { e.preventDefault(); close(); } });
}
