// The mid layer: three.js work cards. One shared renderer draws each card scene (a plate
// with an edge, a soft glare and a particle visual) and copies the frame into the card's
// own 2D canvas. The plate tilts and lifts toward the pointer; the particles float above
// it, so they shift against the plate (depth inside the card).

import {
  WebGLRenderer,
  Scene,
  PerspectiveCamera,
  Group,
  Mesh,
  LineLoop,
  BufferGeometry,
  Float32BufferAttribute,
  ShapeGeometry,
  Shape,
  ShaderMaterial,
  PlaneGeometry,
  CustomBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  LineBasicMaterial,
  Color,
  ColorManagement,
  LinearSRGBColorSpace,
  CanvasTexture,
  NearestFilter,
  WebGLRenderTarget,
  OrthographicCamera,
} from "three";
import { PLATE_H } from "../lib/visuals.js";
import { sceneOf, layerOffsets, advance, frameDue, backoff, forward, STILL_TIME, LAYERS } from "../lib/worlds.js";
import { WORLD_FS, PLATE_FS, FOV, EXTRA_W, EXTRA_H, R, cardLayout, drawLabels } from "./card-glsl.js";
import { artRect, viewArt, windowRect } from "../lib/dive.js";
import { wireDive } from "./dive.js";

function roundedRect(w, h, r) {
  const s = new Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

const plateVS = `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// The plate is a pixel-art foil card (method after Hugo Duprez, Sprite Fusion, "Cosmos foil").
// One art pixel is 2 CSS px. The layers, from the back:
// 1. Frame: a band of 5 art px with a light dithered holo fill (the tilt shifts the colours),
//    a solid outer and inner line in the frame colour, and a small gem in each corner.
// 2. Title band and footer band: strips one step from the face; the text comes from a canvas
//    texture (uLabel).
// 3. Art window (pass 8): an endless pixel world of the project (world-glsl.js), with
//    parallax layers at 6 depths, a sky and particles. Tilt and scroll steer the camera.
// 4. Holo sheen: a soft band across the card that moves with the tilt.
// All card colors come from cardcolors.js (pass 6 contrast gates).
// 5. Sparkles: 4-point stars that light up at their own tilt angle.
const worldVS = `void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const worldFS = WORLD_FS;
const plateFS = PLATE_FS;
// A soft shadow under the plate. It grows and moves away when the card lifts.
const shadowFS = `uniform vec2 uHalf; uniform float uR; uniform float uHover; uniform vec2 uTilt; uniform vec3 uInk; uniform float uStrength; varying vec2 vP;
void main(){
  // Pass 9: a smaller shadow that stays inside the canvas at full lift (the canvas ends
  // 0.126 plate units below the plate; the shadow ends 0.105 below it).
  vec2 p = vP - vec2(-uTilt.x * 0.02, -0.025 - 0.02 * uHover);
  vec2 q = abs(p) - (uHalf - uR - 0.02);
  float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uR;
  float a = (1.0 - smoothstep(-0.02, 0.04 + 0.04 * uHover, sd)) * (0.16 + 0.24 * uHover) * uStrength;
  gl_FragColor = vec4(uInk * a, a);
}`;
const css = (name) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// Colors pass through unchanged: the page tokens are sRGB and the shaders output them as is.
ColorManagement.enabled = false;

export function start(cardEls, { reduced = false } = {}) {
  let renderer;
  try {
    renderer = new WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: "low-power",
    });
  } catch {
    return null;
  }
  const coarse = matchMedia("(pointer: coarse)").matches || innerWidth < 832;
  // A phone draws the cards at 1 device px per CSS px: the art is 2 CSS px per art pixel and
  // the text is 1 texel per CSS px, so nothing is lost, and the GPU does 1/4 of the work
  // (the 60 fps gate). The canvas scales up with crisp pixels (.plate-gl.lowres in CSS).
  const dpr = coarse ? 1 : Math.min(2, devicePixelRatio || 1);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = LinearSRGBColorSpace;

  const camera = new PerspectiveCamera(
    FOV,
    (EXTRA_W * 2) / (EXTRA_H * 2 * PLATE_H),
    0.1,
    20,
  );
  const visH = 2 * PLATE_H * EXTRA_H;
  camera.position.set(0, 0, visH / 2 / Math.tan((FOV * Math.PI) / 360));
  camera.lookAt(0, 0, 0);

  const plateGeo = new ShapeGeometry(roundedRect(2, 2 * PLATE_H, R), 12);
  const shadowGeo = new PlaneGeometry(2.24, 2 * PLATE_H + 0.3);
  // Premultiplied alpha: the shaders output colour times alpha.
  const premul = { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, transparent: true, depthWrite: false };
  const edgePts = roundedRect(2, 2 * PLATE_H, 0.075)
    .getPoints(16)
    .map((p) => [p.x, p.y, 0.001]);
  const edgeGeo = new BufferGeometry().setAttribute(
    "position",
    new Float32BufferAttribute(edgePts.flat(), 3),
  );

  const quadGeo = new PlaneGeometry(2, 2);
  const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const cards = [...cardEls].map((el, i) => {
    const kind = el.dataset.kind;
    const seed = Number(el.dataset.seed) || i + 1;
    const out = el.querySelector(".plate-gl");
    out.classList.toggle("lowres", dpr < (devicePixelRatio || 1));
    const ctx = out.getContext("2d");
    const scene = new Scene();
    const group = new Group();
    scene.add(group);
    const shadowMat = new ShaderMaterial({
      uniforms: {
        uHalf: { value: [1, PLATE_H] },
        uR: { value: R },
        uHover: { value: 0 },
        uTilt: { value: [0, 0] },
        uInk: { value: new Color(0, 0, 0) },
        uStrength: { value: 1 },
      },
      vertexShader: plateVS,
      fragmentShader: shadowFS,
      ...premul,
    });
    const shadow = new Mesh(shadowGeo, shadowMat);
    shadow.position.z = -0.06;
    // Drawn first and never in front: a tilted plate dips below z = -0.06 at one side.
    shadow.renderOrder = -1;
    shadowMat.depthTest = false;
    // In the opaque list (custom blending still applies), so renderOrder puts it first.
    shadowMat.transparent = false;
    scene.add(shadow);
    const plateMat = new ShaderMaterial({
      uniforms: {
        uBase: { value: new Color() },
        uGlareColor: { value: new Color() },
        uGlare: { value: [0.4, 0.3] },
        uTilt: { value: [0, 0] },
        uHover: { value: 0 },
        uHalf: { value: [1, PLATE_H] },
        uR: { value: R },
        uUnit: { value: 0.01 },
        uC0: { value: new Color() },
        uC1: { value: new Color() },
        uC2: { value: new Color() },
        uWin: { value: new Color() },
        uBand: { value: new Color() },
        uFrame: { value: new Color() },
        uText: { value: new Color() },
        uMuted: { value: new Color() },
        uLabel: { value: null },
        // Frame width, bottom of the title band, top of the footer band (plate units).
        uBands: { value: [0.05, 0.4, -0.45, 0] },
        // Pass 8: the world in the art window (world-glsl.js).
        uScene: { value: sceneOf(kind) },
        uTime: { value: 0 },
        uWorld: { value: [-0.95, -0.45, 0.95, 0.4] },
        uSub: { value: new Color() },
        uSec: { value: new Color() },
        uLay: { value: new Float32Array(LAYERS * 2) },
        uSteer: { value: [0, 0] },
        uFwd: { value: 0 },
        uSize: { value: [1, 1] },
        uWorldTex: { value: null },
      },
      vertexShader: plateVS,
      fragmentShader: plateFS,
    });
    // The world pass shares the uniform objects of the plate (one place to set them).
    const pu0 = plateMat.uniforms;
    const rt = new WebGLRenderTarget(1, 1, { magFilter: NearestFilter, minFilter: NearestFilter, depthBuffer: false });
    pu0.uWorldTex.value = rt.texture;
    const worldMat = new ShaderMaterial({
      uniforms: Object.fromEntries(
        ["uScene", "uTime", "uWorld", "uSub", "uSec", "uLay", "uSteer", "uFwd", "uSize", "uGlareColor", "uC0", "uC1", "uWin"].map((k) => [k, pu0[k]]),
      ),
      vertexShader: worldVS,
      fragmentShader: worldFS,
      depthTest: false,
      depthWrite: false,
    });
    const worldScene = new Scene();
    const quad = new Mesh(quadGeo, worldMat);
    quad.frustumCulled = false;
    worldScene.add(quad);
    const labelCanvas = document.createElement("canvas");
    const label = new CanvasTexture(labelCanvas);
    label.magFilter = NearestFilter;
    label.minFilter = NearestFilter;
    label.generateMipmaps = false;
    plateMat.uniforms.uLabel.value = label;
    group.add(new Mesh(plateGeo, plateMat));
    const edgeMat = new LineBasicMaterial({ color: new Color() });
    group.add(new LineLoop(edgeGeo, edgeMat));

    return {
      el,
      out,
      ctx,
      labelCanvas,
      label,
      scene,
      group,
      plateMat,
      shadowMat,
      edgeMat,
      rt,
      worldScene,
      tx: 0,
      ty: 0,
      x: 0,
      y: 0,
      hover: 0,
      th: 0,
      world: sceneOf(kind),
      travel: reduced ? STILL_TIME : seed * 37,
      lay: new Float32Array(LAYERS * 2),
      sy: 0,
      visible: false,
      started: false,
      w: 0,
      h: 0,
    };
  });

  const paint = () => {
    const base = new Color(css("--raised"));
    const frame = new Color(css("--card-frame"));
    const subject = new Color(css("--card-subject"));
    const second = new Color(css("--card-second"));
    const content = new Color(css("--content"));
    const accent = new Color(css("--accent"));
    const signal = new Color(css("--signal"));
    const dark = document.documentElement.dataset.mode === "dark";
    for (const c of cards) {
      c.shadowMat.uniforms.uInk.value.set(dark ? 0x000000 : 0x0b1a24);
      c.shadowMat.uniforms.uStrength.value = dark ? 1.3 : 1.25;
      c.plateMat.uniforms.uBase.value.copy(base);
      // The sheen is light on both modes: the content colour in dark mode, white in light mode.
      c.plateMat.uniforms.uGlareColor.value.copy(dark ? content : new Color(1, 1, 1));
      c.edgeMat.color.copy(frame);
      // The near marks of the world: the card colors (cardcolors.js), 3:1 or more on the face.
      c.plateMat.uniforms.uSub.value.copy(subject);
      c.plateMat.uniforms.uSec.value.copy(second);
      // The foil colours: the season's accent, signal and content.
      const pu = c.plateMat.uniforms;
      pu.uC0.value.copy(accent);
      pu.uC1.value.copy(signal);
      pu.uC2.value.copy(content);
      // The face, the bands, the frame and the text: measured card colors (cardcolors.js),
      // with gates for the contrast against the page and against the face.
      pu.uWin.value.copy(new Color(css("--card-face")));
      pu.uBand.value.copy(new Color(css("--card-band")));
      pu.uFrame.value.copy(frame);
      pu.uText.value.copy(new Color(css("--card-text")));
      pu.uMuted.value.copy(new Color(css("--card-text-muted")));
    }
  };

  // The bands, the art window and the text of a plate (card-glsl.js).
  const labels = (c) => {
    const L = cardLayout(c.plateMat.uniforms.uUnit.value);
    c.plateMat.uniforms.uBands.value = L.bands;
    c.plateMat.uniforms.uWorld.value = L.world;
    c.plateMat.uniforms.uSize.value = L.size;
    c.rt.setSize(L.size[0], L.size[1]);
    drawLabels(c.labelCanvas, c.el.dataset, L);
    c.label.needsUpdate = true;
  };
  paint();

  const size = () => {
    let w = 0;
    let h = 0;
    for (const c of cards) {
      const r = c.out.getBoundingClientRect();
      c.w = Math.max(1, Math.round(r.width));
      c.h = Math.max(1, Math.round(r.height));
      c.out.width = Math.round(c.w * dpr);
      c.out.height = Math.round(c.h * dpr);
      // Plate units per CSS px: the canvas shows 2 * EXTRA_W plate units across.
      c.plateMat.uniforms.uUnit.value = (2 * EXTRA_W) / c.w;
      labels(c);
      w = Math.max(w, c.w);
      h = Math.max(h, c.h);
    }
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  size();
  document.fonts?.ready.then(() => {
    cards.forEach(labels);
    cards.forEach((c) => c.visible && render(c));
  });

  // The world uniforms of a card: its travel, steered by the tilt and the scroll.
  const camera_ = (c) => {
    const pu = c.plateMat.uniforms;
    layerOffsets(c.travel, c.x, c.y + c.sy, c.lay);
    pu.uLay.value.set(c.lay);
    pu.uSteer.value[0] = c.x * 2;
    pu.uSteer.value[1] = c.y + c.sy;
    pu.uTime.value = c.travel;
    pu.uFwd.value = forward(c.travel);
  };

  // Pass 9: the dive (dive.js). The same world, with the same uniforms and travel, drawn
  // into a full-view canvas at 2 CSS px per art pixel. During the dive the renderer is the
  // size of the view in art px (pixel ratio 1); the window grows inside it.
  // The dive has its own back-off (a full view costs more than a card): it starts at the
  // level of the cards, and the cards keep their own level when the dive ends.
  const dive = { c: null, ctx: null, cols: 1, rows: 1, rect: null, log: [], trace: [], move: null, pace: null, at: 0, still: null };
  // Draw the world of the dived card into the bottom left aw x ah px of the renderer.
  const diveWorld = (c, aw, ah) => {
    const pu = c.plateMat.uniforms;
    camera_(c);
    const keep = pu.uSize.value;
    pu.uSize.value = [aw, ah];
    renderer.setRenderTarget(null);
    renderer.setViewport(0, 0, aw, ah);
    renderer.render(c.worldScene, flat);
    pu.uSize.value = keep;
  };
  const diveDraw = () => {
    const c = dive.c;
    if (!c || !dive.rect) return;
    const a = artRect(dive.rect, dive.cols, dive.rows);
    const x = dive.ctx;
    x.imageSmoothingEnabled = false;
    if (dive.move && dive.pace.level >= 1) {
      // A slow page (the dive back-off): the move scales one still copy of the full view
      // (a 2D copy per frame, no world shader), so the move stays smooth on a software GPU.
      if (!dive.still) {
        diveWorld(c, dive.cols, dive.rows);
        const s = (dive.still = document.createElement("canvas"));
        s.width = dive.cols;
        s.height = dive.rows;
        s.getContext("2d").drawImage(renderer.domElement, 0, 0);
      }
      const s = dive.still;
      // The middle of the copy, cut to the shape of the window (no stretch).
      const k = Math.min(s.width / a.aw, s.height / a.ah);
      x.clearRect(0, 0, x.canvas.width, x.canvas.height);
      x.drawImage(s, (s.width - a.aw * k) / 2, (s.height - a.ah * k) / 2, a.aw * k, a.ah * k, a.ax, a.ay, a.aw, a.ah);
    } else {
      diveWorld(c, a.aw, a.ah);
      x.clearRect(0, 0, x.canvas.width, x.canvas.height);
      // WebGL rows start at the bottom: the window is the bottom left corner of the buffer.
      x.drawImage(renderer.domElement, 0, dive.rows - a.ah, a.aw, a.ah, a.ax, a.ay, a.aw, a.ah);
      dive.still = null; // the world moved on: a slow move takes a new copy
    }
    dive.log.push(a);
    // The exact window (CSS px), the time of each frame and the still copy, for the tests.
    dive.trace.push({ x: dive.rect.x, y: dive.rect.y, w: dive.rect.w, h: dive.rect.h, t: dive.at, s: !!dive.still });
    if (dive.log.length > 400) dive.log.splice(0, 200);
    if (dive.trace.length > 400) dive.trace.splice(0, 200);
  };
  const diveApi = {
    state: dive,
    // The art window of card c on the screen (CSS px), from the card's size now (the layout
    // of a card follows its width, also after a resize during the dive).
    from(c) {
      const r = c.out.getBoundingClientRect();
      return windowRect(r, cardLayout((2 * EXTRA_W) / Math.max(1, Math.round(r.width))).world, EXTRA_W);
    },
    // Start the dive of card c into canvas cv (it covers the view).
    begin(c, cv) {
      dive.c = c;
      dive.pace = { level: pace.level, ema: 0, n: 0, w: 0 };
      lastRaf = 0;
      dive.ctx = cv.getContext("2d");
      diveApi.resize();
      c.tx = c.ty = c.th = 0;
      wake();
    },
    resize() {
      if (!dive.c) return;
      [dive.cols, dive.rows] = viewArt(innerWidth, innerHeight);
      const cv = dive.ctx.canvas;
      cv.width = dive.cols;
      cv.height = dive.rows;
      renderer.setPixelRatio(1);
      renderer.setSize(dive.cols, dive.rows, false);
      dive.still = null;
      if (dive.rect) diveDraw();
    },
    // The window rect now (CSS px), or a move { at(now) } that the loop follows.
    set(rect, move = null) {
      dive.rect = rect;
      dive.at = performance.now(); // the time of this rect
      dive.move = move;
      diveDraw();
      wake();
    },
    draw: diveDraw,
    end() {
      if (!dive.c) return;
      dive.c = null;
      dive.move = null;
      dive.rect = null;
      dive.still = null;
      renderer.setPixelRatio(dpr);
      size();
      lastDraw = performance.now();
      lastRaf = 0;
      // The resize back is one slow frame, not a frame time: the measure warms up again.
      pace.ema = pace.n = pace.w = 0;
      cards.forEach((c) => c.visible && render(c));
      wake();
    },
  };

  // raw: draw with the world uniforms as they are (tests set them by hand).
  const render = (c, raw = false) => {
    const k = c.group;
    k.rotation.x = -c.y * 0.17;
    k.rotation.y = c.x * 0.22;
    // Lift: toward the viewer and a little up; the shadow stays on the page.
    k.position.z = c.hover * 0.09;
    k.position.y = c.hover * 0.015;
    // Uniform arrays change in place: no new arrays per frame.
    const pu = c.plateMat.uniforms;
    pu.uGlare.value[0] = c.x * 0.9;
    pu.uGlare.value[1] = c.y * PLATE_H * 0.9;
    pu.uTilt.value[0] = c.x;
    pu.uTilt.value[1] = c.y;
    c.plateMat.uniforms.uHover.value = c.hover;
    c.shadowMat.uniforms.uTilt.value[0] = c.x;
    c.shadowMat.uniforms.uTilt.value[1] = c.y;
    c.shadowMat.uniforms.uHover.value = c.hover;
    // The world camera: the travel of this card, steered by the tilt and the scroll.
    if (!raw) camera_(c);
    renderer.setRenderTarget(c.rt);
    renderer.render(c.worldScene, flat);
    renderer.setRenderTarget(null);
    renderer.render(c.scene, camera);
    c.ctx.clearRect(0, 0, c.out.width, c.out.height);
    c.ctx.drawImage(renderer.domElement, 0, 0, c.out.width, c.out.height);
    if (!c.started) {
      c.started = true;
      c.el.classList.add("gl");
    }
  };

  // Pointer: tilt toward the pointer (desktop), small lift on touch (phones).
  for (const c of cards) {
    const plate = c.el.querySelector(".plate");
    c.el.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse" || coarse) return;
      const r = plate.getBoundingClientRect();
      c.tx = Math.max(
        -1,
        Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1),
      );
      c.ty = Math.max(
        -1,
        Math.min(1, -(((e.clientY - r.top) / r.height) * 2 - 1)),
      );
      c.th = 1;
      wake();
    });
    c.el.addEventListener("pointerenter", () => {
      c.th = coarse ? 0.6 : 1;
      wake();
    });
    c.el.addEventListener("pointerleave", () => {
      c.tx = c.ty = 0;
      c.th = 0;
      wake();
    });
    c.el.addEventListener("focusin", () => {
      c.th = 0.8;
      wake();
    });
    c.el.addEventListener("focusout", () => {
      c.th = 0;
      wake();
    });
  }

  // Touch screens have no hover: the scroll position tilts the cards a little, so the
  // sheen still moves. Off with reduced motion.
  // Pass 8: on every device the scroll steers the world camera a little (up and down).
  if (!reduced) {
    addEventListener(
      "scroll",
      () => {
        for (const c of cards) {
          if (!c.visible) continue;
          const r = c.el.getBoundingClientRect();
          c.sy = Math.max(-1, Math.min(1, (0.5 - (r.top + r.height / 2) / innerHeight) * 1.6));
        }
      },
      { passive: true },
    );
  }
  if (coarse && !reduced) {
    addEventListener(
      "scroll",
      () => {
        for (const c of cards) {
          if (!c.visible) continue;
          const r = c.el.getBoundingClientRect();
          const mid = (r.top + r.height * 0.3) / innerHeight;
          c.ty = Math.max(-1, Math.min(1, (0.5 - mid) * 1.4)) * 0.45;
        }
        wake();
      },
      { passive: true },
    );
  }

  const io = new IntersectionObserver(
    (es) => {
      for (const e of es) {
        const c = cards.find((x) => x.el === e.target);
        if (c) c.visible = e.isIntersecting;
      }
      wake();
    },
    { rootMargin: "100px" },
  );
  cards.forEach((c) => io.observe(c.el));

  let raf = 0;
  let lastDraw = performance.now();
  let moving = true;
  // The back-off (worlds.js): the time between browser frames while the worlds run. When the
  // page is slow, the travel goes to half rate, then to a still frame.
  const pace = { level: 0, ema: 0, n: 0, w: 0 };
  let lastRaf = 0;
  function frame(now) {
    raf = 0;
    const pc = dive.c ? dive.pace : pace;
    if (lastRaf) backoff(pc, now - lastRaf);
    lastRaf = now;
    // Each browser frame; on a slow page fewer (the back-off, worlds.js).
    if (!frameDue(now - lastDraw, moving, coarse, pc.level)) {
      if (pc.level >= 2 && !moving) return (lastRaf = 0); // still: the loop sleeps
      return kick();
    }
    // The time since the last drawn frame, not the last browser frame (no cap: advance()
    // skips only a pause of more than 1 s).
    const dt = Math.max(0, now - lastDraw);
    lastDraw = now;
    const k = reduced ? 1 : 1 - Math.exp(-dt / 90);
    // The dive: only the dived world draws (it covers the cards), at the display rate.
    if (dive.c) {
      const c = dive.c;
      c.x += (c.tx - c.x) * k;
      c.y += (c.ty - c.y) * k;
      if (pc.level < 2) c.travel = advance(c.travel, dt / 1000, { visible: true, reduced });
      dive.at = now; // the time of this rect (the frame time)
      let done = null;
      if (dive.move) {
        const m = dive.move.at(now);
        dive.rect = m.rect;
        if (m.done) {
          done = dive.move.done;
          dive.move = null;
        }
      }
      diveDraw();
      // The end of a move runs after its last frame is on the screen (it can end the dive).
      done?.();
      // The grow and the return draw each frame; then the world travels (not with reduced
      // motion, and not at the still level of the back-off).
      moving = !!dive.move;
      if (dive.c && (dive.move || (!reduced && pc.level < 2)) && !document.hidden) kick();
      else lastRaf = 0;
      return;
    }
    let busy = false;
    moving = false;
    for (const c of cards) {
      if (!c.visible) continue;
      c.x += (c.tx - c.x) * k;
      c.y += (c.ty - c.y) * k;
      c.hover += (c.th - c.hover) * k;
      // The world travels only while the card is on screen (the loop skips the others).
      if (pace.level < 2) c.travel = advance(c.travel, dt / 1000, { visible: true, reduced });
      render(c);
      if (
        Math.abs(c.tx - c.x) + Math.abs(c.ty - c.y) + Math.abs(c.th - c.hover) >
        0.002
      )
        busy = moving = true;
    }
    // The worlds travel while a card is on screen; the loop stops when nothing is visible.
    if (!reduced && pace.level < 2 && cards.some((c) => c.visible)) busy = true;
    if (busy && !document.hidden) kick();
    else lastRaf = 0; // the loop sleeps: the next gap is not a frame time
  }
  // An input moves a card: draw at the full rate at once.
  function wake() {
    moving = true;
    kick();
  }
  function kick() {
    if (!raf) raf = requestAnimationFrame(frame);
  }

  addEventListener("palette", () => {
    paint();
    kick();
    dive.still = null;
    if (dive.c) diveDraw();
    // No loop draws a new frame here (reduced motion, a hidden tab, or the still frame of the
    // back-off): draw the new colors now.
    if (reduced || document.hidden || pace.level >= 2)
      cards.forEach((c) => c.visible && render(c));
  });
  let rt = 0;
  addEventListener("resize", () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      if (dive.c) return diveApi.resize();
      size();
      cards.forEach((c) => c.visible && render(c));
    }, 150);
  });
  document.addEventListener("visibilitychange", () => {
    lastDraw = performance.now();
    lastRaf = 0;
    kick();
  });
  kick();
  const api = { cards, render, pace, dive: diveApi };
  wireDive(api, { reduced });
  // For tests: the cards element holds the API (set the travel, draw one card).
  document.querySelector(".cards")?.setAttribute("data-worlds", String(cards.length));
  const host = document.querySelector(".cards");
  if (host) host.worlds = api;
  return api;
}
