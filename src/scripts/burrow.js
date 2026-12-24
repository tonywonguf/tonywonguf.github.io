// The live burrow: it connects src/lib/burrow.js (the plan and the pixels) and
// src/lib/guestbook.js (the marks) to the page.
import {
  LEVEL_H, MARMOT, RING, ROOM_W, SHOVEL, T, TONES, TOP, doorX, drawRooms, earthBand, floorAt, groundAt, idsOf, intoRock,
  measure, roomAt, roomHalf, route, seat, shaftX, spot, surfaceBand, wallAt, waterAt,
} from "../lib/burrow.js";
import { CELLS, COLS, NAME_MAX, ROWS, TEXT_MAX, MIN_CELLS, canPaint, cleanName, decodeArt, encodeArt, fileOf, textFault, tidyText } from "../lib/mark.js";
import { rand } from "../lib/fx.js";
import { createGuestbook } from "../lib/guestbook.js";

const FAULTS = { LONG: "too long: 80 signs at most", SIGN: "only letters, digits and simple signs", LINK: "no links", NUMBER: "no long numbers" };
const NOTE = "The drawing, words, name and date are public and stay. Others see them after a word check.";
// Why a room of this visitor is not there for others yet.
const WAITS = {
  check: "Others see it after a word check.",
  away: "Not sent yet. It goes in when the connection is back.",
  slow: "Many rooms from here today. It goes in later.",
  full: "The burrow is full for today. It goes in tomorrow.",
};
const ease = (t) => 1 - (1 - t) ** 3;
const inOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const lerp = (a, b, t) => a + (b - a) * t;
const num = (n) => n.toLocaleString("en-US");
const dayText = (day) => new Date(`${day}T12:00:00`).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" });

const make = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in e && k !== "list" ? (e[k] = v) : e.setAttribute(k, v);
  e.append(...kids);
  return e;
};
/** A pixel icon as an SVG, with one path for each sign in the rows. */
const icon = (rows) => {
  const ns = "http://www.w3.org/2000/svg";
  const s = document.createElementNS(ns, "svg");
  s.setAttribute("viewBox", `0 0 ${rows[0].length} ${rows.length}`);
  s.setAttribute("shape-rendering", "crispEdges");
  s.setAttribute("aria-hidden", "true");
  for (const sign of new Set(rows.join("").replaceAll(".", ""))) {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("data-c", sign);
    p.setAttribute("d", rows.flatMap((r, y) => [...r].map((c, x) => (c === sign ? `M${x} ${y}h1v1h-1z` : ""))).join(""));
    s.append(p);
  }
  return s;
};
const UP = ["...#...", "..###..", ".#####.", "#######", "..###..", "..###..", "..###.."];
const DOWN = [...UP].reverse();
const UNDO = ["..#....", ".##....", "######.", ".##...#", "..#...#", "......#", "..####."];
const EMPTY = ["..###..", "#######", ".#####.", ".#.#.#.", ".#.#.#.", ".#.#.#.", ".#####."];
const CROSS = ["##...##", "###.###", ".#####.", "..###..", ".#####.", "###.###", "##...##"];
const POT = ["..ppppp..", ".ppppppp.", "jpppppppj", "jjppjppjj", "jjppjjpjj", ".jjpjjjj.", ".jjjjjjj.", "..jjjjj.."];
const HOME = ["##.....", "#####..", "#######", "#####..", "##.....", "##.....", "##....."];

export function start(root, { still = false } = {}) {
  const stage = root.querySelector(".burrow-stage");
  const canvas = root.querySelector(".burrow-world");
  const g = canvas.getContext("2d");
  const contact = document.querySelector(".contact");
  // The live store answers only the live site. On each other address (a preview, the speed gate) it
  // gives 403, and that is an error in the console. There the page has the files of the site only.
  const { guest, home: only } = root.dataset;
  const book = createGuestbook({ store: !only || only === location.origin ? guest : "" });

  let M; // the measures of the scene
  let H; // the height in world pixels
  let grown = 0;
  let total = 0; // the number on the sign
  let loaded = { total: 0, newest: 0 };
  let marks = new Map(); // id -> { id, no, art, name, text, day, state?, mine?, cells }
  // The store can give a mark a different number than the page expected, because a mark that is held
  // also has a number. The room stays where it landed, and it goes to its own place on the next visit.
  const landed = new Map(); // key -> id of the place
  let loadedFrom = Infinity; // each room from this id is known
  const files = new Set(); // and each room of these files of the site
  let nextId = 1;
  let top = 0;
  let cam = 0;
  let camTo = 0;
  let open = null; // the id of the room with its words open
  let phase = "rest"; // rest, dig, paint, leave
  let seen = false;
  let bands = new Map();
  let ground = null;
  let rock = null;
  let colors = [];
  let rgba = [];
  let pictures = new Map();
  let bits = []; // the earth that flies
  let blob = null; // the big room: { x, y, w, h }
  let fly = null; // the painting on its way to the room: { x, y, w, cells }
  let shake = 0;
  let plotHole = 0; // how much of the free plot is dug, 0 to 1
  let showPlot = true;
  let hot = false;
  const light = new Map(); // id -> 0 to 1
  const man = { at: { level: null, x: 0 }, way: null, pose: "sit", flip: false, hop: 0, shovel: "down", free: null };
  let visit = null; // the room where the marmot is
  let think = 0;

  /* Colors: each tone is a CSS token, and the browser resolves it. */
  function readColors() {
    const probe = make("i");
    probe.hidden = true;
    root.append(probe);
    const c = make("canvas", { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
    colors = TONES.map((t, i) => {
      if (!i) return "transparent";
      probe.style.color = `var(--g-${t})`;
      return getComputedStyle(probe).color;
    });
    rgba = colors.map((v, i) => {
      if (!i) return 0;
      c.fillStyle = v;
      c.fillRect(0, 0, 1, 1);
      const d = c.getImageData(0, 0, 1, 1).data;
      return new Uint32Array(new Uint8Array([d[0], d[1], d[2], 255]).buffer)[0];
    });
    probe.remove();
    bands.clear();
    pictures.clear();
    ground = rock = null;
  }
  function toCanvas(buf, w) {
    const h = buf.length / w;
    const c = make("canvas", { width: w, height: h });
    const img = new ImageData(w, h);
    const px = new Uint32Array(img.data.buffer);
    for (let i = 0; i < buf.length; i++) px[i] = rgba[buf[i]];
    c.getContext("2d").putImageData(img, 0, 0);
    return c;
  }
  function picture(p, flip = false) {
    const key = p;
    let both = pictures.get(key);
    if (!both) pictures.set(key, (both = []));
    return (both[+flip] ??= toCanvas(Uint8Array.from(p.rows.flatMap((r) => (flip ? [...r].reverse() : r))), p.w));
  }

  /* The marks */
  function take(list) {
    for (const m of list) if (!marks.get(m.id)?.mine) marks.set(m.id, { ...m, cells: decodeArt(m.art) });
    loadedFrom = Math.min(loadedFrom, ...list.map((m) => m.id));
  }
  function takeMine() {
    for (const [id, m] of marks) if (m.mine) marks.delete(id);
    const own = book.mine();
    const put = (m, id) => marks.set(id, { ...m, id, no: m.id, mine: true, cells: decodeArt(m.art) });
    const fixed = (m) => landed.get(m.key) ?? m.id;
    for (const m of own) if (fixed(m)) put(m, fixed(m));
    let free = Math.max(loaded.total, ...marks.keys()) + 1;
    for (const m of own) if (!fixed(m)) put(m, free++);
    nextId = free;
    total = loaded.total + own.filter((m) => !(m.id <= loaded.newest && m.state === "shown")).length;
    ground = null;
    bands.clear();
    top = spot(nextId, M?.cols ?? 3).level;
  }
  const myRooms = () => [...marks.values()].filter((m) => m.mine).sort((a, b) => b.id - a.id);
  // In some rooms of the newest levels somebody is at home.
  const homely = (id) => marks.has(id) && (id === nextId - 1 || (nextId - id <= M.cols * 2 + 2 && rand(7, id) < 0.42));
  const lit = (id) => id === open || id === visit || marks.get(id)?.mine || homely(id);
  /** The rooms of a level that exist. A held mark leaves its number free, so there is no room. */
  const roomsOf = (level) =>
    level < 0
      ? []
      : idsOf(level, M.cols)
          .map((id, slot) => ({ id, slot, mark: marks.get(id) }))
          .filter((r) => r.mark || (r.id < loadedFrom && loadedFrom < Infinity && !files.has(fileOf(r.id))))
          .map((r) => ({ id: r.id, slot: r.slot, cells: r.mark?.cells ?? null, mine: r.mark?.mine, light: light.get(r.id) ?? (lit(r.id) ? 1 : 0) }));

  /* Places in the world, in world pixels from the top of the stage */
  const levelY = (level) => TOP + (top - level) * LEVEL_H - Math.round(cam);
  /** The highest level that shows. Above the newest one there is only grass. */
  const firstLevel = () => top - Math.max(0, Math.floor((cam - TOP) / LEVEL_H));
  const plotSpot = () => spot(nextId, M.cols);
  const plotAt = () => {
    const s = plotSpot();
    const c = roomAt(s.level, s.slot, M.pitch);
    return { x: M.ox + c.x, y: levelY(s.level) + c.y };
  };
  const footY = ({ level, x }) =>
    level === null ? groundAt(x, shaftX(top, M.cols, M.pitch)) - Math.round(cam) : levelY(level) + floorAt(level, x, M.cols, M.pitch);

  /* Layout */
  function layout() {
    const s = getComputedStyle(contact);
    const wrap = contact.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
    const before = M?.cols;
    M = measure(root.clientWidth, M?.cols === 3 || root.clientWidth < 640 ? root.clientWidth : wrap);
    canvas.width = M.w;
    canvas.style.width = `${M.w * M.px}px`;
    high();
    bands.clear();
    ground = rock = null;
    if (before !== M.cols) top = spot(nextId, M.cols).level;
    if (!man.way && man.at.level === null) man.at.x = seat(top, M.cols, M.pitch);
    camTo = cam = Math.min(cam, maxCam());
  }
  function high() {
    H = Math.max(M.H, grown);
    canvas.height = H;
    stage.style.height = canvas.style.height = `${H * M.px}px`;
    g.imageSmoothingEnabled = false;
  }
  /** Gives the page its size back when the painter closes. */
  function lower(tall, t) {
    grown = t < 1 ? Math.round(lerp(tall, M.H, t)) : 0;
    high();
  }
  /** The way down ends at the water under the first rooms. */
  const maxCam = () => Math.max(0, TOP + (top + 2) * LEVEL_H + 8 - (H - M.solid));
  const visibleLevels = () => Math.max(1, Math.floor((H - M.solid - TOP + 14) / LEVEL_H));

  /* Drawing */
  function band(level) {
    const rooms = roomsOf(level);
    const plot = plotSpot();
    const o = { ...M, level, top, rooms, plot: showPlot && phase !== "paint" && plot.level === level ? plot.slot : null };
    const earth = `${top}|${o.plot}|${rooms.map((r) => r.id)}`;
    const key = rooms.map((r) => `${Math.round(r.light * 5)}${r.cells ? 1 : 0}${r.mine ? 1 : 0}`).join();
    let old = bands.get(level);
    if (old?.earth !== earth) {
      if (bands.size > 24) bands.clear();
      bands.set(level, (old = { earth, base: earthBand(o) }));
    }
    if (old.key !== key) Object.assign(old, { key, c: toCanvas(drawRooms(old.base, o), M.w) });
    return old.c;
  }
  const fill = (tone, x, y, w = 1, h = 1) => {
    g.fillStyle = colors[T[tone]];
    g.fillRect(x, y, w, h);
  };
  function chamber(x, y, hw, hh, tone, floor) {
    for (let dy = -hh; dy <= hh; dy++) {
      const half = roomHalf(dy, hw, hh, floor);
      if (half >= 0) fill(tone, x - half, y + dy, half * 2 + 1);
    }
  }
  function drawBlob({ x, y, w, h }) {
    const X = Math.round(x);
    const Y = Math.round(y);
    const W = Math.round(w);
    const R = Math.min(13, Math.round(h * 0.4));
    const N = Math.round(h);
    const inset = (d) => (d < R ? R - Math.round(Math.sqrt(R * R - (R - d) ** 2)) : 0);
    const rough = (j) => ((j * 7) % 11 < 4 ? 1 : 0);
    for (const [tone, o] of [["edge", 1], ["hollow", 0]])
      for (let j = -o; j < N + o; j++) {
        const k = Math.max(0, Math.min(N - 1, j));
        const i = inset(Math.min(k, N - 1 - k)) + rough(k >> 2) - o;
        fill(tone, X + i, Y + j, W - 2 * i);
      }
  }
  function drawFly({ x, y, w, cells: c }) {
    const s = w / COLS;
    const at = (v, k) => Math.round(v + k * s);
    if (w > 40) {
      fill("edge", at(x, 0) - 1, at(y, 0) - 1, at(x, COLS) - at(x, 0) + 2, at(y, ROWS) - at(y, 0) + 2);
      fill("lit", at(x, 0), at(y, 0), at(x, COLS) - at(x, 0), at(y, ROWS) - at(y, 0));
    }
    for (let i = 0; i < CELLS; i++) {
      if (!c[i]) continue;
      const cx = i % COLS;
      const cy = Math.floor(i / COLS);
      fill(`ink${c[i]}`, at(x, cx), at(y, cy), at(x, cx + 1) - at(x, cx), at(y, cy + 1) - at(y, cy));
    }
  }
  /** Light on the water: short dashes that go with it. */
  function drawWater() {
    const y0 = levelY(-1);
    if (y0 > H - M.solid || y0 < -LEVEL_H) return;
    const now = still ? 0 : performance.now();
    for (let i = 0; i < M.w / 22; i++) {
      const x = Math.floor((rand(5, i) * M.w + (now / 1000) * (4 + 5 * rand(6, i))) % M.w);
      const { y, deep } = waterAt(x - M.ox);
      fill("waterl", x, y0 + y + 1 + (i % Math.max(1, deep - 1)), 3 + (i % 3));
    }
  }
  function drawMan() {
    const { x, y } = man.free ?? { x: M.ox + man.at.x, y: footY(man.at) };
    const X = Math.round(x);
    const Y = Math.round(y) - Math.round(man.hop);
    if (man.pose === "run") {
      const p = MARMOT.run[Math.floor(performance.now() / 70) % 2];
      g.drawImage(picture(p, man.flip), X - 13, Y - p.h);
      return;
    }
    const p = MARMOT[man.pose] ?? MARMOT.sit;
    g.drawImage(picture(p), X - 10, Y - p.h);
    if (man.shovel === "down") g.drawImage(picture(SHOVEL.down), X - 15, Y - 13);
    if (man.shovel === "up") g.drawImage(picture(SHOVEL.up, man.flip), man.flip ? X - 19 : X + 8, Y - 14);
  }
  function draw() {
    if (!M) return;
    g.clearRect(0, 0, M.w, H);
    g.setTransform(1, 0, 0, 1, 0, Math.round(shake));
    for (let l = firstLevel(); levelY(l) < H; l--) g.drawImage(band(l), 0, levelY(l));
    if (cam < TOP) {
      ground ??= toCanvas(surfaceBand({ ...M, top, total, season: document.documentElement.dataset.season, side: 1 }), M.w);
      g.drawImage(ground, 0, -Math.round(cam));
    }
    if (plotHole > 0 && phase !== "paint") {
      const p = plotAt();
      const y = p.y + Math.round(8 * (1 - plotHole));
      chamber(p.x, y, Math.round(24 * plotHole) + 1, Math.round(17 * plotHole) + 1, "edge", 0.84);
      chamber(p.x, y, Math.round(24 * plotHole), Math.round(17 * plotHole), "hollow", 14 / 17);
    }
    drawWater();
    if (blob) drawBlob(blob);
    rock ??= (() => {
      const buf = new Uint8Array(M.w * (M.solid + 18));
      for (let y = 0; y < M.solid + 18; y++) for (let x = 0; x < M.w; x++) if (intoRock(x - M.ox + 1024, y, M.solid + 18, M.solid)) buf[y * M.w + x] = T.rock;
      return toCanvas(buf, M.w);
    })();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(rock, 0, H - M.solid - 18);
    if (cam > 2) {
      // Under the grass the section has no upper edge, so the earth ends in the same dither.
      g.globalCompositeOperation = "destination-out";
      g.setTransform(1, 0, 0, -1, 0, Math.min(18, Math.round(cam / 2)));
      g.drawImage(rock, 0, 0, M.w, 18, 0, 0, M.w, 18);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = "source-over";
    }
    if (open !== null) {
      const s = spot(open, M.cols);
      const c = roomAt(s.level, s.slot, M.pitch);
      g.drawImage(picture(RING), M.ox + c.x - 26, levelY(s.level) + c.y - 19);
    }
    drawMan();
    if (fly) drawFly(fly);
    for (const b of bits) fill(b.tone, Math.round(b.x), Math.round(b.y), b.s, b.s);
  }

  /* Time: one loop. It stops when the burrow is not on the screen. */
  const tasks = new Set();
  let running = false;
  let last = 0;
  let idleAt = 0;
  /** Runs fn(0..1) for ms. With reduced motion it goes to the end at once. */
  const over = (ms, fn) =>
    new Promise((done) => {
      if (still || !seen) {
        fn(1);
        draw();
        return done();
      }
      tasks.add({ t: 0, ms, fn, done });
      wake();
    });
  const rest = (ms) => over(ms, () => {});
  function wake() {
    if (running || !seen || still) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }
  function frame(now) {
    if (!seen || document.hidden) return void (running = false);
    const dt = Math.min(120, now - last);
    last = now;
    let busy = tasks.size > 0 || bits.length > 0;
    for (const t of [...tasks]) {
      t.t += dt;
      t.fn(Math.min(1, t.t / t.ms));
      if (t.t >= t.ms) {
        tasks.delete(t);
        t.done();
      }
    }
    if (Math.abs(camTo - cam) > 0.5) {
      cam += (camTo - cam) * Math.min(1, dt / 90);
      busy = true;
      if (Math.abs(camTo - cam) <= 0.5) {
        cam = camTo;
        buttons();
      }
    }
    for (const b of bits) {
      b.vy += dt * 0.00042;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
    }
    if (bits.length) bits = bits.filter((b) => b.life > 0);
    for (const id of new Set([...light.keys(), open, visit])) {
      if (id === null) continue;
      const want = lit(id) ? 1 : 0;
      const is = light.get(id) ?? 0;
      if (is === want) want || light.delete(id);
      else {
        light.set(id, want ? Math.min(1, is + dt / 260) : Math.max(0, is - dt / 520));
        busy = true;
      }
    }
    // At rest only the marmot moves, and its body moves at 10 frames each second.
    if (busy || now - idleAt > 100) {
      idleAt = now;
      idle(now);
      draw();
    }
    requestAnimationFrame(frame);
  }
  new IntersectionObserver((es) => {
    seen = es.at(-1).isIntersecting;
    if (seen) wake();
  }).observe(stage);
  document.addEventListener("visibilitychange", wake);

  function dust(x, y, n, tones = ["earthl", "earth", "stone"], power = 1) {
    if (still) return;
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (1.05 + Math.random() * 0.9);
      const v = (0.05 + Math.random() * 0.11) * power;
      bits.push({ x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 420 + Math.random() * 420, tone: tones[i % tones.length], s: Math.random() < 0.35 ? 2 : 1 });
    }
    wake();
  }

  /* The marmot */
  async function walk(to, speed, most = Infinity) {
    const pts = route(man.at, to, top, M.cols, M.pitch).flatMap((p, i, all) => {
      const q = all[i - 1];
      if (!q || q.level !== p.level) return [p];
      const n = Math.ceil(Math.abs(p.x - q.x) / 6);
      return Array.from({ length: n }, (_, k) => ({ level: p.level, x: lerp(q.x, p.x, (k + 1) / n) }));
    });
    const y = pts.map((p) => footY(p));
    const d = [0];
    for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, y[i] - y[i - 1]));
    const all = d.at(-1);
    if (all < 2) return;
    const job = (man.way = {});
    man.pose = "run";
    man.shovel = null;
    await over(Math.min(most, all / speed), (t) => {
      if (man.way !== job) return;
      const at = t * all;
      let i = d.findIndex((v) => v >= at);
      if (i < 1) i = 1;
      const f = (at - d[i - 1]) / (d[i] - d[i - 1] || 1);
      const a = pts[i - 1];
      const b = pts[i];
      if (Math.abs(b.x - a.x) > 0.5) man.flip = b.x < a.x;
      // Between two levels it climbs, so the place has its own y.
      man.free = { x: M.ox + lerp(a.x, b.x, f), y: lerp(footY(a), footY(b), f) };
      if (t === 1) Object.assign(man, { free: null, way: null, pose: "sit", at: { ...to } });
    });
  }
  const home = () => ({ level: null, x: seat(top, M.cols, M.pitch) });
  function cheer(n = 2) {
    man.pose = "cheer";
    return over(n * 260, (t) => {
      man.hop = Math.round(Math.abs(Math.sin(t * n * Math.PI)) * 4);
      if (t === 1) man.pose = "sit";
    });
  }
  function idle(now) {
    if (phase === "rest" && !man.way && man.pose !== "cheer") {
      const beat = now % 5200;
      man.pose = beat < 160 ? "blink" : hot ? (plotAt().x < M.ox + man.at.x ? "left" : "right") : beat > 2600 && beat < 3500 ? "left" : beat > 3500 && beat < 4300 ? "right" : "sit";
      if (!think) {
        think = now + 5000;
        return void cheer(2); // hello
      }
      if (now > think && open === null && cam < 1) stroll();
    }
    if (phase === "paint" && man.pose !== "cheer") man.pose = now % 4100 < 150 ? "blink" : man.look ?? "sit";
  }
  /** It goes to see a room, turns the light on for a moment, and comes back to the sign. */
  async function stroll() {
    think = Infinity;
    const near = [];
    for (let l = top; l > top - visibleLevels() && l >= 0; l--) near.push(...roomsOf(l).filter((r) => r.cells).map((r) => ({ level: l, ...r })));
    if (near.length) {
      const r = near[Math.floor(Math.random() * near.length)];
      await walk({ level: r.level, x: doorX(r.level, r.slot, M.cols, M.pitch) }, 0.075);
      if (phase !== "rest" || man.way) return;
      visit = r.id;
      await rest(2600);
      if (phase !== "rest" || man.way) return;
      visit = null;
      await walk(home(), 0.075);
      if (phase === "rest" && !man.way) man.shovel = "down";
    }
    think = performance.now() + 9000;
  }

  /* The buttons over the picture */
  const layer = make("div", { className: "rooms" });
  const digBtn = make("button", { type: "button", className: "key plot", textContent: "Dig a room" });
  const say = make("div", { className: "say", hidden: true, role: "status", "data-nosnippet": "" });
  const tip = make("div", { className: "say-tip", hidden: true, "aria-hidden": "true" });
  const lift = make("div", { className: "lift wrap" });
  const mineBtn = make("button", { type: "button", className: "yours" }, icon(HOME), "Your room");
  const upBtn = make("button", { type: "button" }, icon(UP), "Up");
  const downBtn = make("button", { type: "button" }, icon(DOWN), "Deeper");
  const levels = make("span", { className: "levels" });
  lift.append(mineBtn, upBtn, downBtn, levels);
  stage.append(digBtn, layer, tip, say, lift);

  const css = (n) => `${n * M.px}px`;
  const box = (e, x, y, w, h) => Object.assign(e.style, { left: css(x), top: css(y), width: css(w), height: css(h) });
  function buttons() {
    const p = plotAt();
    Object.assign(digBtn.style, { left: css(p.x), top: css(p.y - 1.5) });
    digBtn.hidden = !showPlot || phase !== "rest" || p.y - 17 < 0 || camTo !== cam;
    const rooms = [];
    if (phase === "rest" && camTo === cam)
      for (let l = firstLevel(); levelY(l) + 40 < H - M.solid + 8; l--)
        for (const r of roomsOf(l)) {
          const m = marks.get(r.id);
          if (!m) continue;
          const c = roomAt(l, r.slot, M.pitch);
          const b = make("button", { type: "button", className: "room", "aria-label": `Room ${num(r.id)}, ${m.mine ? "yours" : "painted by a visitor"}`, "aria-expanded": String(open === r.id) });
          b.dataset.id = r.id;
          box(b, M.ox + c.x - 24, levelY(l) + c.y - 17, ROOM_W, 31);
          if (levelY(l) + c.y - 17 >= 0) rooms.push(b);
        }
    const focus = document.activeElement?.dataset?.id;
    layer.replaceChildren(...rooms);
    if (focus) layer.querySelector(`[data-id="${focus}"]`)?.focus({ preventScroll: true });
    const max = maxCam();
    const mine = myRooms()[0];
    mineBtn.hidden = !mine;
    upBtn.hidden = downBtn.hidden = levels.hidden = max < 8;
    upBtn.disabled = camTo <= 0;
    downBtn.disabled = camTo >= max;
    lift.hidden = phase !== "rest";
    const first = Math.max(0, top - Math.floor(camTo / LEVEL_H) - visibleLevels() + 1);
    levels.textContent = `rooms ${num(first * M.cols + 1)} to ${num(Math.max(1, Math.min(nextId - 1, (top - Math.floor(camTo / LEVEL_H) + 1) * M.cols)))}`;
  }

  /* Up and down */
  function ride(to) {
    close();
    camTo = Math.max(0, Math.min(maxCam(), Math.round(to)));
    if (still) cam = camTo;
    buttons();
    ask();
    if (still) draw();
    wake();
  }
  let step = 1;
  let rode = 0;
  const go = (dir) => {
    const now = performance.now();
    step = now - rode < 900 ? Math.min(16, step * 2) : Math.max(1, visibleLevels() - 1);
    rode = now;
    ride(Math.round(camTo / LEVEL_H) * LEVEL_H + dir * step * LEVEL_H);
  };
  upBtn.addEventListener("click", () => go(-1));
  downBtn.addEventListener("click", () => go(1));
  async function goHome() {
    const m = myRooms()[0];
    if (!m) return;
    const depth = (top - spot(m.id, M.cols).level) * LEVEL_H;
    ride(depth < (visibleLevels() - 1) * LEVEL_H ? 0 : depth - LEVEL_H + TOP);
    show(m.id);
  }
  mineBtn.addEventListener("click", goHome);

  /** The older rooms come from the files of the site when somebody goes there. */
  async function ask() {
    const newest = (top - Math.floor(camTo / LEVEL_H) + 1) * M.cols;
    const oldest = Math.max(1, newest - (visibleLevels() + 2) * M.cols);
    for (const id of [newest, oldest]) {
      const file = fileOf(id);
      if (id >= loadedFrom || files.has(file)) continue;
      const list = await book.older(id);
      if (!list) continue; // The rooms stay dark, and the next visit there asks again.
      for (const m of list) if (!marks.get(m.id)?.mine) marks.set(m.id, { ...m, cells: decodeArt(m.art) });
      files.add(file);
      bands.clear();
      buttons();
      draw();
    }
  }

  /* The words of a room */
  function show(id) {
    const m = marks.get(id);
    if (!m) return;
    open = id;
    const s = spot(id, M.cols);
    const c = roomAt(s.level, s.slot, M.pitch);
    const y = TOP + (top - s.level) * LEVEL_H - camTo + c.y;
    say.replaceChildren();
    say.setAttribute("aria-label", m.mine ? "Your room" : "Written by a visitor");
    if (m.text) say.append(make("p", { className: "words", textContent: m.text }));
    say.append(make("p", { className: "who", textContent: `${m.name ? `${m.name}, ` : ""}${m.state === "waiting" ? "your room" : `room ${num(m.no ?? id)}`}, ${dayText(m.day)}` }));
    if (m.mine && m.state !== "shown") say.append(make("p", { className: "who", textContent: m.state === "held" ? WAITS.check : (WAITS[m.wait] ?? WAITS.check) }));
    say.hidden = tip.hidden = false;
    // The words touch the ring of their room. Over the newest rooms there is only grass and sky, so
    // there they go up and cover no painting.
    const under = (y + 16 + 3) * M.px;
    const above = (s.level === top && camTo === 0) || under + say.offsetHeight > (H - M.solid) * M.px + 20;
    const mid = (M.ox + c.x) * M.px;
    say.style.left = `${Math.max(16, Math.min(stage.clientWidth - 16 - say.offsetWidth, mid - say.offsetWidth / 2))}px`;
    say.style.top = `${above ? (y - 19 - 3) * M.px - say.offsetHeight : under}px`;
    tip.style.left = `${mid}px`;
    tip.style.top = `${(above ? y - 19 - 3 : y + 16) * M.px}px`;
    tip.classList.toggle("down", above);
    for (const b of layer.children) b.setAttribute("aria-expanded", String(Number(b.dataset.id) === id));
    if (still) draw();
    wake();
  }
  function close() {
    if (open === null) return;
    open = null;
    say.hidden = tip.hidden = true;
    for (const b of layer.children) b.setAttribute("aria-expanded", "false");
    if (still) draw();
  }
  layer.addEventListener("click", (e) => {
    const id = Number(e.target.closest(".room")?.dataset.id);
    if (id) open === id ? close() : show(id);
  });
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && open !== null) close();
  });
  document.addEventListener("click", (e) => {
    if (open !== null && !root.contains(e.target)) close();
  });
  canvas.addEventListener("click", (e) => {
    if (phase !== "rest") return;
    if (open !== null) return close();
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) / M.px;
    const y = (e.clientY - r.top) / M.px;
    const m = man.free ?? { x: M.ox + man.at.x, y: footY(man.at) };
    if (Math.abs(x - m.x) < 14 && y < m.y + 6 && y > m.y - 24) return void (man.way || cheer(2));
    if (y > TOP - cam && y < H - M.solid) {
      dust(x, y, 10);
      dig();
    }
  });
  for (const [t, v] of [["pointerenter", true], ["pointerleave", false], ["focus", true], ["blur", false]]) digBtn.addEventListener(t, () => (hot = v));

  /* The painter */
  let wall = null;
  let cells = new Uint8Array(CELLS);
  function buildWall() {
    const c = M.cols === 3 ? Math.floor(Math.min(root.clientWidth - 28, 372) / COLS / M.px) : Math.round(30 / M.px);
    const form = make("form", { className: "wall", hidden: true, noValidate: true, "aria-label": "Your room" });
    const x = make("button", { type: "button", className: "x wall-x", "aria-label": "Close, and fill the room with earth again" }, icon(CROSS));
    const head = make("div", { className: "wall-top" }, make("span", { textContent: "Your room" }), x);
    const grid = make("canvas", { className: "wall-grid", width: COLS * c, height: ROWS * c, tabIndex: 0, role: "application", "aria-label": "The wall, 12 by 8 cells. Arrow keys move, space or 1, 2, 3 paint, 0 empties, Control Z takes back." });
    grid.style.width = css(COLS * c);
    const tools = make("div", { className: "wall-tools" });
    const line = make("input", { type: "text", placeholder: "a line on the wall, or not", "aria-label": "A line of words, optional", autocomplete: "off", enterKeyHint: "done" });
    const left = make("output");
    const lineBox = make("div", { className: "wall-line" }, line, left);
    const name = make("input", { type: "text", placeholder: "a name, or not", "aria-label": "Your name, optional", autocomplete: "nickname", enterKeyHint: "done", maxLength: 24 });
    const go = make("button", { type: "submit", className: "key", textContent: "Leave it" });
    const note = make("p", { className: "wall-note", textContent: NOTE, role: "status" });
    const live = make("p", { className: "vh", "aria-live": "polite" });
    const words = make("div", { className: "wall-form" }, tools, lineBox, make("div", { className: "wall-end" }, name, go), note);
    form.append(head, grid, words, live);
    form.style.width = M.px === 3 ? "auto" : css(COLS * c);

    const p = grid.getContext("2d");
    let ink = 1;
    let at = -1; // the cell of the keyboard
    let keys = false;
    const past = [];
    // A stone wall: grains, a rough edge, and paint that does not reach each pore.
    const W = grid.width;
    const V = grid.height;
    const dot = (tone, x, y, w = 1, h = 1) => {
      p.fillStyle = colors[T[tone]];
      p.fillRect(x, y, w, h);
    };
    const paint = () => {
      dot("lit", 0, 0, W, V);
      for (let i = 0; i < 90; i++) dot(i % 3 ? "hollow" : "root", Math.floor(rand(12, i) * W), Math.floor(rand(13, i) * V), 1 + (i % 2));
      for (let i = 0; i < CELLS; i++) {
        const X = (i % COLS) * c;
        const Y = Math.floor(i / COLS) * c;
        if (!cells[i]) dot("edge", X + (c >> 1), Y + (c >> 1));
        else {
          dot(`ink${cells[i]}`, X, Y, c, c);
          for (let k = 0; k < 3; k++) dot("lit", X + Math.floor(rand(14, i, k) * c), Y + Math.floor(rand(15, i, k) * c));
        }
      }
      for (let x = 0; x < W; x += 3) for (const [k, y] of [[16, 0], [17, V - 1]]) if (x < 3 || x > W - 4 || rand(k, x) < 0.3) dot("hollow", x, y, 3);
      for (let y = 0; y < V; y += 3) for (const [k, x] of [[18, 0], [19, W - 1]]) if (rand(k, y) < 0.3) dot("hollow", x, y, 1, 3);
      if (keys && at >= 0 && document.activeElement === grid) {
        const X = (at % COLS) * c;
        const Y = Math.floor(at / COLS) * c;
        for (const [o, tone] of [[0, "ink1"], [1, "hollow"]]) {
          p.strokeStyle = colors[T[tone]];
          p.lineWidth = 1;
          p.strokeRect(X + o + 0.5, Y + o + 0.5, c - 1 - 2 * o, c - 1 - 2 * o);
        }
      }
    };
    const swatches = [1, 2, 3].map((n) => {
      const b = make("button", { type: "button", className: "pot", "aria-label": `Ink ${n}`, "aria-pressed": String(n === ink) }, icon(POT));
      b.style.setProperty("--ink", `var(--g-ink${n})`);
      b.addEventListener("click", () => pick(n));
      return b;
    });
    const pick = (n) => {
      ink = n;
      swatches.forEach((b, k) => b.setAttribute("aria-pressed", String(k + 1 === n)));
    };
    const keep = () => {
      past.push(cells.slice());
      if (past.length > 60) past.shift();
    };
    const back = () => {
      if (!past.length) return;
      cells = past.pop();
      paint();
    };
    const undo = make("button", { type: "button", "aria-label": "Undo" }, icon(UNDO));
    undo.addEventListener("click", back);
    const wipe = make("button", { type: "button", "aria-label": "Empty the wall" }, icon(EMPTY));
    wipe.addEventListener("click", () => {
      if (!cells.some(Boolean)) return;
      keep();
      cells = new Uint8Array(CELLS);
      paint();
    });
    tools.append(...swatches, undo, wipe);

    const put = (i, v) => {
      if (i < 0 || !canPaint(i) || cells[i] === v) return;
      if (!cells.some(Boolean)) book.prepare();
      cells[i] = v;
      if (note.classList.contains("fault")) check();
    };
    const cellAt = (e) => {
      const r = grid.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * COLS, ((e.clientY - r.top) / r.height) * ROWS];
    };
    const inside = ([a, b]) => (a >= 0 && b >= 0 && a < COLS && b < ROWS ? Math.floor(b) * COLS + Math.floor(a) : -1);
    let stroke = null;
    grid.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      try {
        grid.setPointerCapture(e.pointerId);
      } catch {} // A pointer that is already gone.
      keys = false;
      const q = cellAt(e);
      keep();
      stroke = { q, v: cells[inside(q)] === ink ? 0 : ink, id: e.pointerId };
      put(inside(q), stroke.v);
      paint();
    });
    grid.addEventListener("pointermove", (e) => {
      if (e.pointerId === stroke?.id || !stroke) {
        const q = cellAt(e);
        man.look = q[0] < COLS * 0.4 ? "left" : q[0] > COLS * 0.6 ? "right" : "sit";
      }
      if (e.pointerId !== stroke?.id) return;
      for (const v of e.getCoalescedEvents?.() ?? [e]) {
        const q = cellAt(v);
        const n = Math.ceil(Math.max(Math.abs(q[0] - stroke.q[0]), Math.abs(q[1] - stroke.q[1])) * 2) || 1;
        for (let k = 1; k <= n; k++) put(inside([lerp(stroke.q[0], q[0], k / n), lerp(stroke.q[1], q[1], k / n)]), stroke.v);
        stroke.q = q;
      }
      paint();
    });
    for (const t of ["pointerup", "pointercancel"]) grid.addEventListener(t, () => (stroke = null));
    const told = () => (live.textContent = `Column ${(at % COLS) + 1}, row ${Math.floor(at / COLS) + 1}, ${cells[at] ? `ink ${cells[at]}` : "empty"}`);
    grid.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        return back();
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      const ink2 = { 1: 1, 2: 2, 3: 3, 0: 0, " ": ink, Backspace: 0, Delete: 0 }[e.key];
      if (!move && ink2 === undefined) return;
      e.preventDefault();
      keys = true;
      if (at < 0) at = 3 * COLS + 5;
      else if (move) at = ((Math.floor(at / COLS) + move[1] + ROWS) % ROWS) * COLS + (((at % COLS) + move[0] + COLS) % COLS);
      if (!move) {
        keep();
        put(at, e.key === " " && cells[at] === ink ? 0 : ink2);
        if (ink2 > 0) pick(ink2);
      }
      told();
      paint();
    });
    grid.addEventListener("focus", () => {
      if (grid.matches(":focus-visible")) {
        keys = true;
        if (at < 0) at = 3 * COLS + 5;
      }
      paint();
    });
    grid.addEventListener("blur", paint);

    const say = (text, fault) => {
      if (note.textContent !== text) note.textContent = text;
      note.classList.toggle("fault", Boolean(fault));
    };
    const check = (all = false) => {
      const n = [...tidyText(line.value)].length;
      lineBox.classList.toggle("near", n > TEXT_MAX - 20);
      left.textContent = n > TEXT_MAX - 20 ? String(TEXT_MAX - n) : "";
      const fault = textFault(line.value);
      const wrong = fault
        ? `The line: ${FAULTS[fault]}.`
        : cleanName(name.value) === null
          ? `The name: ${NAME_MAX} letters and digits at most.`
          : all && cells.filter(Boolean).length < MIN_CELLS
            ? "Paint something on the wall first."
            : "";
      say(wrong || NOTE, wrong);
      return !wrong;
    };
    // A mark stays for good, so the Enter key in a field never leaves it.
    for (const f of [line, name])
      f.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" || e.isComposing) return;
        e.preventDefault();
        f.blur();
      });
    line.addEventListener("input", () => check());
    name.addEventListener("input", () => check());
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (phase !== "paint") return;
      if (!check(true)) return;
      leave(line.value, name.value);
    });
    x.addEventListener("click", () => fillIn());
    form.addEventListener("keydown", (e) => {
      if (e.key === "Escape") fillIn();
    });
    stage.append(form);
    return { form, grid, paint, c, line };
  }

  /** The big room is around the painter, in world pixels. */
  function wallBox() {
    const f = wall.form;
    const p = plotAt();
    f.style.visibility = "hidden";
    f.hidden = false;
    const w = f.offsetWidth;
    const h = f.offsetHeight;
    const pad = M.cols === 3 ? 6 : 8;
    const edge = pad * M.px + 24;
    const left = Math.max(edge, Math.min(root.clientWidth - w - edge, p.x * M.px - w / 2));
    const x = M.cols === 3 ? Math.round((root.clientWidth - w) / 2 / M.px) : Math.round(left / M.px);
    const y = TOP + 3;
    Object.assign(f.style, { left: css(x), top: css(y) });
    f.hidden = true;
    f.style.visibility = "";
    return { x: x - pad, y, w: Math.ceil(w / M.px) + pad * 2, h: Math.ceil(h / M.px) + 5 };
  }
  const roomBox = () => {
    const p = plotAt();
    return { x: p.x - 24, y: p.y - 17, w: 49, h: 31 };
  };
  const between = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) });
  let big = null;

  async function dig() {
    if (phase !== "rest") return;
    phase = "dig";
    close();
    visit = null;
    man.way = null;
    man.hop = 0;
    camTo = cam = 0;
    const p = plotAt();
    const s = plotSpot();
    dust(p.x, p.y, 14);
    cells = new Uint8Array(CELLS);
    wall?.form.remove();
    wall = buildWall();
    big = wallBox();
    const need = big.y + big.h + 10 + 18 + M.solid - 14;
    if (need > H) {
      grown = need;
      layout();
    }
    buttons();
    const r = stage.getBoundingClientRect();
    const y0 = r.top + big.y * M.px - 8;
    const y1 = r.top + (big.y + big.h) * M.px + 8;
    if (y0 < 0 || y1 > innerHeight) scrollBy({ top: y1 - y0 > innerHeight ? y0 : y0 < 0 ? y0 : y1 - innerHeight, behavior: still ? "auto" : "smooth" });
    if (man.at.level !== null && man.at.level < top - 3) man.at = home();
    await walk({ level: s.level, x: roomAt(s.level, s.slot, M.pitch).x }, 0.3, 380);
    let n = 0;
    await over(420, (t) => {
      plotHole = Math.max(0.12, ease(t));
      const k = Math.floor(t * 6);
      man.shovel = k % 2 ? "up" : null;
      man.hop = k % 2 ? 1 : 0;
      if (k > n) {
        n = k;
        dust(p.x + 10, p.y + 6, 9);
      }
    });
    man.shovel = null;
    man.free = { x: p.x, y: p.y + 14 };
    const a = roomBox();
    const seatAt = { x: big.x + big.w / 2, y: (wall.gridTop = gridTop()) };
    const from = { ...man.free };
    dust(p.x - 16, p.y - 8, 10);
    dust(p.x + 16, p.y - 8, 10);
    await over(320, (t) => {
      const e = ease(t);
      blob = between(a, big, e);
      man.free = { x: lerp(from.x, seatAt.x, e), y: lerp(from.y, seatAt.y, e) - Math.sin(e * Math.PI) * 6 };
    });
    phase = "paint";
    man.pose = "sit";
    wall.form.hidden = false;
    wall.paint();
    wall.grid.focus({ preventScroll: true });
    if (still) draw();
  }
  function gridTop() {
    const f = wall.form;
    f.style.visibility = "hidden";
    f.hidden = false;
    const y = Math.round((wall.grid.getBoundingClientRect().top - stage.getBoundingClientRect().top) / M.px);
    wall.gridLeft = Math.round((wall.grid.getBoundingClientRect().left - stage.getBoundingClientRect().left) / M.px);
    f.hidden = true;
    f.style.visibility = "";
    return y;
  }

  /** A light that goes from the new room to its neighbors, one after the other. */
  function wave(id) {
    const here = spot(id, M.cols);
    const from = roomAt(here.level, here.slot, M.pitch);
    const list = [];
    for (let l = top; l > top - visibleLevels() - 1 && l >= 0; l--)
      for (const r of roomsOf(l)) if (r.id !== id) list.push({ id: r.id, at: Math.hypot(roomAt(l, r.slot, M.pitch).x - from.x, (here.level - l) * LEVEL_H) * 3.2 });
    list.sort((a, b) => a.at - b.at);
    const ms = (list.at(-1)?.at ?? 0) + 1;
    return over(ms, (t) => {
      while (!still && list.length && list[0].at <= t * ms) light.set(list.shift().id, 1);
    });
  }

  async function leave(text, name) {
    phase = "leave";
    const art = cells.slice();
    const done = book.leave({ art: encodeArt(art), name: cleanName(name), text: tidyText(text) });
    const id = nextId;
    landed.set(book.mine().at(-1).key, id);
    document.activeElement?.blur?.();
    wall.form.hidden = true;
    const s = plotSpot();
    const place = wallAt(s.level, s.slot, M.pitch);
    const door = { level: s.level, x: doorX(s.level, s.slot, M.cols, M.pitch) };
    const a = { x: wall.gridLeft, y: wall.gridTop, w: COLS * wall.c };
    const b = { x: M.ox + place.x, y: levelY(s.level) + place.y, w: place.w };
    const from = { ...man.free };
    const to = { x: M.ox + door.x, y: footY(door) };
    const tall = H;
    // The earth falls into the big room at once, so nobody looks at an empty one.
    blob = null;
    for (let x = big.x + 8; x < big.x + big.w; x += 10) for (const y of [0.2, 0.6, 0.95]) dust(x, big.y + big.h * y, 2, ["earth", "earthl", "stone"], 0.8);
    // The painting jumps out of the painter and falls into its room.
    await over(560, (t) => {
      const e = t * t * (3 - 2 * t);
      fly = { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, t * t) - Math.sin(t * Math.PI) * 22, w: lerp(a.w, b.w, e), cells: art };
      man.free = { x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e) - Math.sin(t * Math.PI) * 16 };
      lower(tall, e);
    });
    fly = null;
    man.free = null;
    man.at = door;
    plotHole = 0;
    const wasTop = top;
    const here = plotAt();
    showPlot = false;
    takeMine();
    light.set(id, 1);
    // The house grows a level: the earth moves down under the same view, and nothing jumps.
    if (top !== wasTop) cam = LEVEL_H;
    dust(here.x - 20, here.y + 12, 12, ["earthl", "lamp", "stonel"], 1.2);
    dust(here.x + 20, here.y + 12, 12, ["earthl", "lamp", "stonel"], 1.2);
    dust(here.x, here.y - 12, 14, ["lamp", "ink1", "ink2", "ink3"], 1.5);
    over(200, (t) => (shake = t < 1 ? Math.cos(t * 12) * 3 * (1 - t) : 0));
    wave(id);
    draw();
    await cheer(3);
    camTo = 0;
    phase = "rest";
    man.shovel = null;
    if (still) cam = 0;
    show(id);
    buttons();
    layer.querySelector(`[data-id="${id}"]`)?.focus({ preventScroll: true });
    wake();
    think = performance.now() + 4000;
    rest(2400).then(async () => {
      if (phase !== "rest" || man.way) return;
      await walk(home(), 0.09);
      if (phase === "rest") man.shovel = "down";
      showPlot = true;
      dust(plotAt().x, plotAt().y, 8);
      buttons();
      draw();
    });
    await done;
    takeMine();
    buttons();
    if (open === id) show(id); // The words now say if others see the room.
    draw();
  }

  async function fillIn() {
    if (phase !== "paint") return;
    phase = "leave";
    wall.form.hidden = true;
    const s = plotSpot();
    man.at = { level: s.level, x: doorX(s.level, s.slot, M.cols, M.pitch) };
    const from = { ...man.free };
    const room = roomBox();
    const tall = H;
    await over(320, (t) => {
      const e = inOut(t);
      blob = between(big, room, e);
      man.free = { x: lerp(from.x, M.ox + man.at.x, e), y: lerp(from.y, footY(man.at), e) };
      lower(tall, e);
    });
    blob = man.free = null;
    plotHole = 0;
    phase = "rest";
    buttons();
    digBtn.focus({ preventScroll: true });
    if (still) draw();
    think = performance.now() + 5000;
    await walk(home(), 0.12);
    man.shovel = "down";
    if (still) draw();
  }
  digBtn.addEventListener("click", dig);

  /* Start */
  readColors();
  takeMine();
  layout();
  man.at = home();
  buttons();
  draw();
  root.classList.add("live");
  const fresh = ({ total: n, marks: list }) => {
    if (n < loaded.total) return;
    loaded = { total: n, newest: list[0]?.id ?? 0 };
    take(list);
    if (phase !== "rest") return; // The painter is open: its place stays until the mark is left.
    takeMine();
    if (!man.way) man.at = home();
    buttons();
    draw();
  };
  const settle = () => {
    if (phase !== "rest") return;
    takeMine();
    buttons();
    draw();
  };
  // The file of the site comes first, because the store can be slow or away.
  createGuestbook().load().then(fresh);
  book.load().then(fresh).then(book.flush).then(settle);
  addEventListener("online", () => book.flush().then(settle));
  let wide = root.clientWidth;
  addEventListener("resize", () => {
    if (root.clientWidth === wide || phase !== "rest") return;
    wide = root.clientWidth;
    close();
    layout();
    buttons();
    draw();
  });
  const recolor = () => {
    readColors();
    wall?.paint();
    draw();
  };
  addEventListener("palette", recolor);
  addEventListener("season", recolor);
}
