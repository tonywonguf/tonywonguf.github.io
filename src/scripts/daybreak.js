// The change between light and dark on the page. src/lib/daybreak.js has the tiles, their times and the
// glow. The browser keeps a picture of the old mode (a view transition), the page below it changes at
// once, and the open tiles are a clip path on the new page. So each thing on the page changes when the
// front passes it. A canvas on top has the glow, and it keeps the floor of the first screen alive in the
// old colors where the front did not pass yet.
import * as F from "../lib/floor.js";
import * as D from "../lib/daybreak.js";

const root = document.documentElement;
const CALM_MS = 600; // the system changed the mode, so nobody pressed the button
const STILL_MS = 200; // reduced motion
const HURRY = 6; // a visitor who goes on does not wait
const DIM = 0.3; // the floor before the first light (.dusk in site.css)
const SLOW_MS = 50; // a slower frame plays this much
const PICTURE_MS = 160; // the longest wait for the pictures of the new mode

const film = `
::view-transition-group(*),::view-transition-image-pair(*),::view-transition-old(*),::view-transition-new(*){animation:none;mix-blend-mode:normal}
::view-transition-new(root){clip-path:path("M0 0z")}
::view-transition-old(orb){transform:none}
::view-transition-group(orb){overflow:clip}
::view-transition-new(orb){transform:translateY(120%)}
.daybreak{position:fixed;z-index:9;pointer-events:none;image-rendering:pixelated;view-transition-name:daybreak}`;
const fade = (ms) => `::view-transition-old(root),::view-transition-new(root){animation-duration:${ms}ms;animation-timing-function:ease}`;

function dress(css) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  return () => (document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet));
}
const frame = () => new Promise((r) => requestAnimationFrame(r));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const stills = (mode, use) => {
  const from = new RegExp(`-${mode === "dark" ? "light" : "dark"}\\.png`);
  for (const el of document.querySelectorAll("[data-still] > *")) use(el, (url) => url?.replace(from, `-${mode}.png`));
};
/**
 * Somebody comes near the button. The tiles of the window, and the pictures of the other mode that are in view:
 * without them an old picture stays for a moment.
 */
export function ready() {
  if (document.startViewTransition) lay(place());
  const all = [];
  stills(root.dataset.mode === "dark" ? "light" : "dark", (el, other) => {
    const { top, bottom } = el.getBoundingClientRect();
    if (!el.currentSrc || bottom < 0 || top > innerHeight || other(el.currentSrc) === el.currentSrc) return;
    const next = new Image();
    next.src = other(el.currentSrc);
    all.push(next.decode().catch(() => {}));
  });
  return all.length ? Promise.race([Promise.all(all), pause(PICTURE_MS)]) : null;
}

const parse = (hex) => {
  const n = parseInt(hex.trim().slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const pack = ([r, g, b], a = 1) => ((Math.round(255 * a) << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
const token = (name) => parse(getComputedStyle(root).getPropertyValue(name));

/** The colors of the mode that shows now: the ground, the floor on it, and the light of the season. */
function colors(lut = []) {
  const ground = token("--surface");
  return { ground, ray: token("--ray"), accent: token("--accent"), floor: Array.from(lut, (v) => D.over(ground, [v & 255, (v >> 8) & 255, (v >> 16) & 255], (v >>> 24) / 255)) };
}
/** The colors of a tile with this tone: one for each code of the floor, then one for a cell of the page, then the joints. */
function dyes(mine, other, tone) {
  const dye = { accent: D.over(mine.accent, other.accent, 0.5), ray: mine.ray };
  const [r, g, b, a] = D.veil(other.ground, dye, tone);
  return {
    floor: Uint32Array.from(mine.floor, (c, n) => pack(D.blend(c, other.floor[n], dye, tone))),
    page: pack([r, g, b], a),
    joint: tone.joint ? pack(mine.ray, tone.joint) : 0,
  };
}

/** The boxes of the words and the controls in the window. */
function words() {
  const out = [];
  const range = document.createRange();
  for (const el of document.querySelectorAll("h1,h2,h3,p,li,a,button,label,input,dt,dd,figcaption,span,b,strong,time,iframe")) {
    const box = el.getBoundingClientRect();
    if (!box.width || box.bottom < 0 || box.top > innerHeight) continue;
    if (el.matches("button,input,iframe,.btn")) out.push(box);
    else
      for (const node of el.childNodes) {
        if (node.nodeType !== 3 || !node.data.trim()) continue;
        range.selectNode(node);
        out.push(...range.getClientRects());
      }
  }
  return out;
}

/** The window in cells, on the grid of the first screen. */
function place() {
  const el = document.querySelector(".floor");
  const box = el?.getBoundingClientRect();
  const [V, codes, lut] = el?.live?.() ?? [];
  const c = V?.c ?? (innerWidth < 600 ? 2 : 3);
  const left = V?.left ?? -Math.ceil(innerWidth / c / 2) - 1;
  const cols = V?.cols ?? -2 * left;
  const top = V ? box.top : 0;
  const first = Math.floor(-top / c);
  const near = V && box.bottom > 0;
  return {
    c, left, cols, first,
    rows: Math.ceil(innerHeight / c) + 1,
    x: (V ? box.left + box.width / 2 : innerWidth / 2) + left * c,
    y: top + first * c, // the first row, at the upper edge of the window or a part of a cell above it
    from: near ? first : V ? V.rows + 40 : 0, // below the floor any part of the tiling is good
    layout: V?.layout ?? F.LAYOUTS[matchMedia(F.WIDE).matches ? "wide" : "tall"],
    floor: near ? { V, codes, lut } : null,
  };
}

/** 1 for each cell of a line between two tiles. */
function joints(ids, cols) {
  const out = new Uint8Array(ids.length);
  for (let i = 0; i < ids.length; i++) if (((i + 1) % cols && ids[i + 1] !== ids[i]) || (i + cols < ids.length && ids[i + cols] !== ids[i])) out[i] = 1;
  return out;
}

let laid = null;
/** The tiles of the window, with their cells and joints. One part for each frame, so that a slow phone does not stop. */
function lay({ c, left, cols, rows, from, layout }) {
  const key = [c, left, cols, rows, from].join();
  if (laid?.key !== key) laid = { key, tiles: cut() };
  return laid.tiles;
  async function cut() {
    const tiles = D.cover(layout, [left, from, left + cols, from + rows]).map(({ poly, mid }) => ({ poly: poly.map(([a, b]) => [a, b - from]), mid: [mid[0], mid[1] - from] }));
    await frame();
    const ids = F.raster(tiles, left, cols, rows);
    await frame();
    return { tiles, ids, joints: joints(ids, cols) };
  }
}

/** The window with its tiles, and the tiles and joints that words are on. */
async function look() {
  for (;;) {
    const at = place();
    const { tiles, ids, joints: lines } = await lay(at);
    const W = place();
    if (W.from !== at.from || W.cols !== at.cols) continue; // the page moved
    const { c, cols, rows, x, y } = W;
    const quiet = new Uint8Array(tiles.length);
    const joint = lines.slice();
    for (const w of words()) {
      const [l, r] = [w.left, w.right].map((v) => Math.floor((v - x) / c));
      const [t, b] = [w.top, w.bottom].map((v) => Math.floor((v - y) / c));
      for (let j = Math.max(0, t - 1); j <= Math.min(rows - 1, b + 1); j++)
        for (let i = Math.max(0, l - 2); i <= Math.min(cols - 1, r + 2); i++) {
          quiet[Math.max(0, ids[j * cols + i])] = 1;
          joint[j * cols + i] = 0;
        }
    }
    return { ...W, tiles, ids, joint, quiet };
  }
}

let run = null;
let awake = null; // ends the entrance at once

/** The entrance: the first light of a visit goes over the live floor, from the name outward. */
export async function first(el) {
  // The floor drew its first picture in this task. Each step here gets its own one, so none is long.
  await frame();
  // Late: the page brought its floor to the full light already. Scrolled: nobody would see it.
  if (!root.classList.contains("dusk")) return;
  if (scrollY > 0) return root.classList.remove("dusk");
  const live = el.live();
  const [V, codes, lut] = live;
  const { cols, rows, left, tiles, ids } = V;
  const [x0, y0, x1, y1] = V.layout.boxes[0];
  const plan = D.plan(tiles, [(x0 + x1) / 2, (y0 + y1) / 2], "first", [left, 0, left + cols, rows]);
  const front = new D.Front(plan);
  await frame();
  const fresh = colors(lut);
  const old = { ...fresh, floor: fresh.floor.map((v) => D.over(fresh.ground, v, DIM)) };
  const { canvas, paint } = easel({ cols, rows, left, tiles, ids, quiet: [], joint: joints(ids, cols), first: 0, floor: { V, codes }, page: false }, 0);
  canvas.className = "dawn";
  canvas.style.cssText = el.querySelector("canvas").style.cssText;
  await frame();
  if (!root.classList.contains("dusk")) return;
  paint(front, old, fresh);
  el.append(canvas);
  // The dim floor of the page becomes the dim floor of the canvas in the same frame.
  el.style.transition = "none";
  root.classList.remove("dusk");
  let pace = 1;
  const away = () => (pace = HURRY);
  const leave = ["scroll", "pointerdown", "keydown", "wheel"];
  for (const e of leave) addEventListener(e, away, { passive: true });
  awake = () => (pace = 1e6);
  await play((ms) => {
    front.move(ms * pace);
    paint(front, old, fresh);
    canvas.dataset.time = Math.round(front.time);
    return front.done || el.live()[0] !== V;
  });
  awake = null;
  for (const e of leave) removeEventListener(e, away);
  canvas.remove();
  el.style.transition = "";
}

/** The visitor (or the system: calm) wants this mode. put(mode) gives it to the page. */
export function turn(to, put, { calm = false, reduced = false } = {}) {
  awake?.();
  if (run) return run.want(to);
  if (root.dataset.mode === to) return;
  const set = (mode) => {
    stills(mode, (el, other) => {
      const at = el.srcset ? "srcset" : "src";
      const url = el.getAttribute(at);
      if (other(url) !== url) el.setAttribute(at, other(url));
    });
    put(mode);
  };
  if (!document.startViewTransition) veil(to, set);
  else if (calm || reduced) soft(to, set, reduced ? STILL_MS : CALM_MS);
  else daybreak(to, set);
}

/** One change is at its end. The visitor can want the other mode by now. */
function settle(goal, set) {
  run = null;
  if (root.dataset.mode !== goal) set(goal);
}

function soft(to, set, ms) {
  let goal = to;
  const undress = dress(fade(ms));
  run = { want: (m) => (goal = m) };
  document.startViewTransition(() => set(to)).finished.finally(() => {
    undress();
    settle(goal, set);
  });
}

/** For a browser without view transitions: the ground covers the page, and the new page comes out of it. */
function veil(to, set) {
  let goal = to;
  run = { want: (m) => (goal = m) };
  const el = document.createElement("div");
  el.style.cssText = "position:fixed;inset:0;z-index:99;pointer-events:none;background:var(--surface)";
  document.body.append(el);
  const go = (from, end) => el.animate({ opacity: [from, end] }, { duration: STILL_MS / 2, fill: "both", easing: "ease" }).finished;
  go(0, 1)
    .then(() => set(goal))
    .then(() => go(1, 0))
    .finally(() => {
      el.remove();
      settle(goal, set);
    });
}

/**
 * The canvas over the page. W: see look(). paint() draws the tones of this moment. old and fresh: the colors
 * of the closed and of the open tiles. more: other cells, [x, y, color]. page: false draws only on the floor.
 */
function easel({ cols, rows, left, tiles, ids, quiet, joint, first, floor, page = true }, bar) {
  const canvas = document.createElement("canvas");
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(cols, rows);
  const px = new Uint32Array(img.data.buffer);
  // The code of the floor for each cell is at at[i], and -1 is a cell of the page. The signs of the top bar
  // hang over the floor, so there each cell is the page.
  const at = new Int32Array(ids.length).fill(-1);
  if (floor) for (let i = bar * cols, n = i + first * cols; i < ids.length; i++, n++) if (floor.V.down[floor.V.ids[n]] === 1) at[i] = n;
  const same = new Map(); // tiles with the same tone have the same colors
  let was = []; // the colors of each tile in the last frame
  let marks = []; // the other cells in the last frame
  const paint = (front, old, fresh, more = []) => {
    for (const i of marks) was[ids[i]] = undefined; // a spark was here: draw its tile again
    const dye = tiles.map((_, k) => {
      const { mix, tint, ray, joint } = front.tone(k, quiet[k]);
      const key = front.open[k] + 2 * Math.round(100 * mix) + 200 * Math.round(100 * tint) + 2e4 * Math.round(100 * ray) + 4e6 * Math.round(100 * joint);
      if (key === 1) return null; // the page itself
      if (!same.has(key)) same.set(key, dyes(...(front.open[k] ? [fresh, old] : [old, fresh]), { mix, tint, ray, joint }));
      return same.get(key);
    });
    // A tile that keeps its colors only has the floor to draw: the snake moves there.
    const keeps = dye.map((d, k) => d === was[k]);
    for (let i = 0; i < ids.length; i++) {
      const k = ids[i];
      if (at[i] < 0 && (keeps[k] || !page)) continue;
      const d = dye[k];
      px[i] = !d ? 0 : d.joint && joint[i] ? d.joint : at[i] < 0 ? d.page : d.floor[floor.codes[at[i]]];
    }
    was = dye;
    marks = more.map(([x, y, color]) => {
      const i = y * cols + x - left;
      px[i] = color;
      return i;
    });
    ctx.putImageData(img, 0, 0);
  };
  return { canvas, paint };
}

/** Runs draw(ms) in each frame until it gives true. A slow frame plays SLOW_MS. */
async function play(draw) {
  let last = await frame();
  for (let end = false; !end; ) {
    const now = await frame();
    end = draw(Math.min(SLOW_MS, now - last));
    last = now;
  }
}

async function daybreak(to, set) {
  const btn = document.querySelector(".mode");
  const from = root.dataset.mode;
  let goal = to;
  let front = null;
  run = {
    want(m) {
      goal = m;
      if (front) front.back = goal === from;
    },
  };
  await ready();
  const W = await look();
  const { c, left, cols, rows, tiles, ids, quiet } = W;
  await frame();
  const key = btn.getBoundingClientRect();
  const row = (v) => Math.floor((v - W.y) / c);
  const spot = [Math.floor((key.right - W.x) / c) - 6 + left, row(key.bottom) - 8];
  const box = [left, 0, left + cols, rows];
  const plan = D.plan(tiles, spot, to, box);
  const button = Math.min(...plan.at.filter((_, k) => Math.hypot(tiles[k].mid[0] - spot[0], tiles[k].mid[1] - spot[1]) < 14));
  const stars = to === "dark" ? D.sparks(plan, tiles, (k) => !quiet[k], box, Math.round((cols * rows) / 5200)) : [];

  const old = colors(W.floor?.lut);
  const theme = document.querySelector('meta[name="theme-color"]');
  const oldTheme = theme.content;
  const { canvas, paint } = easel(W, row(key.bottom) + 1);
  canvas.className = "daybreak";
  canvas.style.cssText = `left:${W.x}px;top:${W.y}px;width:${cols * c}px;height:${rows * c}px`;

  await frame();
  if (goal === from) return (run = null);
  front = new D.Front(plan);
  const undress = dress(film);
  const orb = (mode) => btn.querySelector(mode === "dark" ? ".mode-moon" : ".mode-sun").style;
  orb(from).viewTransitionName = "orb";
  const vt = document.startViewTransition(() => {
    orb(from).viewTransitionName = "";
    set(to);
    orb(to).viewTransitionName = "orb";
    document.body.append(canvas);
  });
  let pace = 1;
  const scrolled = scrollY;
  const onButton = (e) => {
    // A click of the keyboard or of a script has no place, but it has the button.
    if (btn.contains(e.target)) return true;
    const { left, right, top, bottom } = btn.getBoundingClientRect();
    return e.clientX >= left && e.clientX <= right && e.clientY >= top && e.clientY <= bottom;
  };
  const away = (e) => {
    if (e.type === "scroll" ? Math.abs(scrollY - scrolled) > 2 : e.type === "keydown" ? e.target !== btn : !onButton(e)) pace = HURRY;
    // While the browser shows its pictures, each press goes to the root. So it goes on to its place.
    if (e.type !== "click" || e.target !== root) return;
    if (onButton(e)) return btn.click();
    vt.skipTransition();
    vt.finished.then(() => document.elementFromPoint(e.clientX, e.clientY)?.closest("a, button, input, label")?.click());
  };
  const leave = ["scroll", "pointerdown", "click", "keydown"];
  for (const e of leave) addEventListener(e, away, { passive: true });
  vt.finished.finally(() => {
    for (const e of leave) removeEventListener(e, away);
    orb(to).viewTransitionName = "";
    canvas.remove();
    undress();
    settle(goal, set);
  });
  // The browser can refuse the change (a hidden tab). The page has the new mode already.
  if (!(await vt.ready.then(() => true, () => false))) return;
  try {
    const fresh = colors(W.floor ? document.querySelector(".floor").live()[2] : []);
    const spark = [pack(token("--shine")), pack(fresh.accent)];
    const newTheme = theme.content;
    // The clock of the front moves these animations, so they turn around with it.
    const on = (part, frames, more) => {
      const a = root.animate(frames, { pseudoElement: `::view-transition-${part}`, fill: "both", duration: 1000, easing: "steps(7)", ...more });
      a.pause();
      vt.finished.then(() => a.cancel());
      return a;
    };
    // The picture starts at the upper edge of the glass, also when the address bar is over it.
    const lift = Math.max(0, parseFloat(getComputedStyle(root, "::view-transition-new(root)").height) - innerHeight) || 0;
    const clip = on("new(root)", { clipPath: ['path("M0 0z")', 'path("M0 0z")'] });
    // The sun sets behind its sign while the light goes, and then the moon rises. A moon sets fast.
    const down = to === "light" ? 110 : Math.max(200, button);
    const sets = on("old(orb)", { transform: ["translateY(0)", "translateY(120%)"] }, { duration: down });
    const rises = on("new(orb)", { transform: ["translateY(120%)", "translateY(0)"] }, { duration: 260 });
    await play((ms) => {
      if (!canvas.isConnected) return true; // the browser stopped the change
      if (front.move(ms * pace).length) {
        const p = `path("${D.path(ids, cols, front.open, c, W.x, W.y + lift)}")`;
        clip.effect.setKeyframes({ clipPath: [p, p] });
      }
      paint(front, old, fresh, stars.flatMap((s, n) => D.twinkle(s, front.time).map(([x, y]) => [s.x + x, s.y + y, spark[n % 3 ? 0 : 1]])));
      canvas.dataset.time = Math.round(front.time);
      sets.currentTime = front.time;
      rises.currentTime = Math.max(0, front.time - down);
      theme.content = front.time > button ? newTheme : oldTheme;
      return front.done;
    });
    if (front.back) {
      // All tiles have the old mode again. The page below gets it too, before the picture goes away.
      set(from);
      await frame();
      await frame();
    }
  } finally {
    vt.skipTransition();
  }
}
