// Connects the three animal scenes of the work section to the page: one canvas and one small
// controller for each. The pictures and the rules are in src/lib. Text stays page text.
import data from "../content/animals.json";
import demo from "../content/work-demo.json";
import { TONES, grid } from "../lib/animals/pixel.js";
import { ask, busy, landed, nodeOf, paintWeb, ripple, skillAt, stepWeb } from "../lib/animals/web.js";
import { bubbles, paintHill, puff, stepHill, working } from "../lib/animals/hill.js";
import { createDesk, hear, hit, paintDesk, stepDesk } from "../lib/animals/desk.js";
import { startBoard, startHill, startWeb } from "../lib/animals/stills.js";
import { accept, addTask, answer, columnOf, tick } from "../lib/board.js";
import { buildIndex, route, tokens } from "../lib/router.js";
import { RULES, applyRules, parseRules } from "../lib/phrases.js";

const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const setText = (e, t) => { if (e && e.textContent !== t) e.textContent = t; };

// The tones as pixels. The probe lets the browser work out each color-mix().
let lut = new Uint32Array(TONES.length + 1);
function readTones(host) {
  const p = el("i", { hidden: true });
  host.append(p);
  const next = new Uint32Array(TONES.length + 1);
  TONES.forEach((t, i) => {
    p.style.color = `var(--pw-${t})`;
    const c = getComputedStyle(p).color;
    const n = c.match(/-?[\d.]+(e-?\d+)?/g).map(Number);
    const [r, g, b] = c.startsWith("rgb") ? n : n.map((v) => v * 255);
    next[i + 1] = (255 << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r);
  });
  p.remove();
  lut = next;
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
  mount(kind) {
    this.kind = kind;
    this.build(kind);
    const { w, h } = this.size();
    this.g = grid(w, h);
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
    for (let i = 0; i < a.length; i++) this.px[i] = lut[a[i]];
    this.ctx.putImageData(this.img, 0, 0);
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
    if (this.odd || this.lively()) this.draw();
  }
}

class Web extends Scene {
  constructor(root, reduced) {
    super(root, reduced);
    this.box2 = this.$("textarea");
    this.list = this.$("[data-picks]");
    this.none = this.$("[data-none]");
    this.tip = this.$("[data-tip]");
    this.n = 1;
    this.picks = [];
    this.shown = null;
    this.maybe = false;
    const next = this.$("[data-next]");
    next.addEventListener("click", () => {
      this.used = true;
      this.play();
    });
    this.box2.addEventListener("input", () => {
      this.used = true;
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
    fetch("/work/skills.json").then((r) => r.json()).then((j) => {
      this.ix = buildIndex(j);
      this.go(true);
    }).catch(() => {});
  }
  size() { return this.w.L; }
  build(kind) {
    this.w = startWeb(kind, this.picks, this.score ?? []);
    this.shown = null;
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
  }
  /** Send the spider for the skills that fit. */
  go(jump = false) {
    if (!this.ix) return;
    this.due = null;
    const text = this.box2.value;
    const r = route(this.ix, text);
    this.maybe = !r.sure.length;
    const hits = r.sure.length ? r.sure.slice(0, 3) : r.possible.slice(0, 2);
    this.score = r.score;
    this.picks = hits.map((h) => h.index);
    ask(this.w, r.score, this.picks, { jump: jump || this.reduced, amp: 3 });
    this.none.hidden = hits.length > 0 || !tokens(text).length && !text.trim();
    if (!jump) this.say = hits.length ? `${this.maybe ? "Maybe" : "Picked"} ${hits.map((h) => h.name).join(", ")}` : "Nothing fits, so it picks none.";
    if (this.reduced) this.draw();
    this.labels();
  }
  play() {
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
    const key = `${this.kind}${on.join()}${this.maybe}`;
    if (key === this.shown || !this.ix) return;
    this.shown = key;
    const keep = new Map([...this.list.children].map((li) => [li.dataset.i, li]));
    const L = this.w.L;
    this.list.replaceChildren(...on.map((i) => {
      const p = this.w.picks.find((q) => q.i === i && !q.up);
      const li = keep.get(String(i)) ?? el("li", { textContent: this.ix.names[i] });
      li.dataset.i = i;
      li.className = `at${this.maybe ? " maybe" : ""}`;
      li.style.cssText = `left:calc(50% + ${Math.round(p.slot - L.w / 2)} * var(--c));top:calc(${L.slotY + 12} * var(--c))`;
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
    const more = data.murmel.more;
    const title = this.input.value.trim();
    if (!title) return this.input.focus();
    const known = more.find((t) => t.title === title);
    addTask(this.b, known ?? { title, parts: 2, ask: "Ship it when it works?" });
    this.input.value = more[++this.n % more.length].title;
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
    const ready = this.b.tasks.filter((t) => columnOf(t) === "ready").length;
    this.$("form button").disabled = ready > 4;
    bubbles(this.h, this.b).forEach((t, i) => {
      const m = this.h.m[i];
      const job = working(this.h, this.b, i);
      const inRoom = job && !job.ask && (m.mode === "work" || this.reduced);
      setText(this.$(`[data-job="${i}"] p`), inRoom ? job.title : "");
      const ticks = this.$(`[data-ticks="${i}"]`);
      const tk = inRoom && !m.moving ? `${job.id}:${job.done}` : "";
      if (ticks.dataset.k !== tk) {
        ticks.dataset.k = tk;
        ticks.setAttribute("aria-label", tk ? `${job.done} of ${job.parts} criteria done` : "");
        ticks.replaceChildren(...(tk ? Array.from({ length: job.parts }, (_, k) => el("i", { className: k < job.done ? "on" : "" })) : []));
      }
      const col = t && columnOf(t);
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
          puff(this.h, m.x + 24, m.up - 2, 8, 6);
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
    const up = () => { key.classList.remove("down"); this.held = false; };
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

export function start(host, { reduced = false } = {}) {
  readTones(host);
  const wide = matchMedia("(min-width: 70rem)");
  const scenes = [...host.querySelectorAll("[data-wild]")].map((e) => new KIND[e.dataset.wild](e, reduced));
  const mount = () => scenes.forEach((s) => s.mount(wide.matches ? "wide" : "narrow"));
  mount();
  wide.addEventListener("change", mount);
  for (const ev of ["palette", "season"]) addEventListener(ev, () => { readTones(host); scenes.forEach((s) => s.draw()); });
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
  let raf = 0, last = 0;
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    raf = 0;
    for (const s of scenes) {
      if (!s.on) continue;
      // A scene that nobody uses plays one time, a moment after it is in full view.
      if (s.full && !s.seen && !s.used && s.demo && (s.wait += dt) > 1.4) { s.seen = true; s.demo(); }
      s.frame(dt);
    }
    run();
  };
  function run() {
    if (raf || document.hidden || !scenes.some((s) => s.on)) return;
    if (performance.now() - last > 200) last = performance.now();
    raf = requestAnimationFrame(loop);
  }
  document.addEventListener("visibilitychange", run);
}
