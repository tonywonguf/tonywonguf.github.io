// The live floor of the first screen. It takes over from the still picture in the HTML with
// the same tiles and the same snake (src/lib/floor.js draws both), then the snake moves and
// a visitor feeds it. A 2D canvas, and each frame draws only the tiles that changed, so it
// needs no GPU.
import * as F from "../lib/floor.js";
import { Snake, rng } from "../lib/snake.js";
import { Water, WATER, STEP, paint as paintWater } from "../lib/water.js";
import { count } from "../lib/fx.js";
import starts from "../content/floor.json";

const WALK_MS = 230; // one tile when the snake goes around by itself
const RUN_MS = { tall: 80, wide: 90 }; // one tile when a visitor put food down
const SNACK_MS = 1500; // the food of the button: the snake reaches it in about this time
const FAR_MS = 3300; // the way to any other food takes no longer than this
const FRAME_MS = 30;
const LONG_MS = 600;
const EAT_MS = 420;
const LONGEST = 24;
const BOB_STEPS = 8; // the steps of the water in which a fruit does not move again
const LATE_MS = 100; // the water plays no more than this in one frame
const WEATHER_MS = 48; // the weather moves at about 20 pictures a second

const root = document.documentElement;
const frameDone = () => new Promise((r) => requestAnimationFrame(r));

function readColors() {
  const cs = getComputedStyle(root);
  const abgr = (name, a = 255) => {
    const n = parseInt(cs.getPropertyValue(name).trim().slice(1), 16);
    return ((a << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
  };
  const lut = new Uint32Array(F.TROUGH + 1);
  F.STRENGTH.forEach((a, code) => code && (lut[code] = abgr("--accent", a)));
  for (const [code, name] of [[F.ACCENT, "--accent"], [F.SIGNAL, "--food"], [F.INK, "--ink"], [F.SHINE, "--shine"]]) {
    lut[code] = abgr(name);
    lut[code + F.PALE] = abgr(name, 170);
  }
  lut[F.RAY] = abgr("--ray");
  const light = root.dataset.mode === "light";
  lut[F.RIM] = lut[light ? F.LIPS : F.RAY];
  lut[F.SHADE] = lut[light ? F.RAY : F.SLAB];
  // The water has only the color of the floor: a low place is fainter than a tile, a wave is stronger.
  F.WATER_STRENGTH.forEach((a, n) => (lut[F.CREST + n] = abgr("--accent", a)));
  return lut;
}

/** Everything that depends on the size of the screen. */
async function measure(floor, before) {
  const cs = getComputedStyle(root);
  const name = cs.getPropertyValue("--floor").trim();
  const rows = Number(cs.getPropertyValue("--rows"));
  const c = floor.clientHeight / rows;
  const layout = F.LAYOUTS[name];
  const width = floor.clientWidth;
  const cols = 2 * Math.ceil(width / c / 2) + 2; // one more column at each side, for the lines
  const left = -cols / 2;
  const tiles = before?.name === name ? before.tiles : F.allTiles(layout);
  await frameDone();
  const down = F.lay(layout, tiles, rows);
  await frameDone();
  const ids = F.raster(tiles, left, cols, rows);
  await frameDone();
  const half = width / c / 2;
  const ground = F.playground(tiles, (i) => down[i] === 1 && F.inside(tiles[i], half));
  // The cells of each tile, with the lines that it shares: what to draw when it changes.
  const at = new Int32Array(tiles.length + 1);
  const each = (put) => {
    for (let i = 0; i < ids.length; i++) {
      const k = ids[i];
      const r = (i + 1) % cols ? ids[i + 1] : k;
      const b = i + cols < ids.length ? ids[i + cols] : k;
      if (k >= 0) put(k, i);
      if (r >= 0 && r !== k) put(r, i);
      if (b >= 0 && b !== k && b !== r) put(b, i);
    }
  };
  each((k) => at[k + 1]++);
  for (let k = 0; k < tiles.length; k++) at[k + 1] += at[k];
  const next = at.slice();
  const cells = new Int32Array(at[tiles.length]);
  each((k, i) => (cells[next[k]++] = i));
  await frameDone();
  return { name, layout, tiles, down, ids, cols, rows, left, c, width, half, ground, at, cells };
}

export async function start(floor, { reduced, button, place }) {
  let V = await measure(floor);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  let lut = readColors();
  let img, px, codes, base, look, snake; // base: the codes without the water and the marks
  const chance = rng(20261224);

  // The snake lives in tile numbers of the whole tiling, so it stays when the size changes.
  function setSnake(body, food) {
    const { ground, layout, tiles, half } = V;
    const mid = (l) => tiles[ground.nodes[l]].mid;
    const local = body.map((k) => ground.local.get(k));
    snake = new Snake(ground.adj, {
      seed: 11,
      startLen: 5,
      maxLen: Math.min(LONGEST, Math.floor(ground.nodes.length * 0.3)),
      growAt: 3,
      far: 1,
      body: local.every((l) => l !== undefined) ? local : undefined,
      food: ground.local.get(food),
      weight: (l, head) => F.aheadWeight(layout, mid(head), mid(l), half),
    });
  }

  const tileOf = (l) => V.ground.nodes[l];
  const heart = (l) => V.tiles[tileOf(l)].heart;
  const span = () => 3 * V.layout.unit;

  let moved = 1; // how far the head is into its tile, 0 to 1
  let stepMs = WALK_MS;
  let waitUntil = 0;
  let route = [];
  let routeAt = 0;
  let shown = 0;
  let meals = []; // how far each meal is in the snake
  let flowed = 0; // the time up to which the water moved
  let wavy = false; // the canvas shows a wave
  let water = null; // see pond()
  let turned = new Map(); // the step of the water up to which a fruit stays up or down
  let glow = new Map(); // the warm tiles, and when the pointer was there
  let eaten = null; // { at, x, y, tile }
  let eats = 0; // the meals of this visit
  let fed = 0; // the foods that the visitor put down
  // What the floor holds, for a test: the meals, the foods from the visitor and the length.
  const tell = () => Object.assign(floor.dataset, { meals: eats, fed, length: snake.body.length });
  let turn = [1, 0];
  let tops = []; // the cells under the eyes, the tongue, the sparkle and the weather
  let air = []; // the weather
  let airAt = 0;
  let pointer = null;
  let nextBlink = 0;
  let nextTongue = 0;
  const dirty = new Set();

  const flag = (field, k, v) => {
    if (field[k] === v) return;
    field[k] = v;
    dirty.add(k);
  };

  function setSize() {
    canvas.width = V.cols;
    canvas.height = V.rows;
    canvas.style.width = `calc(var(--c) * ${V.cols})`;
    canvas.style.height = `calc(var(--c) * ${V.rows})`;
    canvas.style.marginLeft = `calc(var(--c) * ${V.left})`;
    img = ctx.createImageData(V.cols, V.rows);
    px = new Uint32Array(img.data.buffer);
    codes = new Uint8Array(V.cols * V.rows);
    base = new Uint8Array(V.cols * V.rows);
    water = null;
    turned = new Map();
    if (!reduced()) window.requestIdleCallback?.(pond);
    look = F.newLook(V.tiles.length, root.dataset.season);
  }

  // The things on the floor, from the state of the snake.
  function setLook() {
    const n = snake.body.length;
    const now = new Int16Array(look.order.length).fill(-1);
    snake.body.forEach((l, i) => (now[tileOf(l)] = i));
    // The light of the season lies on the tiles beside the snake too.
    for (let k = 0; k < now.length; k++) if (now[k] >= 0 || look.order[k] >= 0) for (const v of [k, ...V.tiles[k].adj]) dirty.add(v);
    look.order = now;
    look.length = n;
    tell();
    if (water?.moving) water.cover(now);
    const berry = new Set(meals.filter((m) => m > 0).map((m) => tileOf(snake.body[m]))); // not under the eyes
    const food = new Set(snake.wanted.map(tileOf));
    if (snake.food >= 0) food.add(tileOf(snake.food));
    if (eaten && eaten.tile === tileOf(snake.head)) food.add(eaten.tile);
    for (let k = 0; k < now.length; k++) {
      flag(look.berry, k, berry.has(k) ? 1 : 0);
      flag(look.food, k, food.has(k) ? 1 : 0);
    }
  }

  function setRoute(fresh, now, given) {
    route = (given ?? snake.path().map(tileOf)).slice(0, -1);
    if (fresh) routeAt = now;
    showRoute(now);
  }
  function showRoute(now) {
    shown = reduced() ? route.length : F.crumbs(now - routeAt, route.length);
    const on = new Set(route.slice(0, shown));
    for (let k = 0; k < look.route.length; k++) flag(look.route, k, on.has(k) ? 1 : 0);
  }

  function setEnds() {
    const R = span();
    const line = (l, from, to) => {
      const [ax, ay] = from;
      const [bx, by] = to;
      const d = Math.hypot(bx - ax, by - ay) || 1;
      const [x, y] = heart(l);
      return { tile: tileOf(l), x, y, dx: (bx - ax) / d, dy: (by - ay) / d, to: R * (2 * moved - 1) };
    };
    const beside = (k) => V.tiles[k].adj.forEach((v) => dirty.add(v));
    look.head = moved < 1 ? line(snake.head, heart(snake.body[1]), heart(snake.head)) : null;
    if (look.head) dirty.add(look.head.tile), beside(look.head.tile);
    const old = look.tail?.tile;
    if (old !== undefined) dirty.add(old), beside(old);
    look.tail = moved < 1 && gone >= 0 ? line(gone, heart(gone), heart(snake.tail)) : null;
    if (look.tail) dirty.add(look.tail.tile), beside(look.tail.tile);
  }

  // The time for one tile, so that a long way to the food does not take long.
  const pace = () => (snake.given ? Math.min(RUN_MS[V.name], FAR_MS / Math.max(1, snake.path().length)) : WALK_MS);

  let gone = -1; // the tile that the tail leaves now
  function advance(now) {
    const from = heart(snake.body[1]);
    const at = heart(snake.head);
    const d = Math.hypot(at[0] - from[0], at[1] - from[1]) || 1;
    turn = [(at[0] - from[0]) / d, (at[1] - from[1]) / d];
    const wasGiven = snake.given;
    eaten = eaten && now - eaten.at < EAT_MS ? { ...eaten, tile: -1 } : null;
    const m = snake.step();
    gone = m.dropped;
    meals = meals.map((x) => x + 1);
    if (m.ate) {
      eats++;
      meals.unshift(0);
      const [x, y] = heart(m.to);
      eaten = { at: now + stepMs / 2, x, y, tile: tileOf(m.to) };
      if (!snake.given) waitUntil = now + stepMs + (wasGiven ? 500 : 250);
    }
    meals = meals.filter((x) => x < snake.body.length);
    if (m.ate) stepMs = pace();
    moved = 0;
    setLook();
    setRoute(m.ate, m.ate ? now + stepMs : now);
  }

  function face(now) {
    const a = heart(snake.body[1]);
    const b = heart(snake.head);
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const p = moved;
    let dx = turn[0] * (1 - p) + ((b[0] - a[0]) / d) * p;
    let dy = turn[1] * (1 - p) + ((b[1] - a[1]) / d) * p;
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
    const x = a[0] + (b[0] - a[0]) * p;
    const y = a[1] + (b[1] - a[1]) * p;
    const goal = pointer ?? (snake.food >= 0 ? heart(snake.food) : b);
    const gl = Math.hypot(goal[0] - x, goal[1] - y) || 1;
    if (now > nextBlink + 130) nextBlink = now + 1800 + chance() * 3000;
    if (now > nextTongue + 420) nextTongue = now + (snake.given ? 700 : 2400) + chance() * 2600;
    return {
      x,
      y,
      dx,
      dy,
      look: [(goal[0] - x) / gl, (goal[1] - y) / gl],
      blink: !reduced() && now >= nextBlink,
      tongue: !reduced() && p === 1 && now >= nextTongue ? (now - nextTongue) / 420 : 0,
      eat: eaten && now >= eaten.at && !reduced() ? [eaten.x, eaten.y, (now - eaten.at) / EAT_MS] : null,
    };
  }

  // Draw the cells that changed, and send only their boxes to the canvas.
  function draw(now) {
    const boxes = [];
    let x0, y0, x1, y1;
    const put = (i, code) => {
      if (codes[i] === code) return;
      codes[i] = code;
      px[i] = lut[code];
      const x = i % V.cols;
      const y = (i - x) / V.cols;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    };
    const box = (fill) => {
      [x0, y0, x1, y1] = [V.cols, V.rows, -1, -1];
      fill();
      if (x1 >= 0) boxes.push([x0, y0, x1 - x0 + 1, y1 - y0 + 1]);
    };
    if (!reduced() && now - airAt >= WEATHER_MS) {
      airAt = now;
      air = F.weather(V, look, root.dataset.mode, now / 1000, count(V.name === "tall"));
    }
    const top = [...air, ...F.marks(face(now))].filter(
      ([X, y, , on]) => X >= V.left && X < -V.left && y >= 0 && y < V.rows && (!on || F.onFace(V, look, X - V.left, y)),
    );
    const over = top.map(([X, y]) => y * V.cols + X - V.left);
    const keep = new Set(over);
    box(() => tops.forEach((i) => keep.has(i) || put(i, base[i])));
    for (const k of dirty)
      box(() => {
        for (let n = V.at[k]; n < V.at[k + 1]; n++) {
          const i = V.cells[n];
          const x = i % V.cols;
          base[i] = F.cell(V, look, x, (i - x) / V.cols);
          if (!keep.has(i)) put(i, base[i]);
        }
      });
    // The water draws all its cells again after each step, and one more time when it is still.
    if (water && (water.moving || wavy)) {
      const wet = paintWater(V, water, base, codes);
      if (wet) {
        const [l, t, r, b] = wet;
        for (let y = t; y < b; y++) for (let i = y * V.cols + l, end = y * V.cols + r; i < end; i++) px[i] = lut[codes[i]];
        boxes.push([l, t, r - l, b - t]);
      }
    }
    const moves = water?.moving ?? false;
    if (wavy !== moves) floor.dataset.water = moves ? "moving" : "still";
    wavy = moves;
    box(() => over.forEach((i, n) => put(i, top[n][2])));
    tops = over;
    dirty.clear();
    // Many small boxes cost more than one large box.
    const [l, t, r, b] = boxes.reduce((m, [x, y, w, h]) => [Math.min(m[0], x), Math.min(m[1], y), Math.max(m[2], x + w), Math.max(m[3], y + h)], [V.cols, V.rows, 0, 0]);
    if (boxes.length > 8) ctx.putImageData(img, 0, 0, l, t, r - l, b - t);
    else for (const box of boxes) ctx.putImageData(img, 0, 0, ...box);
  }

  function drawAll(now) {
    for (let y = 0, i = 0; y < V.rows; y++) for (let x = 0; x < V.cols; x++, i++) base[i] = F.cell(V, look, x, y);
    codes.set(base);
    recolor();
    tops = [];
    draw(now);
  }
  function recolor() {
    for (let i = 0; i < codes.length; i++) px[i] = lut[codes[i]];
    ctx.putImageData(img, 0, 0);
  }

  // The water costs some ms, so it starts in a quiet moment after the page, or with the first fruit.
  function pond() {
    water ??= new Water(V);
  }
  // A fruit falls on the water. Each fruit goes to the same field, so the waves affect each other.
  function splash(k, now, strength) {
    pond();
    if (!water.moving) flowed = now - 1000 * STEP;
    const [x, y] = V.tiles[k].heart;
    water.drop(x - V.left, y, strength);
    turned.set(k, water.steps + BOB_STEPS); // a new fruit does not move at once
    water.cover(look.order);
    flow(now);
  }
  function flow(now) {
    if (now - flowed > LATE_MS) flowed = now - LATE_MS;
    if (!water) return false;
    const from = water.steps;
    for (; water.moving && now - flowed >= 1000 * STEP - 1; flowed += 1000 * STEP) water.step();
    if (water.steps > from) float();
    return water.steps > from;
  }
  // The fruits go up and down with the water, and each one stays up or down for some steps.
  function float() {
    for (let k = 0; k < look.food.length; k++) {
      if (!look.food[k]) look.up[k] = 0;
      if (!look.food[k] || (water.moving && turned.get(k) > water.steps)) continue;
      const [x, y] = V.tiles[k].heart;
      const up = water.lift(x - V.left, y, look.up[k]);
      if (up !== look.up[k]) turned.set(k, water.steps + BOB_STEPS);
      flag(look.up, k, up);
    }
  }

  // The tiles that the pointer goes over light up, their neighbours a little less.
  function warm(from, to, now) {
    if (reduced()) return;
    for (const [x, y] of F.between(from ?? to, to, V.layout.unit)) {
      const k = V.ids[Math.floor(y) * V.cols + Math.floor(x) - V.left] ?? -1;
      if (k < 0 || !V.down[k]) continue;
      glow.set(k, now);
      for (const v of V.tiles[k].adj) if (V.down[v]) glow.set(v, Math.max(glow.get(v) ?? 0, now - F.GLOW_MS * 0.6));
    }
  }
  function showGlow(now) {
    for (const [k, at] of glow) {
      const w = F.warmth(now - at);
      flag(look.warm, k, w);
      if (!w) glow.delete(k);
    }
  }

  // With reduced motion a fruit makes no wave: its tile and the tiles beside it get a light.
  let fading = false;
  function light(k, now) {
    for (const v of [k, ...V.tiles[k].adj]) if (V.down[v]) glow.set(v, now - (v === k ? 0.2 : 0.4) * F.GLOW_MS);
    showGlow(now);
    if (fading) return;
    fading = true;
    const fade = (t) => {
      fading = reduced() && glow.size > 0;
      if (!fading) return;
      showGlow(t);
      if (dirty.size) draw(t);
      requestAnimationFrame(fade);
    };
    requestAnimationFrame(fade);
  }

  let raf = 0;
  let last = 0;
  let visible = true;
  const wake = () => {
    if (!raf && visible && !document.hidden && !reduced()) raf = requestAnimationFrame(frame);
    // The visitor turned motion off: no wave stays in the picture.
    if (reduced() && water?.moving) {
      water.rest();
      float();
      draw(performance.now());
    }
  };
  function frame(now) {
    raf = 0;
    const flowing = flow(now);
    if (now - last < FRAME_MS - 4) {
      if (flowing) draw(now); // the water moves in each frame of the screen, the snake in each second one
      return wake();
    }
    // A slow frame plays the time that passed. A very long gap plays as LONG_MS.
    let time = last ? Math.min(now - last, LONG_MS) : 0;
    last = now;
    if (moved === 1 && now >= waitUntil) advance(now);
    while (moved < 1 && time > 0) {
      const part = Math.min(time, (1 - moved) * stepMs);
      time -= part;
      moved = Math.min(1, moved + part / stepMs + 1e-6);
      if (moved === 1 && time > 0 && now >= waitUntil) advance(now);
    }
    setEnds();
    if (shown < route.length) showRoute(now);
    showGlow(now);
    draw(now);
    wake();
  }

  function feed(l) {
    const now = performance.now();
    const put = snake.feed(l);
    if (put) fed++;
    if (reduced()) {
      // No motion: the meal is the result.
      for (let n = 0; put && n < 900 && (snake.given || snake.wanted.length); n++) if (snake.step().ate) eats++;
      setLook();
      setRoute(false, now);
      light(tileOf(l), now);
      draw(now);
      return;
    }
    tell();
    splash(tileOf(l), now, put ? undefined : WATER.strength / 2);
    waitUntil = 0;
    if (put) {
      if (!snake.wanted.length) stepMs = pace();
      setLook();
      setRoute(!snake.wanted.length, now); // food that waits its turn does not change the route
    } else nextTongue = now; // a tap on the snake
    draw(now);
    wake();
  }

  const cellAt = (e) => {
    const box = floor.getBoundingClientRect();
    return [(e.clientX - box.left - box.width / 2) / V.c, (e.clientY - box.top) / V.c];
  };
  function nearest([x, y]) {
    const i = Math.floor(y) * V.cols + Math.floor(x) - V.left;
    const under = V.ground.local.get(V.ids[i]);
    if (under !== undefined) return under;
    let best = 0;
    let far = Infinity;
    V.ground.nodes.forEach((k, l) => {
      const d = Math.hypot(V.tiles[k].heart[0] - x, V.tiles[k].heart[1] - y);
      if (d < far) [best, far] = [l, d];
    });
    return best;
  }
  place.addEventListener("click", (e) => {
    if (!e.target.closest("a, button") && getSelection().isCollapsed) feed(nearest(cellAt(e)));
  });
  // A double tap on the floor must not select the words next to it.
  place.addEventListener("mousedown", (e) => {
    if (e.target === place || e.target.children.length > 1) e.preventDefault();
  });
  place.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const from = pointer;
    pointer = cellAt(e);
    warm(from, pointer, performance.now());
    const k = V.ids[Math.floor(pointer[1]) * V.cols + Math.floor(pointer[0]) - V.left] ?? -1;
    const hot = !e.target.closest("a, button") && V.ground.local.has(k) ? k : -1;
    if (hot === look.hot) return;
    for (const t of [hot, look.hot]) if (t >= 0) dirty.add(t);
    look.hot = hot;
    if (reduced()) draw(performance.now());
  });
  place.addEventListener("pointerleave", () => {
    pointer = null;
    if (look.hot >= 0) dirty.add(look.hot);
    look.hot = -1;
  });
  // The fruit hops up out of the key, and a new one comes in.
  const [kept, fly] = button.parentElement.querySelectorAll("svg");
  function hop() {
    if (reduced()) return;
    const low = { opacity: 0, transform: "translateY(25%)" };
    fly.animate([{ opacity: 1, transform: "translateY(0)" }, { opacity: 0, transform: "translateY(-110%)" }], { duration: 240, easing: "ease-out" });
    kept.animate([low, { ...low, offset: 0.4 }, { opacity: 1, transform: "translateY(0)" }], { duration: 360, easing: "ease-out" });
  }

  // The button: food on a tile in view that the snake reaches soon, but not at once.
  button.addEventListener("click", () => {
    hop();
    const top = -floor.getBoundingClientRect().top / V.c;
    const away = snake.distances();
    const want = SNACK_MS / RUN_MS[V.name];
    const list = V.ground.nodes
      .map((k, l) => ({ l, y: heart(l)[1], off: away[l] < 0 ? Infinity : Math.abs(away[l] - want) }))
      .filter(({ l, y }) => !snake.occ[l] && y > top + 8 && y < top + innerHeight / V.c - 8)
      .sort((a, b) => a.off - b.off);
    const good = list.filter(({ off }) => off <= 3);
    if (list.length) feed((good.length ? good[Math.floor(chance() * good.length)] : list[0]).l);
  });

  setSize();
  function show(given) {
    const now = performance.now();
    setLook();
    routeAt = 0;
    setRoute(false, now, given);
    drawAll(now);
  }
  setSnake(starts[V.name].body, starts[V.name].food);
  // The route of the still picture: a wider floor can have a second route of the same length.
  show(starts[V.name].route);
  floor.append(canvas);
  floor.classList.add("live");
  waitUntil = performance.now() + 500;

  addEventListener("palette", () => {
    lut = readColors();
    if (look.season !== root.dataset.season) {
      look.season = root.dataset.season;
      drawAll(performance.now());
    } else recolor();
  });
  let sizing = false;
  new ResizeObserver(async () => {
    const rows = Number(getComputedStyle(root).getPropertyValue("--rows"));
    if (sizing || (floor.clientWidth === V.width && rows === V.rows)) return;
    sizing = true;
    const body = snake.body.map(tileOf);
    const food = snake.food >= 0 ? tileOf(snake.food) : -1;
    const same = V.name;
    V = await measure(floor, V);
    sizing = false;
    gone = -1;
    moved = 1;
    meals = [];
    eaten = null;
    glow = new Map();
    dirty.clear();
    setSize();
    if (V.name === same) setSnake(body, food);
    else setSnake(starts[V.name].body, starts[V.name].food);
    show();
  }).observe(floor);
  new IntersectionObserver((es) => {
    visible = es.at(-1).isIntersecting;
    last = 0;
    wake();
  }).observe(floor);
  document.addEventListener("visibilitychange", () => {
    last = 0;
    wake();
  });
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", wake);
  wake();
}
