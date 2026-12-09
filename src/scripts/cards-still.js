// Card pictures on a software GPU (pass 9): one still frame of each card world, drawn once
// with raw WebGL and the same shaders as the live cards (card-glsl.js), so every visitor
// sees the world. No three.js and no loop: a software GPU must not burn the CPU on every
// frame. Redrawn on a palette change and on a resize. If WebGL fails, the dot pictures stay.
import { PLATE_H } from "../lib/visuals.js";
import {
  sceneOf,
  layerOffsets,
  forward,
  STILL_TIME,
  LAYERS,
} from "../lib/worlds.js";
import {
  WORLD_FS,
  PLATE_FS,
  EXTRA_W,
  EXTRA_H,
  R,
  cardLayout,
  drawLabels,
} from "./card-glsl.js";

// A full-canvas quad; vP is the plate position (plate units) of the fragment. The canvas
// shows 2 * EXTRA_W plate units across and 2 * PLATE_H * EXTRA_H up (as the live camera).
const VS = `attribute vec2 aPos; uniform vec2 uScale; varying vec2 vP;
void main(){ vP = aPos * uScale; gl_Position = vec4(aPos, 0.0, 1.0); }`;
const PRE = "precision highp float;\n";
// Outside the rounded plate: no pixel (the live cards draw a rounded mesh).
const CUT = `void main(){
  { vec2 q0 = abs(vP) - (uHalf - uR); if (length(max(q0, 0.0)) + min(max(q0.x, q0.y), 0.0) - uR > 0.0) discard; }`;

// Compile and link without waiting: with KHR_parallel_shader_compile the driver does the
// work off the main thread, and done() says when it is ready (pass 9: no long task).
function program(gl, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [
    [gl.VERTEX_SHADER, VS],
    [gl.FRAGMENT_SHADER, PRE + fs],
  ]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.bindAttribLocation(p, 0, "aPos");
  gl.linkProgram(p);
  return p;
}
const linked = (gl, p) => {
  if (!gl.getProgramParameter(p, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(p) || "link");
  return p;
};
// A pause between two pieces of work, so no task gets long (idle time when there is some).
const pause = (ms = 0) =>
  new Promise((res) =>
    "requestIdleCallback" in window ? requestIdleCallback(() => res(), { timeout: 400 + ms }) : setTimeout(res, ms),
  );

/** A CSS color as [r, g, b] in 0..1 (the shaders take the page colors as they are). */
function rgb(x, v) {
  x.fillStyle = "#000";
  x.fillStyle = v;
  const s = String(x.fillStyle);
  if (s[0] === "#")
    return [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
  const m = s.match(/[\d.]+/g) || [0, 0, 0];
  return m.slice(0, 3).map((n) => Number(n) / 255);
}

export function start(cardEls) {
  const cards = [...cardEls];
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", {
    alpha: true,
    premultipliedAlpha: false,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  if (!gl) return null;
  const par = gl.getExtension("KHR_parallel_shader_compile");
  const worldP = program(gl, WORLD_FS);
  const plateP = program(gl, PLATE_FS.replace("void main(){", CUT));
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW,
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = () => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    return t;
  };
  const worldTex = tex();
  const labelTex = tex();
  const fb = gl.createFramebuffer();
  const labelCanvas = document.createElement("canvas");
  const probe = document.createElement("canvas").getContext("2d");
  const lay = new Float32Array(LAYERS * 2);

  const set = (p, name, v) => {
    const l = gl.getUniformLocation(p, name);
    if (l === null) return;
    if (typeof v === "number") gl.uniform1f(l, v);
    else if (v.length === 2) gl.uniform2fv(l, v);
    else if (v.length === 3) gl.uniform3fv(l, v);
    else if (v.length === 4) gl.uniform4fv(l, v);
    else gl.uniform2fv(l, v); // uLay: LAYERS x vec2
  };

  // Pass 9: one card per task, with a pause between, so a software GPU makes no long task.
  // A newer draw (palette, resize) stops an older one.
  let gen = 0;
  const draw = async () => {
    const my = ++gen;
    const css = getComputedStyle(document.documentElement);
    const col = (n) => rgb(probe, css.getPropertyValue(n).trim());
    const dark = document.documentElement.dataset.mode === "dark";
    // The same colors as the live cards (cards.js paint).
    const colors = {
      uBase: col("--raised"),
      uGlareColor: dark ? col("--content") : [1, 1, 1],
      uSub: col("--card-subject"),
      uSec: col("--card-second"),
      uC0: col("--accent"),
      uC1: col("--signal"),
      uC2: col("--content"),
      uWin: col("--card-face"),
      uBand: col("--card-band"),
      uFrame: col("--card-frame"),
      uText: col("--card-text"),
      uMuted: col("--card-text-muted"),
    };
    const dpr = Math.min(2, devicePixelRatio || 1);
    for (const el of cards) {
      await pause();
      if (my !== gen) return;
      const out = el.querySelector(".plate-gl");
      const r = out.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const w = Math.round(r.width);
      const unit = (2 * EXTRA_W) / w;
      const L = cardLayout(unit);
      // The world: one still moment, at art size, into a texture.
      const travel = STILL_TIME;
      layerOffsets(travel, 0, 0, lay);
      gl.bindTexture(gl.TEXTURE_2D, worldTex);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        L.size[0],
        L.size[1],
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      );
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        worldTex,
        0,
      );
      gl.viewport(0, 0, L.size[0], L.size[1]);
      gl.useProgram(worldP);
      const wu = {
        ...colors,
        uScene: sceneOf(el.dataset.kind),
        uTime: travel,
        uWorld: L.world,
        uSize: L.size,
        uSteer: [0, 0],
        uFwd: forward(travel),
        uScale: [1, 1],
      };
      for (const [k, v] of Object.entries(wu)) set(worldP, k, v);
      const ll = gl.getUniformLocation(worldP, "uLay");
      if (ll !== null) gl.uniform2fv(ll, lay);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      // The plate: frame, bands, text and the world window, flat (no tilt, no lift).
      drawLabels(labelCanvas, el.dataset, L);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, labelTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        labelCanvas,
      );
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, worldTex);
      canvas.width = out.width = Math.round(r.width * dpr);
      canvas.height = out.height = Math.round(r.height * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(plateP);
      const pu = {
        ...colors,
        uGlare: [0.4, 0.3],
        uTilt: [0, 0],
        uHover: 0,
        uHalf: [1, PLATE_H],
        uR: R,
        uUnit: unit,
        uBands: L.bands,
        uWorld: L.world,
        uSize: L.size,
        uScale: [EXTRA_W, PLATE_H * EXTRA_H],
      };
      for (const [k, v] of Object.entries(pu)) set(plateP, k, v);
      gl.uniform1i(gl.getUniformLocation(plateP, "uWorldTex"), 0);
      gl.uniform1i(gl.getUniformLocation(plateP, "uLabel"), 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      const ctx = out.getContext("2d");
      ctx.clearRect(0, 0, out.width, out.height);
      ctx.drawImage(canvas, 0, 0);
      el.classList.add("drawn");
    }
  };
  // Wait for the shaders (off the main thread where the driver can) and for the fonts of
  // the labels, then draw once.
  const go = async () => {
    if (par) while (![worldP, plateP].every((p) => gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR))) await pause(50);
    linked(gl, worldP);
    linked(gl, plateP);
    await document.fonts?.ready;
    await draw();
  };
  go().catch(() => {});
  addEventListener("palette", draw);
  let t = 0;
  addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(draw, 200);
  });
  return { draw };
}
