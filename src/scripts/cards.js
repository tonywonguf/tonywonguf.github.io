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
import { sceneOf, layerOffsets, advance, frameDue, backoff, worldBox, worldSize, forward, STILL_TIME, LAYERS } from "../lib/worlds.js";
import { WORLD_UNIFORMS, WORLD_GLSL } from "./world-glsl.js";
const FOV = 28;
const EXTRA_W = 1.16; // canvas size relative to the plate (see .plate-gl in CSS)
const EXTRA_H = 1.2;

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
const HELPERS = `float h21(vec2 p, float s){ p = fract(p * vec2(0.1031, 0.1030) + s); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float b2(vec2 a){ a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
// 4 x 4 ordered dither, (k + 0.5) / 16: a level of 0 lights no pixel.
float bayer4(vec2 a){ return b2(0.5 * a) * 0.25 + b2(a) + 0.03125; }
`;
// The world pass: one fragment per art pixel into a small target (W x H art px). The plate
// then reads one texel per art pixel, so the world costs 1/16 of a per-screen-pixel shader
// at DPR 2 (the 60 fps gate on a slow phone).
const worldVS = `void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const worldFS = `${WORLD_UNIFORMS}
uniform vec3 uGlareColor; uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uWin; uniform vec2 uSize;
${HELPERS}${WORLD_GLSL}
void main(){ gl_FragColor = vec4(world(floor(gl_FragCoord.xy), uSize.x, uSize.y), 1.0); }`;
const plateFS = `uniform vec3 uBase; uniform vec3 uGlareColor; uniform vec2 uGlare; uniform vec2 uTilt; uniform float uHover;
uniform vec2 uHalf; uniform float uR; uniform float uUnit; uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2;
uniform vec3 uWin; uniform vec3 uBand; uniform vec3 uFrame; uniform vec3 uText; uniform vec3 uMuted; uniform sampler2D uLabel; uniform vec4 uBands; varying vec2 vP;
uniform vec4 uWorld; uniform sampler2D uWorldTex; uniform vec2 uSize;
${HELPERS}vec3 holo(float x){ x = fract(x) * 3.0; return x < 1.0 ? mix(uC0, uC1, x) : x < 2.0 ? mix(uC1, uC2, x - 1.0) : mix(uC2, uC0, x - 2.0); }
// A 4-point star with arms of a art px at art pixel c.
float star(vec2 p, vec2 c, float a){ vec2 d = abs(p - c); return float((d.x < 0.5 && d.y <= a) || (d.y < 0.5 && d.x <= a)); }
void main(){
  vec2 q = abs(vP) - (uHalf - uR);
  float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uR;
  float inside = -sd;
  vec2 n = (q.x > 0.0 && q.y > 0.0) ? normalize(sign(vP) * q) : (q.x > q.y ? vec2(sign(vP.x), 0.0) : vec2(0.0, sign(vP.y)));
  vec2 L = normalize(vec2(-0.55, 0.85) + uTilt * vec2(1.4, 1.1));
  float rim = (1.0 - smoothstep(0.0, 0.03, inside)) * pow(max(dot(n, L), 0.0), 2.0) * (0.35 + 0.45 * uHover);
  float P = 2.0 * uUnit; // one art pixel in plate units
  vec2 ap = floor(vP / P); // art pixel
  float t = bayer4(ap);
  float F = uBands.x; // frame width
  float s = dot(vP, normalize(vec2(1.0, 0.55))) - (uTilt.x * 0.9 - uTilt.y * 0.5);
  float band = exp(-s * s * 16.0);
  float shift = uTilt.x * 0.8 + uTilt.y * 0.5;
  vec3 c;
  if (inside < F) {
    vec3 hc = holo(dot(vP, vec2(0.9, 0.6)) * 0.8 + shift);
    float lvl = 0.22 + 0.2 * uHover + 0.18 * band;
    c = mix(uBand, hc, t < lvl ? 0.6 : 0.12);
    // A solid frame line on the outer and the inner edge: 3:1 or more against the page.
    if (inside < P || (inside > F - P && inside < F)) c = mix(uFrame, uGlareColor, 0.25 * band);
  } else if (vP.y > uBands.y || vP.y < uBands.z) {
    c = uBand;
    // A dotted line on the edge toward the window.
    float e = vP.y > uBands.y ? vP.y - uBands.y : uBands.z - vP.y;
    if (e < P && mod(ap.x, 2.0) < 1.0) c = mix(uBand, uC2, 0.55);
  } else {
    // The art window: the world of the card, in art pixels from the left bottom corner.
    vec2 wp = floor((vP - uWorld.xy) / P);
    c = texture2D(uWorldTex, (wp + 0.5) / uSize).rgb;
  }
  // The holo sheen: a soft band of palette colours across the card (no dither pixels).
  // Not on the title and footer bands, so their text stays clean.
  bool bands = inside > F && (vP.y > uBands.y || vP.y < uBands.z);
  float sl = bands ? 0.0 : band * (0.05 + 0.15 * uHover);
  c = mix(c, mix(holo(s * 2.0 + shift), uGlareColor, 0.6), sl);
  // Corner gems: a diamond of 2 art px on each inner corner of the frame.
  vec2 g = abs(ap + 0.5) - floor((uHalf - F) / P);
  if (abs(g.x) + abs(g.y) < 2.0) c = (abs(g.x) + abs(g.y) < 1.0) ? uGlareColor : uC1;
  // The title plate: text from the canvas texture, cut at half alpha (crisp pixels).
  vec4 lb = texture2D(uLabel, vP / (2.0 * uHalf) + 0.5);
  if (lb.a > 0.5 && inside > F) c = lb.r > 0.6 ? uText : uMuted;
  // Sparkles: four stars that light up at their own tilt angle.
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    vec2 sp = vec2(fract(fi * 0.618 + 0.13) * 1.7 - 0.85, fract(fi * 0.382 + 0.71) * 1.0 - 0.5) * uHalf * vec2(1.0, 1.6);
    float b = smoothstep(0.55, 1.0, 0.5 + 0.5 * sin(fi * 2.4 + uTilt.x * 5.0 - uTilt.y * 4.0 + uHover));
    if (b > 0.01 && star(ap, floor(sp / P), 1.0 + floor(2.0 * b)) > 0.5) c = mix(c, uGlareColor, b * 0.5);
  }
  gl_FragColor = vec4(mix(c, uGlareColor, rim), 1.0);
}`;
// A soft shadow under the plate. It grows and moves away when the card lifts.
const shadowFS = `uniform vec2 uHalf; uniform float uR; uniform float uHover; uniform vec2 uTilt; uniform vec3 uInk; uniform float uStrength; varying vec2 vP;
void main(){
  vec2 p = vP - vec2(-uTilt.x * 0.03, -0.035 - 0.04 * uHover);
  vec2 q = abs(p) - (uHalf - uR - 0.02);
  float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uR;
  float a = (1.0 - smoothstep(-0.02, 0.06 + 0.08 * uHover, sd)) * (0.18 + 0.3 * uHover) * uStrength;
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

  const R = 0.075;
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

  // The text of the title plate and the footer, drawn at 1 texel per CSS px and cut at half
  // alpha in the shader, so it reads as pixel text. White is the text colour, gray is muted.
  const labels = (c) => {
    const unit = c.plateMat.uniforms.uUnit.value; // plate units per CSS px
    const W = Math.max(1, Math.round(2 / unit));
    const H = Math.max(1, Math.round((2 * PLATE_H) / unit));
    const F = 10; // the frame: 5 art px
    const title = 0.17 / unit; // band heights in CSS px
    const foot = 0.13 / unit;
    c.plateMat.uniforms.uBands.value = [F * unit, PLATE_H - (F + title) * unit, -PLATE_H + (F + foot) * unit, 0];
    c.plateMat.uniforms.uWorld.value = worldBox(F * unit, PLATE_H - (F + title) * unit, -PLATE_H + (F + foot) * unit);
    // The world target: one texel per art pixel of the window.
    const [ww, wh] = worldSize(c.plateMat.uniforms.uWorld.value, unit);
    c.plateMat.uniforms.uSize.value = [Math.max(1, ww), Math.max(1, wh)];
    c.rt.setSize(Math.max(1, ww), Math.max(1, wh));
    const cv = c.labelCanvas;
    // A new size reallocates the canvas and the texture: only when the size changes.
    if (cv.width !== W || cv.height !== H) {
      cv.width = W;
      cv.height = H;
    }
    const x = cv.getContext("2d");
    x.clearRect(0, 0, W, H);
    x.textBaseline = "middle";
    const d = c.el.dataset;
    const small = `600 ${Math.round(Math.min(11, foot * 0.55))}px "Schibsted Grotesk", sans-serif`;
    x.font = small;
    x.letterSpacing = "0px";
    const tagW = d.tag ? x.measureText(d.tag).width + 12 : 0;
    x.font = `700 ${Math.round(Math.min(13, title * 0.55))}px "Schibsted Grotesk", sans-serif`;
    x.letterSpacing = "1px";
    x.fillStyle = "#fff";
    x.textAlign = "left";
    // The title never runs into the tag on the right.
    x.fillText(d.title || "", F + 8, F + title / 2 + 1, Math.max(1, W - 2 * F - 16 - tagW));
    x.font = small;
    x.letterSpacing = "0px";
    x.fillStyle = "#808080";
    x.textAlign = "right";
    if (d.tag) x.fillText(d.tag, W - F - 8, F + title / 2 + 1);
    x.textAlign = "left";
    if (d.commit) x.fillText(`#${d.commit}`, F + 8, H - F - foot / 2);
    x.textAlign = "right";
    x.fillStyle = "#fff";
    if (d.no) x.fillText(d.no, W - F - 8, H - F - foot / 2);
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
    if (!raw) {
      layerOffsets(c.travel, c.x, c.y + c.sy, c.lay);
      pu.uLay.value.set(c.lay);
      pu.uSteer.value[0] = c.x * 2;
      pu.uSteer.value[1] = c.y + c.sy;
      pu.uTime.value = c.travel;
      pu.uFwd.value = forward(c.travel);
    }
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
    if (lastRaf) backoff(pace, now - lastRaf);
    lastRaf = now;
    // 40 fps while a card tilts or lifts; 30 fps for the world travel, 20 on a phone (worlds.js).
    if (!frameDue(now - lastDraw, moving, coarse, pace.level)) {
      if (pace.level >= 2 && !moving) return (lastRaf = 0); // still: the loop sleeps
      return kick();
    }
    // The time since the last drawn frame, not the last browser frame.
    const dt = Math.min(64, now - lastDraw);
    lastDraw = now;
    const k = reduced ? 1 : 1 - Math.exp(-dt / 90);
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
    // No loop draws a new frame here (reduced motion, a hidden tab, or the still frame of the
    // back-off): draw the new colors now.
    if (reduced || document.hidden || pace.level >= 2)
      cards.forEach((c) => c.visible && render(c));
  });
  let rt = 0;
  addEventListener("resize", () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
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
  const api = { cards, render, pace };
  // For tests: the cards element holds the API (set the travel, draw one card).
  document.querySelector(".cards")?.setAttribute("data-worlds", String(cards.length));
  const host = document.querySelector(".cards");
  if (host) host.worlds = api;
  return api;
}
