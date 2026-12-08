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
  LineBasicMaterial,
  Color,
  ColorManagement,
  LinearSRGBColorSpace,
} from "three";
import { visualPoints, PLATE_H } from "../lib/visuals.js";

const N_POINTS = 900;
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
const plateFS = `uniform vec3 uBase; uniform vec3 uGlareColor; uniform vec2 uGlare; uniform float uHover; varying vec2 vP;
void main(){ float d = distance(vP, uGlare); float g = exp(-d * d / 0.5) * (0.03 + 0.06 * uHover);
  gl_FragColor = vec4(mix(uBase, uGlareColor, g), 1.0); }`;
const pointVS = `attribute vec3 aFrom; attribute float aSeed; uniform float uTime; uniform float uReveal; uniform float uSize; uniform float uHover;
void main(){
  float t = clamp(uReveal * 1.6 - aSeed * 0.6, 0.0, 1.0); t = 1.0 - pow(1.0 - t, 3.0);
  vec3 p = mix(aFrom, position, t);
  p.xy += vec2(sin(uTime * 0.7 + aSeed * 31.0), cos(uTime * 0.6 + aSeed * 17.0)) * 0.006 * (1.0 - uHover * 0.6);
  p.z += uHover * position.z * 0.8;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uSize * (0.85 + 0.3 * fract(aSeed * 7.0));
}`;
const pointFS = `uniform vec3 uColor; void main(){ vec2 c = gl_PointCoord - 0.5; if (dot(c, c) > 0.25) discard; gl_FragColor = vec4(uColor, 1.0); }`;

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

  const plateGeo = new ShapeGeometry(roundedRect(2, 2 * PLATE_H, 0.075), 12);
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
    const values = (el.dataset.values || "")
      .split(",")
      .filter(Boolean)
      .map(Number);
    const out = el.querySelector(".plate-gl");
    const ctx = out.getContext("2d");
    const scene = new Scene();
    const group = new Group();
    scene.add(group);
    const plateMat = new ShaderMaterial({
      uniforms: {
        uBase: { value: new Color() },
        uGlareColor: { value: new Color() },
        uGlare: { value: [0.4, 0.3] },
        uHover: { value: 0 },
      },
      vertexShader: plateVS,
      fragmentShader: plateFS,
    });
    group.add(new Mesh(plateGeo, plateMat));
    const edgeMat = new LineBasicMaterial({ color: new Color() });
    group.add(new LineLoop(edgeGeo, edgeMat));

    const pts = visualPoints(kind, N_POINTS, seed, values);
    const pos = new Float32Array(N_POINTS * 3);
    const from = new Float32Array(N_POINTS * 3);
    const seeds = new Float32Array(N_POINTS);
    pts.forEach(([x, y, z], j) => {
      pos.set([x, y, z], j * 3);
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
    const pointMat = new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uReveal: { value: reduced ? 1 : 0 },
        uSize: { value: 2.2 * dpr },
        uHover: { value: 0 },
        uColor: { value: new Color() },
      },
      vertexShader: pointVS,
      fragmentShader: pointFS,
      transparent: true,
    });
    group.add(new Points(g, pointMat));

    return {
      el,
      out,
      ctx,
      scene,
      group,
      plateMat,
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
    const line = new Color(css("--line"));
    const content = new Color(css("--content"));
    const accent = new Color(css("--accent"));
    for (const c of cards) {
      c.plateMat.uniforms.uBase.value.copy(base);
      c.plateMat.uniforms.uGlareColor.value.copy(content);
      c.edgeMat.color.copy(line);
      c.pointMat.uniforms.uColor.value.copy(accent);
    }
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
      w = Math.max(w, c.w);
      h = Math.max(h, c.h);
    }
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  size();

  const render = (c) => {
    const k = c.group;
    k.rotation.x = -c.y * 0.17;
    k.rotation.y = c.x * 0.22;
    k.position.z = c.hover * 0.07;
    c.plateMat.uniforms.uGlare.value = [c.x * 0.9, c.y * PLATE_H * 0.9];
    c.plateMat.uniforms.uHover.value = c.hover;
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
      kick();
    });
    c.el.addEventListener("pointerenter", () => {
      c.th = coarse ? 0.6 : 1;
      kick();
    });
    c.el.addEventListener("pointerleave", () => {
      c.tx = c.ty = 0;
      c.th = 0;
      kick();
    });
    c.el.addEventListener("focusin", () => {
      c.th = 0.8;
      kick();
    });
    c.el.addEventListener("focusout", () => {
      c.th = 0;
      kick();
    });
  }

  const io = new IntersectionObserver(
    (es) => {
      for (const e of es) {
        const c = cards.find((x) => x.el === e.target);
        if (c) c.visible = e.isIntersecting;
      }
      kick();
    },
    { rootMargin: "100px" },
  );
  cards.forEach((c) => io.observe(c.el));

  let raf = 0;
  let last = performance.now();
  let lastDraw = 0;
  const t0 = last;
  function frame(now) {
    raf = 0;
    const dt = Math.min(64, now - last);
    last = now;
    if (now - lastDraw < 1000 / 40 - 2) return kick();
    lastDraw = now;
    const k = reduced ? 1 : 1 - Math.exp(-dt / 90);
    let busy = false;
    for (const c of cards) {
      if (!c.visible) continue;
      c.x += (c.tx - c.x) * k;
      c.y += (c.ty - c.y) * k;
      c.hover += (c.th - c.hover) * k;
      if (!reduced && c.reveal < 1) {
        c.reveal = Math.min(1, c.reveal + dt / 1400);
        busy = true;
      }
      c.pointMat.uniforms.uTime.value = reduced ? 0 : (now - t0) / 1000;
      render(c);
      if (
        Math.abs(c.tx - c.x) + Math.abs(c.ty - c.y) + Math.abs(c.th - c.hover) >
        0.002
      )
        busy = true;
    }
    // Particles drift slowly while a card is on screen; stop when nothing is visible.
    if (!reduced && cards.some((c) => c.visible)) busy = true;
    if (busy && !document.hidden) kick();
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
    last = performance.now();
    kick();
  });
  kick();
  return { cards, render };
}
