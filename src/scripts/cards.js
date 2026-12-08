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
  Points,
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
} from "three";
import { visualPoints, PLATE_H, TONE_LO, TONE_HI, CARD_POINTS, POINT_SIZE } from "../lib/visuals.js";

const N_POINTS = CARD_POINTS;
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
// 3. Art window: the card face with a faint dithered moon (deepest parallax) and two quiet
//    foil sheets of small pixel shapes that move 0 and 2.5 CSS px with the tilt. The tilt
//    angle picks one palette colour per shape.
// 4. Holo sheen: a soft band across the card that moves with the tilt.
// All card colors come from cardcolors.js (pass 6 contrast gates).
// 5. Sparkles: 4-point stars that light up at their own tilt angle.
// The particles (Points) float above the window.
const plateFS = `uniform vec3 uBase; uniform vec3 uGlareColor; uniform vec2 uGlare; uniform vec2 uTilt; uniform float uHover;
uniform vec2 uHalf; uniform float uR; uniform float uUnit; uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2;
uniform vec3 uWin; uniform vec3 uBand; uniform vec3 uFrame; uniform vec3 uText; uniform vec3 uMuted; uniform sampler2D uLabel; uniform vec4 uBands; varying vec2 vP;
float h21(vec2 p, float s){ p = fract(p * vec2(0.1031, 0.1030) + s); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float b2(vec2 a){ a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
// 4 x 4 ordered dither, (k + 0.5) / 16: a level of 0 lights no pixel.
float bayer4(vec2 a){ return b2(0.5 * a) * 0.25 + b2(a) + 0.03125; }
vec3 holo(float x){ x = fract(x) * 3.0; return x < 1.0 ? mix(uC0, uC1, x) : x < 2.0 ? mix(uC1, uC2, x - 1.0) : mix(uC2, uC0, x - 2.0); }
// One sheet: cells of 5 x 5 art pixels; about one cell in thirty has a shape (pass 6: quieter).
// Returns (lit, shape hash, sparkle).
vec3 sheet(vec2 px, float k){
  vec2 cell = floor(px / 10.0);
  float h = h21(cell, k * 0.37 + 0.11);
  if (h > 0.034) return vec3(0.0);
  vec2 q = abs(floor(mod(px, 10.0) / 2.0) - 2.0);
  float g = fract(h * 71.3);
  float lit = g < 0.45 ? float(q.x + q.y < 0.5)
    : g < 0.8 ? float(q.x + q.y < 1.5 && min(q.x, q.y) < 0.5)
    : float(q.x == q.y && q.x < 1.5);
  float sp = h < 0.008 && k > 0.5 ? smoothstep(0.8, 1.0, 0.5 + 0.5 * sin(h * 900.0 + uTilt.x * 7.0 + uTilt.y * 5.0)) : 0.0;
  return vec3(lit, h, sp);
}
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
    c = uWin;
    // The moon: a dithered disc behind the picture, with the deepest parallax.
    vec2 mc = vec2(0.46, 0.04) - uTilt * vec2(1.0, -1.0) * 8.0 * uUnit;
    float ml = (1.0 - smoothstep(0.15, 1.0, length(vP - mc) / 0.32)) * (0.1 + 0.08 * uHover);
    if (t < ml) c = mix(c, uC0, 0.12);
    vec2 px = vP / uUnit;
    for (int i = 0; i < 2; i++) {
      float k = float(i);
      vec3 f = sheet(px + uTilt * vec2(-1.0, 1.0) * 2.5 * k, k);
      if (f.x < 0.5) continue;
      float a = fract(f.y * 13.7 + 0.6 * (uTilt.x * cos(f.y * 40.0) + uTilt.y * sin(f.y * 40.0)));
      vec3 col = a < 0.34 ? uC0 : a < 0.67 ? uC1 : uC2;
      float w = (0.12 + 0.05 * k) * (1.0 + 1.2 * uHover) + band * 0.12;
      c = mix(c, col, min(0.4, w));
      c = mix(c, uGlareColor, f.z * 0.6);
    }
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
const pointVS = `attribute vec3 aFrom; attribute float aSeed; attribute float aW; varying float vW; uniform float uTime; uniform float uReveal; uniform float uSize; uniform float uHover;
void main(){
  float t = clamp(uReveal * 1.6 - aSeed * 0.6, 0.0, 1.0); t = 1.0 - pow(1.0 - t, 3.0);
  vec3 p = mix(aFrom, position, t);
  p.xy += vec2(sin(uTime * 0.7 + aSeed * 31.0), cos(uTime * 0.6 + aSeed * 17.0)) * 0.006 * (1.0 - uHover * 0.6);
  p.z += uHover * position.z * 0.45;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uSize * (0.7 + 0.5 * aW) * (0.9 + 0.2 * fract(aSeed * 7.0));
  vW = aW;
}`;
// Lit points (w = 1) are full subject colour; quiet points are a little smaller and fainter. A weight in
// [TONE_LO, TONE_HI] (visuals.js) is the second colour, at full strength. Square points:
// pixel art.
const pointFS = `uniform vec3 uColor; uniform vec3 uColor2; varying float vW; void main(){
  bool tone = vW >= ${TONE_LO.toFixed(2)} && vW <= ${TONE_HI.toFixed(2)};
  float a = tone ? 1.0 : 0.55 + 0.45 * vW; gl_FragColor = vec4((tone ? uColor2 : uColor) * a, a); }`;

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
  const dpr = Math.min(2, devicePixelRatio || 1);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = LinearSRGBColorSpace;
  const coarse = matchMedia("(pointer: coarse)").matches || innerWidth < 832;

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

  const cards = [...cardEls].map((el, i) => {
    const kind = el.dataset.kind;
    const seed = Number(el.dataset.seed) || i + 1;
    const out = el.querySelector(".plate-gl");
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
      },
      vertexShader: plateVS,
      fragmentShader: plateFS,
    });
    const labelCanvas = document.createElement("canvas");
    const label = new CanvasTexture(labelCanvas);
    label.magFilter = NearestFilter;
    label.minFilter = NearestFilter;
    label.generateMipmaps = false;
    plateMat.uniforms.uLabel.value = label;
    group.add(new Mesh(plateGeo, plateMat));
    const edgeMat = new LineBasicMaterial({ color: new Color() });
    group.add(new LineLoop(edgeGeo, edgeMat));

    const pts = visualPoints(kind, N_POINTS, seed);
    const pos = new Float32Array(N_POINTS * 3);
    const from = new Float32Array(N_POINTS * 3);
    const seeds = new Float32Array(N_POINTS);
    const weights = new Float32Array(N_POINTS);
    pts.forEach(([x, y, z, w], j) => {
      pos.set([x, y, z], j * 3);
      weights[j] = w;
      const a = (j * 2.399963) % (Math.PI * 2);
      const r = 0.9 + ((j * 0.618034) % 1) * 0.5;
      from.set(
        [Math.cos(a) * r * 0.6, Math.sin(a) * r * PLATE_H * 0.6, 0.3],
        j * 3,
      );
      seeds[j] = (j * 0.754877) % 1;
    });
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3));
    g.setAttribute("aFrom", new Float32BufferAttribute(from, 3));
    g.setAttribute("aSeed", new Float32BufferAttribute(seeds, 1));
    g.setAttribute("aW", new Float32BufferAttribute(weights, 1));
    const pointMat = new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uReveal: { value: reduced ? 1 : 0 },
        uSize: { value: POINT_SIZE * dpr },
        uHover: { value: 0 },
        uColor: { value: new Color() },
        uColor2: { value: new Color() },
      },
      vertexShader: pointVS,
      fragmentShader: pointFS,
      ...premul,
    });
    group.add(new Points(g, pointMat));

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
      pointMat,
      tx: 0,
      ty: 0,
      x: 0,
      y: 0,
      hover: 0,
      th: 0,
      reveal: reduced ? 1 : 0,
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
      // The picture marks: the card colors (cardcolors.js), 3:1 or more on the face.
      c.pointMat.uniforms.uColor.value.copy(subject);
      c.pointMat.uniforms.uColor2.value.copy(second);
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

  const render = (c) => {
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
    c.pointMat.uniforms.uHover.value = c.hover;
    c.pointMat.uniforms.uReveal.value = c.reveal;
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
  const t0 = lastDraw;
  let moving = true;
  function frame(now) {
    raf = 0;
    // 40 fps while something moves (tilt, lift, reveal); 20 fps for the idle drift.
    if (now - lastDraw < 1000 / (moving ? 40 : 20) - 2) return kick();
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
      if (!reduced && c.reveal < 1) {
        c.reveal = Math.min(1, c.reveal + dt / 1400);
        busy = moving = true;
      }
      c.pointMat.uniforms.uTime.value = reduced ? 0 : (now - t0) / 1000;
      render(c);
      if (
        Math.abs(c.tx - c.x) + Math.abs(c.ty - c.y) + Math.abs(c.th - c.hover) >
        0.002
      )
        busy = moving = true;
    }
    // Particles drift slowly while a card is on screen; stop when nothing is visible.
    if (!reduced && cards.some((c) => c.visible)) busy = true;
    if (busy && !document.hidden) kick();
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
    if (reduced || document.hidden)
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
    kick();
  });
  kick();
  return { cards, render };
}
