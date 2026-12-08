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
  MIN_REGION,
} from "../lib/fieldlayout.js";
import { Snake } from "../lib/snake.js";

const STATE_W = 64;
const STEP_MS = 120;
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
uniform float uColL; uniform float uColR; uniform float uBand0; uniform float uBand1; uniform vec4 uNote;
uniform vec3 uAccent; uniform vec3 uSignal;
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
    float hero = (1.0 - below) * smoothstep(uTextR, uTextR + 60.0, p.x);
    float side = smoothstep(uColR + 6.0, uColR + 16.0, p.x);
    z = max(hero, below * side * 0.5);
  }
  bool inNote = p.x > uNote.x && p.x < uNote.z && p.y > uNote.y && p.y < uNote.w;
  return inNote ? 0.0 : z * smoothstep(uTop - 4.0, uTop + 24.0, p.y);
}
float quilt(int k){ int i = (k * 73 + 41) % 5; return i == 2 ? 4.0 / 64.0 : i == 3 ? 8.0 / 64.0 : i == 4 ? 16.0 / 64.0 : 0.0; }
void main(){
  ivec2 s = ivec2(int(gl_FragCoord.x), int(uCanvas.y) - 1 - int(gl_FragCoord.y));
  ivec2 p = s + uOff;
  int id = tid(p);
  o = vec4(0.0);
  if (id == 0) return;
  int r = tid(p + ivec2(1, 0)); int d = tid(p + ivec2(0, 1));
  bool edge = id != r || id != d;
  // state: r body, g head, b pointer glow, a food
  vec4 st = tstate(id);
  if (edge) {
    if (r > 0) st = max(st, tstate(r));
    if (d > 0) st = max(st, tstate(d));
  }
  // Snake tiles: a gap of two dither pixels toward every neighbour (see shade()).
  bool gap = edge || tid(p - ivec2(1, 0)) != id || tid(p - ivec2(0, 1)) != id;
  if (gap && (st.g > 0.04 || st.r > 0.04)) return;
  float z = zone(vec2(s));
  float t = (float(bayer8(s)) + 0.5) / 64.0;
  float v = smoothstep(0.15, 0.6, z);
  if (edge) {
    if (st.a > 0.04 && v > 0.5) { o = vec4(uSignal, 1.0); return; }
    if (t >= smoothstep(0.02, 0.5, z)) return;
    float a = max(0.5 * z, min(1.0, st.b * 1.6) * z);
    a = a < 0.01 ? 0.0 : max(0.01, floor(a * 100.0 + 0.5) / 100.0);
    o = vec4(uAccent * a, a); return;
  }
  if (st.g > 0.04) { if (t < v) o = vec4(uSignal, 1.0); return; }
  if (st.a > 0.04) { if (t < (0.25 + 0.3 * st.a) * v) o = vec4(uSignal, 1.0); return; }
  if (st.r > 0.04) { if (t < (0.25 + 0.6 * st.r) * v) o = vec4(uAccent, 1.0); return; }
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

// Still mode (reduced motion, software GL): the worker plays and rasterizes one frame on
// the CPU; the page only colors it. The canvas scrolls with the hero.
async function startStill(canvas) {
  let frame = null;
  const ctx = canvas.getContext("2d");
  const paint = () => {
    if (!frame) return;
    const cs = getComputedStyle(document.documentElement);
    const accent = rgb(cs.getPropertyValue("--accent")).map((v) => v * 255);
    const signal = rgb(cs.getPropertyValue("--signal")).map((v) => v * 255);
    const img = ctx.createImageData(frame.cw, frame.ch);
    // Codes: 1..100 accent with that alpha in percent, SIGNAL the signal colour.
    for (let i = 0; i < frame.mask.length; i++) {
      const m = frame.mask[i];
      if (!m) continue;
      if (m === SIGNAL) img.data.set([...signal, 255], i * 4);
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
        still: { W: innerWidth, H: innerHeight, ...pageMarks(innerHeight) },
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
// phone band (below the actions, above the field note) and the bottom of the top bar.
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
  const n = rect(".field-note");
  const nv =
    n &&
    n.width > 0 &&
    getComputedStyle(document.querySelector(".field-note")).position ===
      "absolute";
  return {
    heroBottom: y(".hero", "bottom", H),
    band: actions + 24,
    bandEnd: y(".hero-text", "bottom", H) - 12,
    navBottom: y(".top", "bottom", 0),
    textRight: textRight || innerWidth * 0.5,
    colLeft: col.left + pad,
    colRight: col.right - pad,
    note: nv ? [n.left, n.top + scrollY, n.right, n.bottom + scrollY] : null,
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
    note: U(pMain, "uNote"),
    accent: U(pMain, "uAccent"),
    signal: U(pMain, "uSignal"),
  };

  let colors = { accent: [1, 1, 1], signal: [1, 1, 1] };
  const readColors = () => {
    const cs = getComputedStyle(document.documentElement);
    colors = {
      accent: rgb(cs.getPropertyValue("--accent")),
      signal: rgb(cs.getPropertyValue("--signal")),
    };
  };
  readColors();

  // Layout state, set by layout().
  let L = null;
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
  let heroVisible = true;
  let width = 0;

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
    snake = null;
    if (region.nodes.length >= MIN_REGION) {
      // Food prefers the right side, where the field is strongest.
      const weight = (l) => {
        const [sx] = toScreen(centers[local2tile[l]]);
        return 0.3 + Math.max(0, (sx - box[0]) / (box[2] - box[0]));
      };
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
        paintBody(1);
      } catch {
        snake = null; // a region with no room for a safe start: the tiles stay, no game
      }
    }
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
    if (snake.food >= 0)
      food[local2tile[snake.food]] =
        0.75 + 0.25 * Math.sin(performance.now() / 260);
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
        ((pointer.y + scrollY * SCROLL_K) / L.cell + L.margin + pointer.sy) /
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
      Math.round((scrollY * SCROLL_K) / L.cell);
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
    const Z = zones(L.FL, scrollY);
    gl.uniform1f(u.hero, Z.hero);
    gl.uniform1f(u.phone, Z.phone);
    gl.uniform1f(u.top, Z.top);
    gl.uniform1f(u.textR, Z.textR);
    gl.uniform1f(u.colL, Z.colL);
    gl.uniform1f(u.colR, Z.colR);
    gl.uniform1f(u.band0, Z.band0);
    gl.uniform1f(u.band1, Z.band1);
    gl.uniform4fv(u.note, Z.note);
    gl.uniform3fv(u.accent, colors.accent);
    gl.uniform3fv(u.signal, colors.signal);
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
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
    // At most 100 ms per frame: the first frame (lastDraw 0) or a frame after a pause
    // must not play many moves at once.
    const dtd = Math.min(100, now - lastDraw);
    lastDraw = now;
    if (snake && heroVisible && !reduced) {
      acc += dtd;
      while (acc >= STEP_MS) {
        acc -= STEP_MS;
        snake.step();
      }
      progress = acc / STEP_MS;
    }
    updateState(dtd);
    draw();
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

  let t = 0;
  addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => {
      // A height-only change (phone address bar) keeps the game.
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
    draw,
    layout,
  };
  return canvas.__field;
}
