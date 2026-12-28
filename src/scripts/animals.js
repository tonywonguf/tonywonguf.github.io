// Connects the three animal scenes of the work section to the page: one canvas and one small
// controller for each. The pictures and the rules are in src/lib. Text stays page text.
import data from "../content/animals.json";
import demo from "../content/work-demo.json";
import { TONES, grid } from "../lib/animals/pixel.js";
import { ask, busy, landed, nodeOf, paintWeb, ripple, skillAt, stepWeb, tags } from "../lib/animals/web.js";
import { chosen, label, spoken } from "../lib/animals/picks.js";
import { bubbles, paintHill, puff, stepHill, working } from "../lib/animals/hill.js";
import { createDesk, hear, hit, paintDesk, stepDesk } from "../lib/animals/desk.js";
import { startBoard, startHill, startWeb } from "../lib/animals/stills.js";
import { accept, addTask, answer, columnOf, tick } from "../lib/board.js";
import { buildIndex, route } from "../lib/router.js";
import { built, hold, order } from "../lib/motion/gate.js";
import { RULES, applyRules, parseRules } from "../lib/phrases.js";

const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const setText = (e, t) => { if (e && e.textContent !== t) e.textContent = t; };

// The tones as pixels (ABGR), from the --pw-* colors of the season.
let lut = new Uint32Array(TONES.length + 1);
function readTones() {
  const css = getComputedStyle(document.documentElement);
  lut = Uint32Array.of(0, ...TONES.map((t) => {
    const n = parseInt(css.getPropertyValue(`--pw-${t}`).trim().slice(1), 16);
    return ((255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
  }));
}

class Scene {
  constructor(root, reduced) {
    this.root = root;
    this.box = root.querySelector(".wild-scene");
    this.reduced = reduced;
    this.seen = false;
    this.used = false;
    this.wait = 0;
  }
  $(sel) { return this.root.querySelector(sel); }
  /** Build the canvas: near the view, or at once when somebody uses a control before that. */
  mount(kind = this.kind ?? layout()) {
    if (this.canvas && this.kind === kind) return;
    this.kind = kind;
    this.build(kind);
    const { w, h } = this.size();
    this.g = grid(w, h);
    if (!this.reduced && !(this.part >= 1)) this.when = order(this.root.dataset.wild, this.size());
    this.canvas?.remove();
    this.canvas = el("canvas", { width: w, height: h });
    this.canvas.setAttribute("aria-hidden", "true");
    this.ctx = this.canvas.getContext("2d");
    this.img = this.ctx.createImageData(w, h);
    this.px = new Uint32Array(this.img.data.buffer);
    this.box.prepend(this.canvas);
    this.wire?.(this.canvas);
    this.draw();
    this.box.classList.add("moving");
  }
  draw() {
    this.paint(this.g);
    const { a } = this.g;
    if (this.when) this.enter(a);
    for (let i = 0; i < a.length; i++) this.px[i] = lut[a[i]];
    this.ctx.putImageData(this.img, 0, 0);
  }
  /** The scene builds itself while it comes in, and it never goes back. */
  enter(a) {
    this.part = Math.max(this.part ?? 0, built(this.box.getBoundingClientRect().top, innerHeight));
    if (this.part >= 1) this.when = null;
    else hold(a, this.when, this.part);
  }
  /** A point on the screen as a cell of the picture. */
  cell(x, y) {
    const r = this.canvas.getBoundingClientRect();
    return [((x - r.left) / r.width) * this.g.w, ((y - r.top) / r.height) * this.g.h];
  }
  frame(dt) {
    this.step(dt);
    // A quiet scene draws at half the rate: an animal at rest moves in slow steps.
    this.odd = !this.odd;
    if (this.odd || this.when || this.lively()) this.draw();
  }
}

class Web extends Scene {
  constructor(root, reduced) {
    super(root, reduced);
    this.box2 = this.$("textarea");
    this.list = this.$("[data-picks]");
    this.none = this.$("[data-none]");
    this.tip = this.$("[data-tip]");
    this.names = this.$("[data-tags]");
    this.n = 1;
    this.hits = [];
    this.shown = null;
    const next = this.$("[data-next]");
    next.addEventListener("click", () => {
      this.used = true;
      this.play();
    });
    this.box2.addEventListener("input", () => {
      this.used = true;
      this.mount();
      this.script = null;
      this.words();
      this.due = 0.16;
    });
    this.box2.addEventListener("focus", () => { this.used = true; });
    this.box2.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      this.due = 0;
      this.go();
    });
    this.$("form").addEventListener("submit", (e) => e.preventDefault());
  }
  size() { return this.w.L; }
  get picks() { return this.hits.map((h) => h.index); }
  get chars() { return Math.max(0, ...this.hits.map((h) => label(h).length)); }
  build(kind) {
    this.w = startWeb(kind, this.picks, this.score ?? [], this.chars);
    this.shown = null;
    this.tagged = null;
    if (this.ix || this.asked) return;
    this.asked = true;
    fetch("/work/skills.json").then((r) => r.json()).then((j) => {
      this.ix = buildIndex(j);
      this.known = data.kumodesu.known.map((n) => this.ix.names.indexOf(n));
      this.go(!this.script);
    }).catch(() => {});
  }
  wire(c) {
    c.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") this.look(e); });
    c.addEventListener("pointerleave", () => this.name(-1));
    c.addEventListener("click", (e) => {
      const [x, y] = this.look(e, 11);
      ripple(this.w, x, y, 3);
      this.off = 1.8;
    });
  }
  look(e, reach = 6) {
    const [x, y] = this.cell(e.clientX, e.clientY);
    const s = this.w.sp;
    if (!s.path.length) s.look = [Math.sign(Math.round((x - s.x) / 18)), Math.sign(Math.round((y - s.y) / 18))];
    this.name(this.ix ? skillAt(this.w, x, y, reach) : -1);
    this.off = 0;
    return [x, y];
  }
  name(i) {
    this.tip.hidden = i < 0;
    if (i < 0) return;
    const n = nodeOf(this.w, i);
    setText(this.tip, this.ix.names[i]);
    this.tip.style.left = `calc(50% + ${n.x - this.w.L.w / 2} * var(--c))`;
    this.tip.style.top = `calc(${n.y} * var(--c))`;
  }
  /** Each keystroke: the words shake the threads, and the scores move the bundles. */
  words() {
    if (!this.ix) return;
    const r = route(this.ix, this.box2.value);
    const top = Math.max(1e-9, ...r.score);
    r.score.forEach((v, i) => { this.w.heat[i] = v / top; });
    const key = r.words.join(" ");
    const [dx, dy] = this.w.L.door;
    ripple(this.w, dx, dy, key !== this.key ? 2.4 : 1.1);
    this.w.pulses.push({ t: this.w.t });
    this.key = key;
    this.tag();
  }
  /** The best matches say their name at their bundles while the words go in. */
  tag() {
    const list = tags(this.w, this.ix.names, this.known);
    const key = `${this.kind}${list.map((t) => t.i).join()}`;
    if (key === this.tagged) return;
    this.tagged = key;
    this.at = list;
    this.names.replaceChildren(...list.map((t) => {
      const e = el("span", { className: `at tag${this.w.heat[t.i] > 0.45 ? " hot" : ""}`, textContent: this.ix.names[t.i] });
      e.style.cssText = `left:calc(50% + ${t.x - this.w.L.w / 2} * var(--c));top:calc(${t.y} * var(--c))`;
      return e;
    }));
  }
  /** Send the spider for the skills that fit. */
  go(jump = false) {
    if (!this.ix) return;
    this.due = null;
    const text = this.box2.value;
    const r = route(this.ix, text);
    this.hits = chosen(r);
    this.score = r.score;
    ask(this.w, r.score, this.picks, { jump: jump || this.reduced, chars: this.chars });
    this.tag();
    this.none.hidden = this.hits.length > 0 || !text.trim();
    if (!jump) this.say = spoken(this.hits);
    if (this.reduced) this.draw();
    this.labels();
  }
  play() {
    this.mount();
    const list = data.kumodesu.prompts;
    const text = list[this.n++ % list.length];
    if (this.reduced) {
      this.box2.value = text;
      return this.go();
    }
    this.due = null;
    this.none.hidden = true;
    this.script = { text, at: 0, u: 0 };
  }
  labels() {
    const on = landed(this.w).filter((i) => this.picks.includes(i));
    const key = `${this.kind}${on.join()}|${this.hits.map(label).join()}`;
    if (key === this.shown || !this.ix) return;
    this.shown = key;
    const keep = new Map([...this.list.children].map((li) => [li.dataset.i, li]));
    const { w, rows } = this.w.L;
    this.list.replaceChildren(...on.map((i) => {
      const p = this.w.picks.find((q) => q.i === i && !q.up);
      const { maybe } = this.hits.find((h) => h.index === i);
      const li = keep.get(String(i)) ?? el("li");
      li.replaceChildren(this.ix.names[i], ...(maybe ? [el("small", { textContent: " maybe" })] : []));
      li.dataset.i = i;
      li.className = `at${maybe ? " maybe" : ""}`;
      li.style.cssText = `left:calc(50% + ${p.slot.x - w / 2} * var(--c));top:calc(${p.slot.y} * var(--c))`;
      return li;
    }));
    if (on.length === this.picks.length && this.say) { setText(this.$("[data-say]"), this.say); this.say = null; }
  }
  step(dt) {
    if (this.script) {
      const s = this.script;
      s.u += dt / 0.017;
      const n = Math.min(s.text.length, Math.floor(s.u));
      if (n > s.at) {
        s.at = n;
        this.box2.value = s.text.slice(0, n);
        if (n % 3 === 0 || n === s.text.length) this.words();
      }
      if (n === s.text.length) { this.script = null; this.due = 0.12; }
    }
    if (this.due != null && (this.due -= dt) <= 0) this.go();
    if (this.off > 0 && (this.off -= dt) <= 0) this.name(-1);
    stepWeb(this.w, dt);
    this.labels();
    // The spider walks over a name, so the name goes out of its way.
    const { x, y } = this.w.sp;
    this.at?.forEach((t, k) => this.names.children[k].classList.toggle("under", Math.abs(t.x - x) < t.half + 24 && Math.abs(t.y + 4 - y) < 24));
  }
  lively() { return busy(this.w) || this.script; }
  paint(g) { paintWeb(this.w, g); }
  demo() { this.play(); }
}

class Hill extends Scene {
  constructor(root, reduced) {
    super(root, reduced);
    this.b = startBoard();
    this.input = this.$("input");
    this.n = 0;
    this.keys = [];
    this.log = this.b.log.length;
    this.$("form").addEventListener("submit", (e) => {
      e.preventDefault();
      this.used = true;
      this.drop();
    });
  }
  size() { return this.h.L; }
  build(kind) { this.h = startHill(kind, this.b); this.keys = []; }
  drop() {
    this.mount();
    // An empty field drops the idea that it shows; then it shows the next idea.
    const { more, typed } = data.murmel;
    const title = this.input.value.trim() || this.input.placeholder;
    addTask(this.b, more.find((t) => t.title === title) ?? { title, ...typed });
    if (!this.input.value.trim()) this.input.placeholder = more[++this.n % more.length].title;
    this.input.value = "";
    this.after();
  }
  act(fn, focus) {
    this.used = true;
    fn();
    this.after();
    // The button that had the focus is gone: go on to the next open one, or to the input.
    if (focus) (this.$(".bub:not([hidden]) button") ?? this.$("form button")).focus({ preventScroll: true });
  }
  after() {
    if (this.reduced) {
      tick(this.b, 9000);
      for (let i = 0; i < 4; i++) stepHill(this.h, this.b, 0.001, { jump: true });
      this.draw();
    }
    this.labels();
  }
  labels() {
    const cols = this.b.tasks.map(columnOf);
    const go = this.$("form button");
    go.disabled = cols.filter((c) => c === "ready").length > 4;
    setText(go, cols.every((c) => c === "done") ? data.murmel.empty : data.murmel.button);
    bubbles(this.h, this.b).forEach((t, i) => {
      const m = this.h.m[i];
      const job = working(this.h, this.b, i);
      const inRoom = job && !job.ask && (m.hold === job.id || t?.id !== job.id || this.reduced);
      setText(this.$(`[data-job="${i}"] p`), inRoom ? job.title : "");
      const ticks = this.$(`[data-ticks="${i}"]`);
      const tk = inRoom && m.mode === "work" && !m.moving ? `${job.id}:${job.done}` : "";
      if (ticks.dataset.k !== tk) {
        ticks.dataset.k = tk;
        ticks.setAttribute("aria-label", tk ? `${job.done} of ${job.parts} criteria done` : "");
        ticks.replaceChildren(...(tk ? Array.from({ length: job.parts }, (_, k) => el("i", { className: k < job.done ? "on" : "" })) : []));
      }
      // A task whose marmot is on its way shows as a new one.
      const col = t && columnOf(t).replace("progress", "ready");
      // A bubble waits until its marmot stands on the grass.
      const there = this.reduced || col === "ready" || (col === "needs-you" ? m.mode === "whistle" && !m.moving : m.hold !== t?.id);
      const key = t && there ? `${t.id}:${col}` : "";
      if (this.keys[i] === key) return;
      this.keys[i] = key;
      const bub = this.$(`[data-bub="${i}"]`);
      const had = bub.contains(document.activeElement);
      bub.hidden = !key;
      bub.className = `bub at${col === "needs-you" ? " asks" : ""}${col === "ready" ? " quiet" : ""}`;
      if (!key) return bub.replaceChildren();
      void bub.offsetWidth; // the entry move starts again for a new bubble
      bub.classList.add("pop");
      const btn = (text, fn) => {
        const x = el("button", { type: "button", textContent: text });
        x.setAttribute("aria-label", `${text}: ${t.ask ?? t.title}`);
        x.addEventListener("click", (e) => this.act(fn, e.detail === 0));
        return x;
      };
      const acts = el("span", { className: "acts" });
      if (col === "needs-you") acts.append(btn("Yes", () => answer(this.b, t.id, "yes")), btn("No", () => answer(this.b, t.id, "no")));
      if (col === "review")
        acts.append(btn("Accept", () => {
          accept(this.b, t.id);
          if (this.reduced) return;
          m.cheer = this.h.t;
          puff(this.h, m.x + m.dir * 24, m.up - 2, 8, 6);
        }));
      bub.replaceChildren(el("p", { textContent: t.ask ?? t.title }), ...(acts.childElementCount ? [acts] : []));
      if (had) acts.firstChild?.focus({ preventScroll: true });
    });
    for (; this.log < this.b.log.length; this.log++) {
      const e = this.b.log[this.log];
      const t = this.b.tasks.find((x) => x.id === e.task);
      if (e.type === "ask") setText(this.$("[data-say]"), `Question about ${t.title}: ${t.ask}`);
      if (e.type === "review") setText(this.$("[data-say]"), `${t.title} is ready for you to accept.`);
    }
  }
  step(dt) {
    tick(this.b, dt * 1000);
    stepHill(this.h, this.b, dt);
    this.labels();
  }
  lively() { return this.h.dust.length || this.h.m.some((m) => m.moving || m.dx) || [...this.h.slips.values()].some((s) => s.vy); }
  paint(g) { paintHill(this.h, this.b, g); }
}

class Desk extends Scene {
  constructor(root, reduced) {
    super(root, reduced);
    this.rules = parseRules(RULES);
    this.n = 1;
    this.state = "idle";
    this.heard = this.$("[data-heard]");
    this.typed = this.$("[data-typed]");
    this.rec = this.$("[data-rec]");
    const key = this.$("[data-talk]");
    let byHand = false;
    const down = () => { byHand = true; this.used = true; key.classList.add("down"); this.begin(true); };
    const up = () => { key.classList.remove("down"); this.root.parentNode.classList.remove("talking"); this.held = false; };
    key.addEventListener("pointerdown", (e) => { if (e.button === 0) down(); });
    for (const t of ["pointerup", "pointercancel", "pointerleave"]) key.addEventListener(t, up);
    key.addEventListener("contextmenu", (e) => e.preventDefault());
    key.addEventListener("keydown", (e) => {
      if ((e.key !== " " && e.key !== "Enter") || e.repeat) return;
      if (e.key === " ") e.preventDefault();
      down();
    });
    key.addEventListener("keyup", up);
    key.addEventListener("blur", up);
    // A click with no press before it comes from a screen reader.
    key.addEventListener("click", () => {
      if (!byHand) { this.used = true; this.begin(false); }
      byHand = false;
    });
  }
  size() { return this.d.L; }
  build(kind) { this.d = createDesk(kind); }
  begin(held) {
    this.mount();
    this.root.parentNode.classList.toggle("talking", held);
    const list = demo.dictations;
    this.cur = list[this.n++ % list.length];
    this.parts = applyRules(this.cur.heard, this.rules).parts;
    this.held = held;
    this.heard.replaceChildren();
    this.typed.replaceChildren();
    this.rec.textContent = "";
    if (this.reduced) {
      this.parts.forEach((_, i) => this.word(i));
      this.parts.forEach((_, i) => this.fix(i));
      this.typed.textContent = this.cur.clean;
      return this.done();
    }
    this.state = "listen";
    this.at = 0;
    this.time = 0.06;
    this.min = 0.55;
    this.d.listen = 1;
  }
  word(i) {
    if (i) this.heard.append(" ");
    this.heard.append(el("span", { textContent: this.parts[i].heard }));
  }
  fix(i) {
    if (!this.parts[i].fixed) return false;
    this.heard.children[i].replaceChildren(el("del", { textContent: this.parts[i].heard }), " ", el("ins", { textContent: this.parts[i].text }));
    return true;
  }
  done() {
    this.state = "idle";
    this.rec.textContent = `recorded, ${this.cur.ms} ms`;
    setText(this.$("[data-say]"), this.cur.clean);
  }
  step(dt) {
    const d = this.d;
    if (this.state !== "idle") {
      this.time -= dt;
      this.min -= dt;
    }
    if (this.state === "listen") {
      while (this.time <= 0 && this.at < this.parts.length) {
        this.word(this.at++);
        hear(d);
        this.time += this.held ? 0.15 : 0.05;
      }
      if (this.at === this.parts.length && !this.held && this.min <= 0) Object.assign(this, { state: "fix", at: 0, time: 0.12 });
    } else if (this.state === "fix" && this.time <= 0) {
      while (this.at < this.parts.length && !this.fix(this.at)) this.at++;
      if (this.at++ < this.parts.length) this.time = 0.17;
      else {
        d.listen = 0;
        this.text = document.createTextNode("");
        this.caret = el("span", { className: "caret" });
        this.typed.replaceChildren(this.text, this.caret);
        Object.assign(this, { state: "type", at: 0, time: 0.22 });
      }
    } else if (this.state === "type") {
      while (this.time <= 0 && this.at < this.cur.clean.length) {
        const ch = this.cur.clean[this.at++];
        this.text.data += ch;
        this.time += 0.024;
        if (this.at % 3 === 1) {
          const r = this.caret.getBoundingClientRect();
          hit(d, ch, this.cell(r.left, r.top + r.height / 2));
        }
      }
      if (this.at === this.cur.clean.length && this.time < -0.5) { this.caret.remove(); this.done(); }
    }
    stepDesk(d, dt);
  }
  lively() { return this.state !== "idle"; }
  paint(g) { paintDesk(this.d, g); }
  demo() { this.begin(false); }
}

const KIND = { kumodesu: Web, murmel: Hill, saola: Desk };

const layout = () => (matchMedia("(min-width: 76rem)").matches ? "wide" : "narrow");

export function start(host, { reduced = false } = {}) {
  readTones();
  const scenes = [...host.querySelectorAll("[data-wild]")].map((e) => new KIND[e.dataset.wild](e, reduced));
  const drawn = () => scenes.filter((s) => s.canvas);
  matchMedia("(min-width: 76rem)").addEventListener("change", () => drawn().forEach((s) => s.mount(layout())));
  for (const ev of ["palette", "season"]) addEventListener(ev, () => { readTones(); drawn().forEach((s) => s.draw()); });

  // Each scene is built in its own task when it comes near, so no task is long.
  const near = new IntersectionObserver((es) => {
    for (const e of es) {
      if (!e.isIntersecting) continue;
      near.unobserve(e.target);
      const s = scenes.find((x) => x.box === e.target);
      const go = () => { s.mount(); run(); };
      if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 300 });
      else setTimeout(go, 0); // Safari has no idle callback: a new task does the same here
    }
  }, { rootMargin: "300px" });
  scenes.forEach((s) => near.observe(s.box));

  let raf = 0, last = 0;
  const loop = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    raf = 0;
    for (const s of drawn()) {
      if (!s.on) continue;
      // A scene that nobody uses plays one time, a moment after it is in full view.
      if (s.full && !s.seen && !s.used && s.demo && (s.wait += dt) > 1.4) { s.seen = true; s.demo(); }
      s.frame(dt);
    }
    run();
  };
  function run() {
    if (reduced || raf || document.hidden || !scenes.some((s) => s.on && s.canvas)) return;
    if (performance.now() - last > 200) last = performance.now();
    raf = requestAnimationFrame(loop);
  }
  if (reduced) return;
  const io = new IntersectionObserver((es) => {
    for (const e of es) {
      const s = scenes.find((x) => x.box === e.target);
      s.on = e.isIntersecting;
      s.full = e.intersectionRatio > 0.7;
    }
    run();
  }, { threshold: [0, 0.7] });
  scenes.forEach((s) => io.observe(s.box));
  document.addEventListener("visibilitychange", run);
}
