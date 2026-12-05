// Spectre background renderer core (no DOM): WebGL2, 1-bit ordered dither, two instanced
// draws per frame. It runs in a worker (OffscreenCanvas) or on the main thread.
//
// Pass 1 (fill): each tile draws the straight Tile(1,1) (12 triangles) with one flat
// dither density. Pass 2 (edges): each tile draws one thin quad along each of its 14 edges.
// In the edge frame (u along the edge, v along the left normal, the tile inside at v > 0)
// the true boundary is the curve v = f(u). The quad paints the band |v - f| < gap as the
// edge line, and the lobe f < v < 0 (outside the chord, inside the curve) with the tile's
// own density. The lobe 0 < v < f belongs to the neighbour, which paints it from its side,
// because f is odd about the edge midpoint. The result is the exact curved tiling, drawn
// as lines of one width along the true tile boundaries.
//
// The canvas has one pixel per device pixel (capped), and CSS sizes it, so nothing moves the
// layout. The dither is Bayer 8x8, computed in the shader (no texture).
import {
  SPECTRE,
  tiles,
  CENTER,
  apply,
  morph,
  outline,
  pan,
  curve,
} from "./spectre.mjs";

const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;
// Bayer 8x8 ordered dither: the threshold rank of a cell, 0..63.
export function bayer8(x, y) {
  x &= 7;
  y &= 7;
  const a = x ^ y;
  return ((a & 1) << 5) | ((y & 1) << 4) | ((a & 2) << 2) | ((y & 2) << 1) | ((a & 4) >> 1) | ((y & 4) >> 2);
}
export const bit = (tone, x, y) => tone > (bayer8(x, y) + 0.5) / 64;

// Tone of a tile: one light fill for all tiles, and a darker fill only for the rare tiles
// at an odd multiple of 30 degrees (the second Spectre of each Mystic, about 1 in 9).
export const DENSITY = { field: 0.125, odd: 0.375 };
export const densityOf = (t) => (t.k % 2 ? DENSITY.odd : DENSITY.field);

// One tile size on every screen: 30 CSS px per edge, a tile about 130 px across.
export const EDGE = 30;

const XF = `
uniform vec2 uPan;
uniform float uScale;
uniform vec2 uRes;
vec4 place(vec4 xf, vec2 q) {
  vec2 w = vec2(xf.x*q.x - xf.y*q.y, xf.y*q.x + xf.x*q.y) + xf.zw;
  vec2 px = (w - uPan) * uScale + 0.5*uRes;
  vec4 p = vec4(px / uRes * 2.0 - 1.0, 0.0, 1.0);
  p.y = -p.y;
  return p;
}`;
// The calm field lowers the density smoothly near the text: by uCalmK.z inside the ellipse
// d < uCalmK.x, not at all past d = uCalmK.y (d in half box sizes; see calmAt).
const DITHER = `
uniform vec4 uCalm;
uniform vec3 uCalmK;
uniform vec3 uBg;
uniform vec3 uInk;
int bayer8(ivec2 p) {
  int x = p.x & 7, y = p.y & 7, a = x ^ y;
  return ((a & 1) << 5) | ((y & 1) << 4) | ((a & 2) << 2) | ((y & 2) << 1) | ((a & 4) >> 1) | ((y & 4) >> 2);
}
vec3 dither(float density) {
  vec2 p = gl_FragCoord.xy;
  vec2 r = max(0.5 * (uCalm.zw - uCalm.xy), vec2(1.0));
  float d = length((p - 0.5 * (uCalm.xy + uCalm.zw)) / r);
  float calm = 1.0 - uCalmK.z * (1.0 - smoothstep(uCalmK.x, uCalmK.y, d));
  float th = (float(bayer8(ivec2(p))) + 0.5) / 64.0;
  return density * calm > th ? uInk : uBg;
}`;

const FILL_VS = `${HEAD}
layout(location=0) in vec2 aPos;
layout(location=1) in vec4 aXf;
layout(location=2) in float aDens;
flat out float vDens;
${XF}
void main(){
  vDens = aDens;
  gl_Position = place(aXf, aPos);
}`;

const FILL_FS = `${HEAD}
flat in float vDens;
out vec4 o;
${DITHER}
void main(){ o = vec4(dither(vDens), 1.0); }`;

const EDGE_VS = `${HEAD}
layout(location=1) in vec4 aXf;
layout(location=2) in float aDens;
uniform vec2 uC[14];
uniform float uH;
uniform float uCap;
out vec2 vUV;
flat out float vDens;
${XF}
void main(){
  int e = gl_VertexID / 6;
  int k = gl_VertexID - e * 6;
  float cx = (k == 1 || k == 4 || k == 5) ? 1.0 : 0.0;
  float cy = (k == 2 || k == 3 || k == 5) ? 1.0 : 0.0;
  vec2 a = uC[e];
  vec2 d = uC[e == 13 ? 0 : e + 1] - a;
  float u = mix(-uCap, 1.0 + uCap, cx);
  float v = mix(-uH, uH, cy);
  vUV = vec2(u, v);
  vDens = aDens;
  gl_Position = place(aXf, a + d * u + vec2(-d.y, d.x) * v);
}`;

const EDGE_FS = `${HEAD}
in vec2 vUV;
flat in float vDens;
uniform vec3 uW;
uniform float uGap;
uniform float uScale;
out vec4 o;
${DITHER}
const float TAU = 6.2831853;
void main(){
  float u = vUV.x, v = vUV.y, f = 0.0, dist;
  if (u <= 0.0) dist = length(vUV);
  else if (u >= 1.0) dist = length(vec2(u - 1.0, v));
  else {
    float s1 = sin(TAU*u), c1 = cos(TAU*u);
    float s2 = 2.0*s1*c1, c2 = c1*c1 - s1*s1;
    float s3 = s1*c2 + c1*s2, c3 = c1*c2 - s1*s2;
    f = uW.x*s1 + uW.y*s2 + uW.z*s3;
    float fp = TAU*(uW.x*c1 + 2.0*uW.y*c2 + 3.0*uW.z*c3);
    dist = abs(v - f) * inversesqrt(1.0 + fp*fp);
  }
  if (dist * uScale < uGap) { o = vec4(uBg, 1.0); return; }
  if (u > 0.0 && u < 1.0 && v < 0.0 && v > f) { o = vec4(dither(vDens), 1.0); return; }
  discard;
}`;

// Classic 8x8 Bayer index, the same formula as the shader. 0..63.
// Ear clipping of a simple counterclockwise polygon: triangle index list.
export function triangulate(P) {
  const idx = P.map((_, i) => i);
  const out = [];
  const cr = (a, b, c) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inTri = (p, a, b, c) =>
    cr(a, b, p) > 0 && cr(b, c, p) > 0 && cr(c, a, p) > 0;
  let guard = 0;
  while (idx.length > 3 && guard++ < 1000) {
    for (let i = 0; i < idx.length; i++) {
      const [ia, ib, ic] = [
        idx[(i + idx.length - 1) % idx.length],
        idx[i],
        idx[(i + 1) % idx.length],
      ];
      const [a, b, c] = [P[ia], P[ib], P[ic]];
      if (cr(a, b, c) <= 0) continue;
      if (
        idx.some(
          (j) => j !== ia && j !== ib && j !== ic && inTri(P[j], a, b, c),
        )
      )
        continue;
      out.push(ia, ib, ic);
      idx.splice(i, 1);
      break;
    }
  }
  out.push(...idx);
  return out;
}

// The half height of the edge quads: the largest offset of the curve w, in edge units.
export function reach(w, n = 256) {
  let m = 0;
  for (let i = 0; i <= n; i++) m = Math.max(m, Math.abs(curve(i / n, w)));
  return m;
}

// The calm field, the same formula as the shader: the density factor at a point. d is the
// distance from the middle of the box in half box sizes (an ellipse through the box sides).
// The factor is 1 - k[2] up to d = k[0], 1 past d = k[1], smooth between.
export function calmAt(x, y, rect, k) {
  if (!rect) return 1;
  const rx = Math.max(1, (rect[2] - rect[0]) / 2);
  const ry = Math.max(1, (rect[3] - rect[1]) / 2);
  const d = Math.hypot((x - (rect[0] + rect[2]) / 2) / rx, (y - (rect[1] + rect[3]) / 2) / ry);
  const t = Math.min(1, Math.max(0, (d - k[0]) / (k[1] - k[0])));
  return 1 - k[2] * (1 - t * t * (3 - 2 * t));
}

// The pan snapped to whole cells, so the edges move in whole steps and never shimmer. The
// dither dots stay fixed on the screen; only the geometry moves.
export function snap(p, scale) {
  return [Math.round(p[0] * scale) / scale, Math.round(p[1] * scale) / scale];
}

// Level-4 Delta supertile (4401 Spectres), made once, with each tile middle.
let memo = null;
export function patch4() {
  if (!memo) {
    const all = tiles(4);
    let cx = 0;
    let cy = 0;
    const mids = all.map(({ M }) => apply(M, CENTER));
    for (const m of mids) {
      cx += m[0] / all.length;
      cy += m[1] / all.length;
    }
    memo = all.map(({ M }, i) => {
      const k =
        ((Math.round(Math.atan2(M[3], M[0]) / (Math.PI / 6)) % 12) + 12) % 12;
      return {
        c: M[0],
        s: M[3],
        x: M[2] - cx,
        y: M[5] - cy,
        mx: mids[i][0] - cx,
        my: mids[i][1] - cy,
        k,
      };
    });
  }
  return memo;
}


// Tiles whose middle is inside the canvas box (CSS px) plus the pan range and a margin.
export function cull(width, height, edge) {
  const hw = width / edge / 2 + 7;
  const hh = height / edge / 2 + 6;
  return patch4().filter((t) => Math.abs(t.mx) < hw && Math.abs(t.my) < hh);
}

// The view at time s (seconds): snapped pan, curve weights, scale in cells per edge unit.
export function view(s, P) {
  const scale = P.edge / P.cell;
  const sp = snap(pan(s / P.cycle), scale);
  return { p: sp, w: morph(s / P.cycle), scale };
}

// P (frame parameters): W, H (cells), cell (CSS px per cell), edge (CSS px, 0 = EDGE),
// cycle (s), gap (half width of the gap between tiles, in cells), calm ([x0, y0, x1, y1] in
// cells, y down, or null), calmK ([inner, outer, cut], see calmAt), colors ([bg, ink] as
// 0..1 RGB), tiles (from cull).

// WebGL2 renderer on a canvas or an OffscreenCanvas. Returns null when WebGL2 or the
// shaders fail.
export function createGL(canvas) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
  if (!gl) return null;
  const program = (vsrc, fsrc) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vsrc], [gl.FRAGMENT_SHADER, fsrc]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    return p;
  };
  const progs = [program(FILL_VS, FILL_FS), program(EDGE_VS, EDGE_FS)];
  if (progs.some((p) => !gl.getProgramParameter(p, gl.LINK_STATUS))) return null;
  const names = ["uPan", "uScale", "uRes", "uCalm", "uCalmK", "uBg", "uInk", "uC", "uH", "uCap", "uW", "uGap"];
  const U = progs.map((p) => Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)])));
  const tri = triangulate(SPECTRE);
  gl.bindVertexArray(gl.createVertexArray());
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(tri.flatMap((i) => SPECTRE[i])), gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(0);
  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, ib);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 20, 0);
  gl.vertexAttribDivisor(1, 1);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 20, 16);
  gl.vertexAttribDivisor(2, 1);
  gl.enableVertexAttribArray(2);
  gl.useProgram(progs[1]);
  gl.uniform2fv(U[1].uC, new Float32Array(SPECTRE.flat()));
  let built = null;
  const draw = (s, P) => {
    if (built !== P.tiles) {
      const d = new Float32Array(P.tiles.length * 5);
      P.tiles.forEach((t, i) => d.set([t.c, t.s, t.x, t.y, densityOf(t)], i * 5));
      gl.bindBuffer(gl.ARRAY_BUFFER, ib);
      gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
      built = P.tiles;
    }
    const { W, H, colors } = P;
    const v = view(s, P);
    const gap = P.gap;
    const pad = (gap + 1) / v.scale;
    const cr = P.calm || [-1e4, -1e4, -1e4, -1e4];
    gl.viewport(0, 0, W, H);
    progs.forEach((p, i) => {
      gl.useProgram(p);
      const u = U[i];
      gl.uniform2f(u.uPan, v.p[0], v.p[1]);
      gl.uniform1f(u.uScale, v.scale);
      gl.uniform2f(u.uRes, W, H);
      gl.uniform4f(u.uCalm, cr[0], H - cr[3], cr[2], H - cr[1]);
      gl.uniform3f(u.uCalmK, P.calmK[0], P.calmK[1], P.calm ? P.calmK[2] : 0);
      gl.uniform3fv(u.uBg, colors[0]);
      gl.uniform3fv(u.uInk, colors[1]);
      if (i === 0) {
        gl.clearColor(colors[0][0], colors[0][1], colors[0][2], 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, tri.length, P.tiles.length);
      } else {
        gl.uniform3f(u.uW, v.w[0], v.w[1], v.w[2]);
        gl.uniform1f(u.uH, reach(v.w, 64) + pad);
        gl.uniform1f(u.uCap, pad);
        gl.uniform1f(u.uGap, gap);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 84, P.tiles.length);
      }
    });
  };
  return {
    mode: "webgl",
    draw,
    // Draw the frame at s and return the count of ink cells and a hash of all cells.
    read(s, P) {
      draw(s, P);
      const px = new Uint8Array(P.W * P.H * 4);
      gl.readPixels(0, 0, P.W, P.H, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const bg = P.colors[0].map((c) => Math.round(c * 255));
      let ink = 0;
      let h = 2166136261;
      for (let i = 0; i < px.length; i += 4) {
        const on = Math.abs(px[i] - bg[0]) + Math.abs(px[i + 1] - bg[1]) + Math.abs(px[i + 2] - bg[2]) > 4;
        if (on) ink++;
        h = Math.imul(h ^ (on ? 1 : 0) ^ (i & 0xff), 16777619);
      }
      return { ink, total: P.W * P.H, hash: h >>> 0 };
    },
    // GPU time per frame in ms (EXT_disjoint_timer_query_webgl2): median of n frames.
    async gpuTime(n, s0, P, tick) {
      const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
      if (!ext) return null;
      const out = [];
      for (let i = 0; i < n; i++) {
        const q = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        draw(s0 + i * 7.3, P);
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        for (let j = 0; j < 200 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); j++) await tick();
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) out.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(q);
      }
      out.sort((a, b) => a - b);
      return { median: out[out.length >> 1], p95: out[Math.floor(out.length * 0.95)], max: out[out.length - 1], n: out.length };
    },
  };
}

// Canvas 2D renderer (no WebGL2): the same frame, for one still image. The red channel
// carries the density of the fills (and 0 for the gap strokes); the threshold, the calm
// field and the colours are the shader's. The pixel pass runs in slices; yieldTo(fn) runs fn
// later (an idle callback), so no slice is a long task.
export function create2D(canvas, yieldTo = (f) => f()) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  let job = 0;
  const draw = (s, P, done = () => {}) => {
    const my = ++job;
    const { W, H, colors } = P;
    const v = view(s, P);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
    ctx.setTransform(v.scale, 0, 0, v.scale, W / 2 - v.p[0] * v.scale, H / 2 - v.p[1] * v.scale);
    ctx.lineWidth = (2 * P.gap) / v.scale;
    ctx.strokeStyle = "#000";
    // The vector pass also runs in slices: first all fills, then all gap strokes (so no
    // later fill covers a stroke).
    const T = P.tiles;
    const path = (t) => {
      const p2 = new Path2D();
      outline([t.c, -t.s, t.x, t.s, t.c, t.y], v.w, 12).forEach((p, i) => (i ? p2.lineTo(p[0], p[1]) : p2.moveTo(p[0], p[1])));
      p2.closePath();
      return p2;
    };
    const paths = [];
    let i0 = 0;
    const vector = () => {
      if (my !== job) return;
      const stroke = i0 >= T.length;
      for (let n = 0; n < 60 && i0 < 2 * T.length; n++, i0++) {
        if (!stroke && i0 < T.length) {
          const t = T[i0];
          paths[i0] = path(t);
          ctx.fillStyle = `rgb(${Math.round(densityOf(t) * 255)},0,0)`;
          ctx.fill(paths[i0]);
        } else if (stroke) ctx.stroke(paths[i0 - T.length]);
        if (!stroke && i0 + 1 === T.length) {
          i0++;
          break;
        }
      }
      if (i0 < 2 * T.length) yieldTo(vector);
      else pixels();
    };
    const pixels = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const img = ctx.getImageData(0, 0, W, H);
      const d = img.data;
      const [bg, ink] = colors.map((c) => c.map((x) => Math.round(x * 255)));
      const rows = Math.max(1, Math.floor(200000 / W));
      const slice = (y0) => {
        if (my !== job) return;
        for (let y = y0; y < Math.min(H, y0 + rows); y++)
          for (let x = 0; x < W; x++) {
            const i = (y * W + x) * 4;
            const tone = (d[i] / 255) * calmAt(x + 0.5, y + 0.5, P.calm, P.calmK);
            const c = bit(tone, x, H - 1 - y) ? ink : bg;
            d[i] = c[0];
            d[i + 1] = c[1];
            d[i + 2] = c[2];
            d[i + 3] = 255;
          }
        if (y0 + rows < H) yieldTo(() => slice(y0 + rows));
        else {
          ctx.putImageData(img, 0, 0);
          done();
        }
      };
      slice(0);
    };
    vector();
  };
  return { mode: "canvas", draw };
}

// The frame loop around a WebGL2 renderer. It runs in the worker (worker.mjs) or, when the
// browser has no OffscreenCanvas, on the main thread. post(msg) sends status to the page;
// raf(fn) asks for the next frame. Messages in:
//   init  {canvas, o: {still, offset, fps}, P, css: [w, h], hidden}
//   size  {P, css}     theme {colors}     vis {seen, hidden}
//   read  {id, s}      gpu   {id, n}
// Messages out: ready {tiles}, nogl, frame {frames, paused}, reply {id, value}.
// The loop runs at most o.fps frames per second, and only while the canvas is on screen
// and the tab is visible. Reduced motion (o.still) draws one frame per change.
export function createHost(post, raf) {
  let canvas = null;
  let r = null;
  let o = null;
  let P = null;
  let t0 = 0;
  let seen = true;
  let hidden = false;
  let frames = 0;
  let id = 0;
  let last = -1e9;
  let paused = false;
  let measuring = false;
  const status = () => post({ type: "frame", frames, paused });
  const time = () => (o.still ? 0 : (performance.now() - t0) / 1000) + o.offset;
  const frame = () => {
    r.draw(time(), P);
    frames++;
    status();
  };
  const run = (t) => {
    id = 0;
    if (!seen || hidden) {
      paused = true;
      status();
      return;
    }
    paused = false;
    if (!measuring && t - last >= 1000 / o.fps - 2) {
      last = t;
      frame();
    }
    id = raf(run);
  };
  const wake = () => {
    if ((hidden || !seen) && !paused) {
      paused = true;
      status();
    }
    if (!o.still && !id && seen && !hidden) id = raf(run);
  };
  const resize = (m) => {
    P = { ...P, ...m.P };
    P.edge = P.edge || EDGE;
    if (canvas.width !== P.W) canvas.width = P.W;
    if (canvas.height !== P.H) canvas.height = P.H;
    P.tiles = cull(m.css[0], m.css[1], P.edge);
    frame();
  };
  const tick = () => new Promise((res) => raf(res));
  return async (m) => {
    if (m.type === "init") {
      canvas = m.canvas;
      o = m.o;
      hidden = !!m.hidden;
      t0 = performance.now();
      r = createGL(canvas);
      if (!r) return post({ type: "nogl" });
      resize(m);
      post({ type: "ready", tiles: P.tiles.length });
      wake();
    } else if (!r) {
      return;
    } else if (m.type === "size") resize(m);
    else if (m.type === "theme") {
      P.colors = m.colors;
      frame();
    } else if (m.type === "vis") {
      if ("seen" in m) seen = m.seen;
      if ("hidden" in m) hidden = m.hidden;
      wake();
    } else if (m.type === "read") post({ type: "reply", id: m.id, value: r.read(m.s, P) });
    else if (m.type === "gpu") {
      // The loop draws nothing while the timer queries run.
      measuring = true;
      const value = await r.gpuTime(m.n, time(), P, tick);
      measuring = false;
      post({ type: "reply", id: m.id, value });
    }
  };
}

// The shader sources, for the compile check in the tests.
export const SHADERS = { FILL_VS, FILL_FS, EDGE_VS, EDGE_FS };
