// The far layer: the Spectre field with the snake, in an 8x8 Bayer ordered dither.
// Raw WebGL2, one low-resolution canvas fixed behind the page.
// Pass 1 (on resize): draw every tile with its id into a texture (instanced triangles).
// Pass 2 (per frame): one full-screen triangle reads the id, the tile state and a strength
// mask, then applies the Bayer threshold. Off pixels stay transparent.

import { largestComponent } from "../lib/graph.js";
import {
  fieldLayout,
  toScreen as toScreenL,
  zones,
  SIGNAL,
  INK,
  SHINE,
  MIN_REGION,
  TILE_R,
  fruitRows,
  foodWeight,
  MINI_FRUIT_S,
} from "../lib/fieldlayout.js";
import { Snake, rng, frameDelta } from "../lib/snake.js";
import { fieldSignal, inkShine } from "../lib/color.js";
import { particles, pixelsOf, count as fxCount } from "../lib/fx.js";
import { threshold } from "../lib/dither.js";
import { zoneStrength } from "../lib/fieldlayout.js";

const STATE_W = 64;
const STEP_MS = 260; // one tile per 260 ms: a calm glide (Tony 2026-12-08: slower)
const EAT_MS = 550; // the sparkle when the snake eats
const PAUSE_MS = 450; // after a meal the snake stops and looks at the new food
const REVEAL_MS = 40; // the planned route lights up one tile per 40 ms
const PATH_MARK = 0.3; // food channel value of a tile on the planned route
// Ease in and out: the head glides from tile to tile.
const SCROLL_K = 0.12; // far layer: moves at 12% of the scroll
const POINTER_PX = 7; // pointer parallax, CSS px

const VS_ID = `#version 300 es
in vec2 aPos; in vec2 aRot; in vec2 aOff; in float aId;
uniform vec2 uOrigin; uniform float uScale; uniform vec2 uSize;
flat out float vId;
void main(){
  vec2 w = vec2(aRot.x*aPos.x - aRot.y*aPos.y, aRot.y*aPos.x + aRot.x*aPos.y) + aOff;
  vec2 px = (w - uOrigin) * uScale;
  gl_Position = vec4(px / uSize * 2.0 - 1.0, 0.0, 1.0);
  vId = aId;
}`;
const FS_ID = `#version 300 es
precision highp float;
flat in float vId; out vec4 o;
void main(){ float id = vId + 1.0; o = vec4(mod(id, 256.0) / 255.0, floor(id / 256.0) / 255.0, 0.0, 1.0); }`;

const VS_MAIN = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
// Mirrors zoneStrength(), quilt() and shade() in src/lib/fieldlayout.js.
const FS_MAIN = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uId; uniform sampler2D uState;
uniform ivec2 uOff; uniform vec2 uCanvas;
uniform float uPhone; uniform float uHero; uniform float uTop; uniform float uTextR;
uniform float uColL; uniform float uColR; uniform float uBand0; uniform float uBand1;
uniform vec3 uAccent; uniform vec3 uSignal; uniform vec3 uInk; uniform vec3 uShine;
uniform sampler2D uCenter; uniform sampler2D uFruit; uniform float uS;
uniform vec4 uFace; uniform vec4 uFace2; uniform float uFaceOn; uniform vec3 uEat; uniform vec3 uFood; uniform int uFoodId;
out vec4 o;
int tid(ivec2 p){ vec4 c = texelFetch(uId, p, 0); return int(c.r * 255.0 + 0.5) + int(c.g * 255.0 + 0.5) * 256; }
vec4 tstate(int id){ int k = id - 1; return texelFetch(uState, ivec2(k % ${STATE_W}, k / ${STATE_W}), 0); }
int bayer8(ivec2 q){ int a = (q.x ^ q.y) & 7; int b = q.y & 7;
  return ((a & 1) << 5) | ((b & 1) << 4) | ((a & 2) << 2) | ((b & 2) << 1) | ((a & 4) >> 1) | ((b & 4) >> 2); }
float zone(vec2 p){
  float below = smoothstep(uHero - 30.0, uHero + 2.0, p.y);
  float z;
  if (uPhone > 0.5) {
    z = smoothstep(uBand0 - 2.0, uBand0 + 16.0, p.y) * (1.0 - smoothstep(uBand1 + 2.0, uBand1 + 22.0, p.y)) * 0.85;
  } else {
    float hero = (1.0 - below) * smoothstep(uTextR, uTextR + 45.0, p.x);
    float side = smoothstep(uColR + 6.0, uColR + 16.0, p.x);
    z = max(hero, below * side * 0.5);
  }
  return z * smoothstep(uTop - 4.0, uTop + 24.0, p.y);
}
float quilt(int k){ int i = (k * 73 + 41) % 5; return i == 2 ? 4.0 / 64.0 : i == 3 ? 8.0 / 64.0 : i == 4 ? 16.0 / 64.0 : 0.0; }
// Mirrors overlay(): -1 none, 100 accent, 101 signal, 102 ink, 103 shine.
int overlay(ivec2 ip, float t){
  vec2 p = vec2(ip) + 0.5;
  if (uEat.z < 1.0) {
    vec2 q = p - (floor(uEat.xy) + 0.5); vec2 a = abs(q); float rr = 3.0 + 7.0 * uEat.z;
    bool onRay = a.x < 0.5 || a.y < 0.5 || abs(a.x - a.y) < 0.6;
    if (onRay && abs(length(q) - rr) < 0.75 && t < 1.0 - uEat.z) return (a.x < 0.5 || a.y < 0.5) ? 101 : 100;
  }
  if (uFaceOn > 0.5) {
    vec2 d = uFace.zw; vec2 n = vec2(-d.y, d.x); vec2 c = floor(uFace.xy) + 0.5;
    if (uFace2.w > 0.0) {
      float len = floor(1.0 + 3.0 * sin(3.14159265 * min(1.0, uFace2.w)) + 0.5);
      vec2 s0 = c + d * uS * 1.05; float a = dot(p - s0, d); float cc = dot(p - s0, n);
      if (a >= 0.0 && a <= len && abs(cc) < 0.5) return 101;
      if (len >= 3.0 && a > len && a <= len + 1.5 && abs(abs(cc) - (a - len)) < 0.6) return 101;
    }
    for (int k = 0; k < 2; k++) {
      float side = k == 0 ? -1.0 : 1.0;
      ivec2 e = ivec2(floor(c + d * min(2.0, uS * 0.15) + n * 2.0 * side + uFace2.xy + 0.5));
      if (ip.x >= e.x - 1 && ip.x <= e.x && ip.y >= e.y - 1 && ip.y <= e.y) {
        if (ip.y == e.y) return 102;
        if (uFace2.z > 0.5) return 100;
        return ip.x == e.x - 1 ? 103 : 102;
      }
    }
  }
  // The fruit is clipped to its own tile (see overlay() in fieldlayout.js).
  if (uFood.z > 0.5 && tid(ip) == uFoodId) {
    ivec2 q = ip - ivec2(floor(uFood.xy));
    if (abs(q.x) <= 4 && abs(q.y) <= 4) {
      int f = int(texelFetch(uFruit, q + 4, 0).r * 255.0 + 0.5);
      if (f == 1) return 101; if (f == 2) return 100; if (f == 3) return 102; if (f == 4) return 103;
    }
  }
  return -1;
}
void main(){
  ivec2 s = ivec2(int(gl_FragCoord.x), int(uCanvas.y) - 1 - int(gl_FragCoord.y));
  ivec2 p = s + uOff;
  o = vec4(0.0);
  float z = zone(vec2(s));
  float t = (float(bayer8(s)) + 0.5) / 64.0;
  float v = smoothstep(0.15, 0.6, z);
  int id = tid(p);
  if (id == 0) return;
  if (v > 0.5) {
    int ov = overlay(p, t);
    if (ov == 100) { o = vec4(uAccent, 1.0); return; }
    if (ov == 101) { o = vec4(uSignal, 1.0); return; }
    if (ov == 102) { o = vec4(uInk, 1.0); return; }
    if (ov == 103) { o = vec4(uShine, 1.0); return; }
  }
  int r = tid(p + ivec2(1, 0)); int d = tid(p + ivec2(0, 1));
  bool edge = id != r || id != d;
  // state: r body, g head, b pointer glow, a food (1) or planned route (0.3)
  vec4 st = tstate(id);
  if (edge) {
    if (r > 0) st = max(st, tstate(r));
    if (d > 0) st = max(st, tstate(d));
  }
  // Snake tiles: a gap of two dither pixels toward every neighbour (see shade()).
  bool gap = edge || tid(p - ivec2(1, 0)) != id || tid(p - ivec2(0, 1)) != id;
  if (gap && (st.g > 0.04 || st.r > 0.04)) return;
  if (edge) {
    if (st.a > 0.6 && v > 0.5) { o = vec4(uSignal, 1.0); return; }
    if (st.a > 0.04 && v > 0.5) { o = vec4(uAccent * 0.85, 0.85); return; }
    if (t >= smoothstep(0.02, 0.5, z)) return;
    float a = max(0.5 * z, min(1.0, st.b * 1.6) * z);
    a = a < 0.01 ? 0.0 : max(0.01, floor(a * 100.0 + 0.5) / 100.0);
    o = vec4(uAccent * a, a); return;
  }
  if (st.g > 0.04) { if (t < v) o = vec4(uAccent, 1.0); return; }
  if (st.a > 0.6) return;
  int k = id - 1;
  vec2 c = texelFetch(uCenter, ivec2(k % ${STATE_W}, k / ${STATE_W}), 0).rg;
  vec2 dc = abs(vec2(p) + 0.5 - c);
  float rr = (dc.x + dc.y) / (${TILE_R.toFixed(2)} * uS);
  if (st.r > 0.04) {
    if (t < (0.35 + 0.5 * st.r) * v) o = vec4(uAccent, 1.0);
    return;
  }
  if (st.a > 0.04 && rr < 0.22 && v > 0.5) { o = vec4(uAccent, 1.0); return; }
  if (st.b > 0.04 && t < st.b * 0.35 * z) { o = vec4(uAccent * 0.7, 0.7); return; }
  if (t < quilt(id - 1) * z) o = vec4(uAccent * 0.4, 0.4);
}`;

// Compile all programs; with KHR_parallel_shader_compile, wait in later frames instead of
// blocking the main thread.
async function compileAll(gl, pairs) {
  const ext = gl.getExtension("KHR_parallel_shader_compile");
  const progs = pairs.map(([vs, fs]) => {
    const p = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ]) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      gl.attachShader(p, sh);
    }
    gl.linkProgram(p);
    return p;
  });
  if (ext) {
    while (
      !progs.every((p) => gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR))
    ) {
      await new Promise((r) => requestAnimationFrame(r));
    }
  }
  for (const p of progs) {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const info = gl
        .getAttachedShaders(p)
        .map((sh) => gl.getShaderInfoLog(sh))
        .join(" ");
      throw new Error(gl.getProgramInfoLog(p) + " " + info);
    }
  }
  return progs;
}

const rgb = (v) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(v.trim());
  const n = m ? parseInt(m[1], 16) : 0xffffff;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
// The field colours from the page tokens. The signal moves away from the accent when the
// two are too close (fieldSignal); ink and shine are the darker and lighter text tokens.
function fieldColors() {
  const cs = getComputedStyle(document.documentElement);
  const tok = (k) => cs.getPropertyValue(k).trim();
  const { ink, shine } = inkShine(tok("--surface"), tok("--content"));
  return {
    accent: rgb(tok("--accent")),
    signal: rgb(fieldSignal(tok("--accent"), tok("--signal"), tok("--surface"))),
    ink: rgb(ink),
    shine: rgb(shine),
  };
}

// Still mode (reduced motion, software GL): the worker plays and rasterizes one frame on
// the CPU; the page only colors it. The canvas scrolls with the hero.
async function startStill(canvas) {
  let frame = null;
  const ctx = canvas.getContext("2d");
  const paint = () => {
    if (!frame) return;
    const c = fieldColors();
    const [accent, signal, ink, shine] = [c.accent, c.signal, c.ink, c.shine].map(
      (v) => v.map((x) => x * 255),
    );
    const img = ctx.createImageData(frame.cw, frame.ch);
    // Codes: 1..100 accent with that alpha in percent, SIGNAL, INK and SHINE solid colours.
    for (let i = 0; i < frame.mask.length; i++) {
      const m = frame.mask[i];
      if (!m) continue;
      if (m === SIGNAL) img.data.set([...signal, 255], i * 4);
      else if (m === INK) img.data.set([...ink, 255], i * 4);
      else if (m === SHINE) img.data.set([...shine, 255], i * 4);
      else img.data.set([...accent, Math.round(m * 2.55)], i * 4);
    }
    ctx.putImageData(img, 0, 0);
  };
  // Only the newest run may paint: a resize starts a new worker and stops the old one.
  // Stopping a worker also settles its promise, so no caller waits for ever.
  let active = null;
  let cancel = null;
  const run = () =>
    new Promise((resolve, reject) => {
      cancel?.();
      const w = new Worker(new URL("./field-worker.js", import.meta.url), {
        type: "module",
      });
      active = w;
      cancel = () => {
        w.terminate();
        resolve();
      };
      w.onmessage = (e) => {
        w.terminate();
        if (active !== w) return resolve();
        active = null;
        if (e.data.error) return reject(new Error(e.data.error));
        frame = e.data;
        canvas.width = frame.cw;
        canvas.height = frame.ch;
        canvas.style.width = `${frame.cw * frame.cell}px`;
        canvas.style.height = `${frame.ch * frame.cell}px`;
        paint();
        resolve();
      };
      w.onerror = (err) => {
        w.terminate();
        if (active === w) active = null;
        reject(err);
      };
      w.postMessage({
        url: "/field.json",
        still: {
          W: innerWidth,
          H: innerHeight,
          season: document.documentElement.dataset.season,
          ...pageMarks(innerHeight),
        },
      });
    });
  await run();
  canvas.classList.add("on", "still");
  addEventListener("palette", paint);
  let width = innerWidth;
  let t = 0;
  addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => {
      if (innerWidth !== width) {
        width = innerWidth;
        run().catch(() => {});
      }
    }, 200);
  });
  canvas.__field = {
    mode: "still",
    snake: { steps: frame.steps },
    tiles: frame.mask.length,
  };
  return canvas.__field;
}

// Page positions (page px) that place the snake and fade the field: the hero bottom, the
// phone band (below the actions) and the bottom of the top bar.
function pageMarks(H) {
  const y = (sel, edge, dflt) => {
    const el = document.querySelector(sel);
    return el ? el.getBoundingClientRect()[edge] + scrollY : dflt;
  };
  const actions = y(".hero .actions", "bottom", H * 0.6);
  const rect = (sel) => document.querySelector(sel)?.getBoundingClientRect();
  // The right edge of the hero text: the widest of the name, the lines and the actions.
  const textRight = Math.max(
    0,
    ...[...document.querySelectorAll(".hero-text > *")].map((el) => {
      const r = document.createRange();
      r.selectNodeContents(el);
      return Math.min(
        el.getBoundingClientRect().right,
        r.getBoundingClientRect().right,
      );
    }),
  );
  const col = rect("main .work") ?? { left: 0, right: innerWidth };
  const cs = document.querySelector("main .work")
    ? getComputedStyle(document.querySelector("main .work"))
    : null;
  const pad = cs ? parseFloat(cs.paddingLeft) || 0 : 0;
  return {
    heroBottom: y(".hero", "bottom", H),
    band: actions + 24,
    bandEnd: y(".hero-text", "bottom", H) - 12,
    navBottom: y(".top", "bottom", 0),
    textRight: textRight || innerWidth * 0.5,
    colLeft: col.left + pad,
    colRight: col.right - pad,
  };
}

export async function start(canvas, { reduced = false } = {}) {
  if (reduced) return startStill(canvas);
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    premultipliedAlpha: true,
    powerPreference: "low-power",
  });
  if (!gl) return null;
  // Geometry and graph come from a worker, so the main thread stays free.
  const geo = await new Promise((resolve, reject) => {
    const w = new Worker(new URL("./field-worker.js", import.meta.url), {
      type: "module",
    });
    w.onmessage = (e) => {
      w.terminate();
      if (e.data.error) reject(new Error(e.data.error));
      else resolve(e.data);
    };
    w.onerror = (e) => reject(e);
    w.postMessage({ url: "/field.json" });
  });
  const N = geo.N;
  const centers = Array.from({ length: N }, (_, i) => [
    geo.centers[i * 2],
    geo.centers[i * 2 + 1],
  ]);
  const fullAdj = Array.from({ length: N }, (_, i) =>
    Array.from(geo.list.subarray(geo.offsets[i], geo.offsets[i + 1])),
  );
  const [pId, pMain] = await compileAll(gl, [
    [VS_ID, FS_ID],
    [VS_MAIN, FS_MAIN],
  ]);

  // Instanced tile geometry.
  const tri = geo.tri;
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const buf = (arr, loc, size, div) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(loc, div);
  };
  const ids = new Float32Array(N).map((_, i) => i);
  buf(tri, gl.getAttribLocation(pId, "aPos"), 2, 0);
  buf(geo.rot, gl.getAttribLocation(pId, "aRot"), 2, 1);
  buf(geo.off, gl.getAttribLocation(pId, "aOff"), 2, 1);
  buf(ids, gl.getAttribLocation(pId, "aId"), 1, 1);
  gl.bindVertexArray(null);
  const emptyVao = gl.createVertexArray();

  // Tile state texture: r body, g head, b pointer glow, a food.
  const rows = Math.ceil(N / STATE_W);
  const state = new Uint8Array(STATE_W * rows * 4);
  const stateTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, stateTex);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA8,
    STATE_W,
    rows,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    state,
  );
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);

  // Tile centres in id-texture px (for the thinner tail), set by layout().
  const centerData = new Float32Array(STATE_W * rows * 2);
  const centerTex = gl.createTexture();
  // The fruit sprite of the season: 9 x 9 codes (1 fruit, 2 leaf, 3 ink, 4 shine).
  const fruitTex = gl.createTexture();
  // Layout state, set by layout().
  let L = null;
  let fruitKey = "";
  const setFruit = () => {
    const season = document.documentElement.dataset.season || "winter";
    // Small tiles get the small sprite (fruitRows), so the fruit fits in its tile.
    const sc = L ? L.scale : Infinity;
    const key = `${season}:${sc >= MINI_FRUIT_S}`;
    if (key === fruitKey) return;
    fruitKey = key;
    const rowsF = fruitRows(season, sc);
    const map = { ".": 0, f: 1, l: 2, k: 3, s: 4 };
    const data = new Uint8Array(81);
    rowsF.forEach((row, y) => [...row].forEach((ch, x) => (data[y * 9 + x] = map[ch])));
    gl.bindTexture(gl.TEXTURE_2D, fruitTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 9, 9, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
  };
  setFruit();

  const idTex = gl.createTexture();
  const fbo = gl.createFramebuffer();

  const U = (p, n) => gl.getUniformLocation(p, n);
  const u = {
    origin: U(pId, "uOrigin"),
    scale: U(pId, "uScale"),
    size: U(pId, "uSize"),
    id: U(pMain, "uId"),
    st: U(pMain, "uState"),
    off: U(pMain, "uOff"),
    canvas: U(pMain, "uCanvas"),
    hero: U(pMain, "uHero"),
    top: U(pMain, "uTop"),
    phone: U(pMain, "uPhone"),
    textR: U(pMain, "uTextR"),
    colL: U(pMain, "uColL"),
    colR: U(pMain, "uColR"),
    band0: U(pMain, "uBand0"),
    band1: U(pMain, "uBand1"),
    accent: U(pMain, "uAccent"),
    signal: U(pMain, "uSignal"),
    ink: U(pMain, "uInk"),
    shine: U(pMain, "uShine"),
    center: U(pMain, "uCenter"),
    fruit: U(pMain, "uFruit"),
    s: U(pMain, "uS"),
    face: U(pMain, "uFace"),
    face2: U(pMain, "uFace2"),
    faceOn: U(pMain, "uFaceOn"),
    eat: U(pMain, "uEat"),
    food: U(pMain, "uFood"),
    foodId: U(pMain, "uFoodId"),
  };

  let colors = fieldColors();
  const readColors = () => {
    colors = fieldColors();
    setFruit();
  };
  readColors();

  let snake = null;
  let body = new Float32Array(N);
  let sig = new Float32Array(N);
  let food = new Float32Array(N);
  let glow = new Float32Array(N);
  const onBodyBuf = new Uint8Array(N);
  let local2tile = [];
  let tile2local = new Int32Array(N).fill(-1);
  let progress = 1;
  let last = performance.now();
  let acc = 0;
  let pointer = { x: -1e4, y: -1e4, nx: 0, ny: 0, sx: 0, sy: 0 };
  // Life touches, on a seeded clock (no Math.random): blinks, tongue flicks, the eat sparkle,
  // the pause after a meal, and the planned route.
  const life = rng(20261208);
  const t0 = performance.now();
  let nextBlink = t0 + 2200;
  let nextTongue = t0 + 3600;
  let prevHead = -1;
  let eatAt = -1e9;
  let eatPos = [0, 0];
  let pauseUntil = 0;
  let pathT = new Float32Array(N);
  let planStart = t0;
  let pathFood = -1;
  let heroVisible = true;
  let width = 0;
  let paged = false; // the canvas scrolls with the page (phone), see layout()

  function layout() {
    const W = innerWidth;
    const H = innerHeight;
    const marks = pageMarks(H);
    const { heroBottom } = marks;
    const FL = fieldLayout(W, H, heroBottom, marks.band, marks);
    const { phone, cell, e, cw, ch, originScreen, box } = FL;
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - H);
    const margin = Math.ceil(POINTER_PX / cell) + 2;
    const fw = cw + margin * 2;
    const fh = ch + margin * 2 + Math.ceil((maxScroll * SCROLL_K) / cell);
    const scale = e / cell; // id-texture px per edge unit
    const origin = [
      originScreen[0] - margin / scale,
      originScreen[1] - margin / scale,
    ];
    canvas.width = cw;
    canvas.height = ch;
    // Exact multiples of the cell, so the dot mask lines up with the pixels.
    canvas.style.width = `${cw * cell}px`;
    canvas.style.height = `${ch * cell}px`;
    // Hotfix (fast fling on a phone): on a phone the field shows only in the snake band
    // of the hero. The canvas then sits in the page and scrolls with it on the compositor,
    // and nothing in the draw reads the scroll position. A fixed canvas that the main
    // thread redraws for each scroll position lags the page in a fast fling (jitter).
    paged = phone;
    canvas.classList.toggle("paged", paged);
    fx?.c.classList.toggle("paged", paged);
    L = {
      W,
      H,
      phone,
      cell,
      e,
      cw,
      ch,
      fw,
      fh,
      margin,
      scale,
      origin,
      heroBottom,
      navBottom: FL.navBottom,
      FL,
    };
    setFruit(); // the sprite size follows the tile size

    gl.bindTexture(gl.TEXTURE_2D, idTex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      fw,
      fh,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    );
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      idTex,
      0,
    );
    gl.viewport(0, 0, fw, fh);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(pId);
    gl.uniform2f(u.origin, origin[0], origin[1]);
    gl.uniform1f(u.scale, scale);
    gl.uniform2f(u.size, fw, fh);
    gl.bindVertexArray(vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, tri.length / 2, N);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // The snake plays on the tiles in the strong part of the hero (scroll 0).
    const toScreen = (c) => toScreenL(FL, c);
    const region = largestComponent(fullAdj, (i) => {
      const [sx, sy] = toScreen(centers[i]);
      return sx > box[0] && sx < box[2] && sy > box[1] && sy < box[3];
    });
    local2tile = region.nodes;
    tile2local = new Int32Array(N).fill(-1);
    region.nodes.forEach((g, l) => (tile2local[g] = l));
    body = new Float32Array(N);
    sig = new Float32Array(N);
    food = new Float32Array(N);
    glow = new Float32Array(N);
    pathT = new Float32Array(N);
    pathFood = -1;
    snake = null;
    for (let i = 0; i < N; i++) {
      centerData[i * 2] = (centers[i][0] - origin[0]) * scale;
      centerData[i * 2 + 1] = (centers[i][1] - origin[1]) * scale;
    }
    gl.bindTexture(gl.TEXTURE_2D, centerTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, STATE_W, rows, 0, gl.RG, gl.FLOAT, centerData);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    if (region.nodes.length >= MIN_REGION) {
      // Food goes only where its fruit is drawn whole, and prefers the right side.
      const Z0 = zones(FL, 0);
      const weight = (l) => foodWeight(FL, Z0, toScreen(centers[local2tile[l]]));
      try {
        snake = new Snake(region.adj, {
          seed: (Math.random() * 1e9) | 0,
          startLen: phone ? 4 : 5,
          maxLen: Math.max(
            6,
            Math.min(14, Math.floor(region.nodes.length * 0.3)),
          ),
          growAt: 5,
          weight,
        });
        prevHead = snake.body[1];
        replan(performance.now());
        paintBody(1);
      } catch {
        snake = null; // a region with no room for a safe start: the tiles stay, no game
      }
    }
  }

  // The planned route: the tiles from the head to the food. A new food lights it again from
  // the head, one tile at a time.
  function replan(now) {
    pathT.fill(0);
    if (!snake) return;
    if (snake.food !== pathFood) {
      pathFood = snake.food;
      planStart = now;
    }
    snake.path().forEach((l, k) => (pathT[local2tile[l]] = k + 1));
  }

  function paintBody(prog) {
    if (!snake) return;
    const len = snake.body.length;
    for (let i = 0; i < len; i++) {
      const g = local2tile[snake.body[i]];
      const v = 1 - (0.5 * i) / len;
      body[g] = Math.max(body[g] * 0.3, i === 0 ? v * (0.35 + 0.65 * prog) : v);
    }
    const head = local2tile[snake.head];
    sig.fill(0);
    food.fill(0);
    sig[head] = 0.55 + 0.45 * prog;
    // The planned route: a crumb on each tile, food channel 0.3 (the food itself is 1).
    const now = performance.now();
    for (let i = 0; i < N; i++) {
      const k = pathT[i];
      if (k && now - planStart > (k - 1) * REVEAL_MS) food[i] = PATH_MARK;
    }
    if (snake.food >= 0) food[local2tile[snake.food]] = 1;
  }

  function updateState(dt) {
    const decay = Math.exp(-dt / 260);
    // Tail trail fades; body tiles get set again by paintBody.
    const onBody = onBodyBuf.fill(0);
    if (snake) for (const l of snake.body) onBody[local2tile[l]] = 1;
    for (let i = 0; i < N; i++) if (!onBody[i]) body[i] *= decay;
    paintBody(progress);
    // Pointer glow: tiles within a few units of the pointer.
    const gd = Math.exp(-dt / 140);
    if (L && !reduced) {
      const ux =
        L.origin[0] + (pointer.x / L.cell + L.margin + pointer.sx) / L.scale;
      const uy =
        L.origin[1] +
        ((pointer.y + scrollY * (paged ? 1 : SCROLL_K)) / L.cell + L.margin + pointer.sy) /
          L.scale;
      const R = 4.2;
      for (let i = 0; i < N; i++) {
        const dx = centers[i][0] - ux;
        const dy = centers[i][1] - uy;
        const d2 = dx * dx + dy * dy;
        const target = d2 < R * R ? 0.55 * (1 - Math.sqrt(d2) / R) ** 1.5 : 0;
        glow[i] =
          target > glow[i] ? glow[i] + (target - glow[i]) * 0.35 : glow[i] * gd;
      }
    }
    for (let i = 0; i < N; i++) {
      const o = i * 4;
      state[o] = Math.min(255, body[i] * 255);
      state[o + 1] = Math.min(255, sig[i] * 255);
      state[o + 2] = Math.min(255, glow[i] * 255);
      state[o + 3] = Math.min(255, food[i] * 255);
    }
    gl.bindTexture(gl.TEXTURE_2D, stateTex);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      STATE_W,
      rows,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      state,
    );
  }

  function draw() {
    if (!L) return;
    pointer.sx += (pointer.nx * (POINTER_PX / L.cell) - pointer.sx) * 0.08;
    pointer.sy += (pointer.ny * (POINTER_PX / L.cell) - pointer.sy) * 0.08;
    const ox = L.margin + Math.round(pointer.sx);
    const oy =
      L.margin +
      Math.round(pointer.sy) +
      (paged ? 0 : Math.round((scrollY * SCROLL_K) / L.cell));
    gl.viewport(0, 0, L.cw, L.ch);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(pMain);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, idTex);
    gl.uniform1i(u.id, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, stateTex);
    gl.uniform1i(u.st, 1);
    // Clamp both ways: overscroll (scrollY < 0) must not read above row 0.
    gl.uniform2i(u.off, ox, Math.max(1, Math.min(oy, L.fh - L.ch - 1)));
    gl.uniform2f(u.canvas, L.cw, L.ch);
    const Z = zones(L.FL, paged ? 0 : scrollY);
    gl.uniform1f(u.hero, Z.hero);
    gl.uniform1f(u.phone, Z.phone);
    gl.uniform1f(u.top, Z.top);
    gl.uniform1f(u.textR, Z.textR);
    gl.uniform1f(u.colL, Z.colL);
    gl.uniform1f(u.colR, Z.colR);
    gl.uniform1f(u.band0, Z.band0);
    gl.uniform1f(u.band1, Z.band1);
    gl.uniform3fv(u.accent, colors.accent);
    gl.uniform3fv(u.signal, colors.signal);
    gl.uniform3fv(u.ink, colors.ink);
    gl.uniform3fv(u.shine, colors.shine);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, centerTex);
    gl.uniform1i(u.center, 2);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, fruitTex);
    gl.uniform1i(u.fruit, 3);
    gl.uniform1f(u.s, L.scale);
    setLife(performance.now());
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
  }

  // A tile centre in id-texture px.
  const idPx = (g) => [centerData[g * 2], centerData[g * 2 + 1]];
  // The face, the fruit and the sparkle (see overlay() in fieldlayout.js).
  function setLife(now) {
    if (!snake || prevHead < 0) {
      gl.uniform1f(u.faceOn, 0);
      gl.uniform3f(u.food, 0, 0, 0);
      gl.uniform3f(u.eat, 0, 0, 1);
      return;
    }
    const a = idPx(local2tile[prevHead]);
    const b = idPx(local2tile[snake.head]);
    // The face sits at the centre of the head tile and looks the way the snake goes. It is
    // part of the tile: no shape moves between tiles.
    const c = b;
    // Before the first step the neck and the head can be one tile: then face right.
    const dl = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const d = dl > 0 ? [(b[0] - a[0]) / dl, (b[1] - a[1]) / dl] : [1, 0];
    let look = [0, 0];
    let fc = null;
    if (snake.food >= 0) {
      fc = idPx(local2tile[snake.food]);
      const lx = fc[0] - c[0];
      const ly = fc[1] - c[1];
      const ll = Math.hypot(lx, ly) || 1;
      look = [(lx / ll) * 0.9, (ly / ll) * 0.9];
    }
    if (now > nextBlink + 140) nextBlink = now + 2600 + life() * 3200;
    if (now > nextTongue + 420) nextTongue = now + 3400 + life() * 3600;
    const blink = !reduced && now >= nextBlink && now < nextBlink + 140 ? 1 : 0;
    const tongue = !reduced && now >= nextTongue ? (now - nextTongue) / 420 : 0;
    gl.uniform1f(u.faceOn, 1);
    gl.uniform4f(u.face, c[0], c[1], d[0], d[1]);
    gl.uniform4f(u.face2, look[0], look[1], blink, tongue);
    // The fruit bobs by one pixel.
    const bob = !reduced && Math.sin(now / 420) > 0.4 ? 1 : 0;
    if (fc) gl.uniform3f(u.food, fc[0], fc[1] - bob, 1);
    else gl.uniform3f(u.food, 0, 0, 0);
    gl.uniform1i(u.foodId, snake.food >= 0 ? local2tile[snake.food] + 1 : 0);
    const age = (now - eatAt) / EAT_MS;
    gl.uniform3f(u.eat, eatPos[0], eatPos[1], age < 1 && !reduced ? age : 1);
  }

  // The seasonal layer: a 2D canvas over the field at the same pixel size, about 20 frames
  // per second, only where the zone is strong (never over text). Off with reduced motion.
  let fx = null;
  let fxLast = 0;
  let fxCol = null;
  let fxFrom = null;
  function startFx() {
    if (reduced) return;
    const c = document.createElement("canvas");
    c.id = "fx";
    c.setAttribute("aria-hidden", "true");
    canvas.after(c);
    fx = { c, ctx: c.getContext("2d") };
    c.classList.add("on");
    c.classList.toggle("paged", paged);
  }
  function drawFx(now) {
    const { c, ctx } = fx;
    if (c.width !== L.cw || c.height !== L.ch) {
      c.width = L.cw;
      c.height = L.ch;
      c.style.width = canvas.style.width;
      c.style.height = canvas.style.height;
    }
    ctx.clearRect(0, 0, L.cw, L.ch);
    const de = document.documentElement.dataset;
    const season = de.season || "winter";
    const mode = de.mode || "dark";
    const Z = zones(L.FL, paged ? 0 : scrollY);
    // The colour strings change only when the palette changes.
    if (fxFrom !== colors) {
      const css = (v) => `rgb(${v.map((x) => Math.round(x * 255)).join(",")})`;
      fxCol = { a: css(colors.accent), s: css(colors.signal), k: css(colors.ink), w: css(colors.shine) };
      fxFrom = colors;
    }
    const col = fxCol;
    const t = (now - t0) / 1000;
    for (const p of particles(season, t, L.cw, L.ch, fxCount(L.phone), 7)) {
      for (const [x, y, k, a] of pixelsOf(season, mode, p, threshold)) {
        if (x < 0 || y < 0 || x >= L.cw || y >= L.ch) continue;
        if (zoneStrength(Z, x, y) < 0.35) continue;
        ctx.globalAlpha = a;
        ctx.fillStyle = col[k];
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  let raf = 0;
  let lastDraw = 0;
  function frame(now) {
    raf = 0;
    const fps = L?.phone ? 24 : 40;
    if (now - lastDraw < 1000 / fps - 2) {
      schedule();
      return;
    }
    // The snake keeps time: a slow frame (a software GPU, a busy page, the card worlds
    // compiling their shaders) plays the moves of the real time that passed, up to a cap.
    // Only the first frame (lastDraw 0) counts as 100 ms. A hidden tab resets lastDraw
    // (visibilitychange), so it never plays many moves at once.
    const dtd = frameDelta(now - lastDraw, lastDraw === 0);
    lastDraw = now;
    if (snake && heroVisible && !reduced) {
      if (now >= pauseUntil) acc += dtd;
      while (acc >= STEP_MS) {
        acc -= STEP_MS;
        prevHead = snake.head;
        const foodTile = snake.food;
        const m = snake.step();
        if (m.ate && foodTile >= 0) {
          eatAt = now;
          eatPos = idPx(local2tile[foodTile]);
          pauseUntil = now + PAUSE_MS;
          acc = 0;
        }
        replan(now);
      }
      progress = acc / STEP_MS;
    }
    updateState(dtd);
    draw();
    // About 20 frames per second, on any display refresh rate.
    if (fx && now - fxLast >= 48) {
      fxLast = now;
      drawFx(now);
    }
    scheduleIfShown();
  }
  function schedule() {
    if (!raf && !document.hidden && !reduced)
      raf = requestAnimationFrame(frame);
  }
  function scheduleIfShown() {
    // On a phone the field is only in the hero band: no frames when the hero is away.
    if (!(L?.phone && !heroVisible)) schedule();
  }

  function still() {
    updateState(1000);
    draw();
  }

  const yieldNow = () => new Promise((r) => setTimeout(r, 0));
  await yieldNow();
  layout();
  width = innerWidth;
  schedule();
  canvas.classList.add("on");
  startFx();

  let t = 0;
  addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => {
      // A height-only change (phone address bar) keeps the game. A canvas in the page
      // (phone) keeps its size too: the address bar must not move or redraw the field.
      if (innerWidth === width && paged) return;
      if (innerWidth !== width) {
        width = innerWidth;
        layout();
      } else if (L) {
        const keep = snake;
        const keepState = [body, sig, food, local2tile, tile2local];
        layout();
        if (keep && local2tile.length === keepState[3].length) {
          snake = keep;
          [body, sig, food, local2tile, tile2local] = keepState;
        }
      }
    }, 180);
  });
  addEventListener("palette", () => {
    readColors();
    if (reduced) still();
  });
  addEventListener(
    "scroll",
    () => {
      if (reduced) still();
    },
    { passive: true },
  );
  addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse") return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.nx = -(e.clientX / innerWidth - 0.5) * 2;
      pointer.ny = -(e.clientY / innerHeight - 0.5) * 2;
    },
    { passive: true },
  );
  document.addEventListener("pointerleave", () => {
    pointer.x = pointer.y = -1e4;
  });
  document.addEventListener("visibilitychange", () => {
    last = performance.now();
    lastDraw = last;
    schedule();
  });
  const hero = document.querySelector(".hero");
  if (hero) {
    new IntersectionObserver((es) => {
      heroVisible = es[0].isIntersecting;
      if (heroVisible) schedule();
    }).observe(hero);
  }
  // Exposed for the end-to-end tests (frame time and state).
  canvas.__field = {
    get snake() {
      return snake;
    },
    get tiles() {
      return N;
    },
    // The head centre in canvas pixels at scroll 0, the planned route length and the colours.
    get head() {
      if (!snake) return null;
      const p = idPx(local2tile[snake.head]);
      return [p[0] - L.margin, p[1] - L.margin];
    },
    get route() {
      let n = 0;
      for (const v of pathT) if (v > 0) n++;
      return n;
    },
    get colors() {
      return colors;
    },
    get fx() {
      return !!fx;
    },
    draw,
    layout,
  };
  return canvas.__field;
}
