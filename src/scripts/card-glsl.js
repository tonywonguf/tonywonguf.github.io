// The GLSL and the layout of a card plate, shared by cards.js (three.js, the live worlds)
// and cards-still.js (raw WebGL, one still frame on a software GPU). No three.js here, so
// the still path does not download it.
import { PLATE_H } from "../lib/visuals.js";
import { worldBox, worldSize } from "../lib/worlds.js";
import { WORLD_UNIFORMS, WORLD_GLSL } from "./world-glsl.js";

export const FOV = 28;
export const EXTRA_W = 1.16; // canvas size relative to the plate (see .plate-gl in CSS)
export const EXTRA_H = 1.2;
export const R = 0.075; // the corner radius of the plate (plate units)

export const HELPERS = `float h21(vec2 p, float s){ p = fract(p * vec2(0.1031, 0.1030) + s); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float b2(vec2 a){ a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
// 4 x 4 ordered dither, (k + 0.5) / 16: a level of 0 lights no pixel.
float bayer4(vec2 a){ return b2(0.5 * a) * 0.25 + b2(a) + 0.03125; }
`;
// The world pass: one fragment per art pixel into a small target (W x H art px). The plate
// then reads one texel per art pixel, so the world costs 1/16 of a per-screen-pixel shader
// at DPR 2 (the 60 fps gate on a slow phone).
export const WORLD_FS = `${WORLD_UNIFORMS}
uniform vec3 uGlareColor; uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uWin; uniform vec2 uSize;
${HELPERS}${WORLD_GLSL}
void main(){ gl_FragColor = vec4(world(floor(gl_FragCoord.xy), uSize.x, uSize.y), 1.0); }`;
export const PLATE_FS = `uniform vec3 uBase; uniform vec3 uGlareColor; uniform vec2 uGlare; uniform vec2 uTilt; uniform float uHover;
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

/** The bands and the art window of a plate, for `unit` plate units per CSS px. */
export function cardLayout(unit) {
  const W = Math.max(1, Math.round(2 / unit));
  const H = Math.max(1, Math.round((2 * PLATE_H) / unit));
  const F = 10; // the frame: 5 art px
  const title = 0.17 / unit; // band heights in CSS px
  const foot = 0.13 / unit;
  // Frame width, bottom of the title band, top of the footer band (plate units).
  const bands = [F * unit, PLATE_H - (F + title) * unit, -PLATE_H + (F + foot) * unit, 0];
  const world = worldBox(F * unit, PLATE_H - (F + title) * unit, -PLATE_H + (F + foot) * unit);
  // The world target: one texel per art pixel of the window.
  const [ww, wh] = worldSize(world, unit);
  return { W, H, F, title, foot, bands, world, size: [Math.max(1, ww), Math.max(1, wh)] };
}

// The text of the title plate and the footer, drawn at 1 texel per CSS px and cut at half
// alpha in the shader, so it reads as pixel text. White is the text colour, gray is muted.
export function drawLabels(cv, d, { W, H, F, title, foot }) {
  // A new size reallocates the canvas and the texture: only when the size changes.
  if (cv.width !== W || cv.height !== H) {
    cv.width = W;
    cv.height = H;
  }
  const x = cv.getContext("2d");
  x.clearRect(0, 0, W, H);
  x.textBaseline = "middle";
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
}
