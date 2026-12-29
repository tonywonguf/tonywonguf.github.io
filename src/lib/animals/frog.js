// The big frog on the stones of the koi pond: its picture and its throat. No DOM.
import { T, grid, limb, line, outline, shine, put, rect, stamp } from "./pixel.js";

const { ink, deep, shade, body, light, paper } = T;

// w, h: the surface. foot: rows below the feet. head: rows from the feet to the top of the eyes.
// reach: cells from its middle to the side of the part that a finger can touch.
export const FROG = { w: 58, h: 56, foot: 5, head: 35, reach: 23 };
const SAC = 10, HALF = 15, TALL = 13, WIDE = 17, EYE = 4, GAP = 10, HEAD = WIDE * 0.52;
const SKIN = [shade, body, body];
export const REST = { sac: 0, breath: 0, blink: false };

const FPS = 14;
// How full the throat is after a touch, step by step: three croaks.
const CROAK = [0.4, 0.8, 1, 1, 0.8, 0.5, 0.8, 1, 0.8, 0.5, 0.8, 1, 1, 0.7, 0.4, 0.2];

/** The pose at a time in seconds. touched: the time of the last touch. */
export function frogPose(t, touched) {
  const k = Math.floor((t - touched) * FPS), sac = CROAK[k] ?? 0;
  if (sac) return { sac, breath: 0, blink: false };
  return { sac, breath: t % 1.9 < 0.8 ? 1 : 0, blink: t % 3.1 < 0.13 };
}

function eye(g, x, y, s) {
  limb(g, x, y, EYE + 1.4, x, y, EYE + 1.4, SKIN);
  if (s.blink) return line(g, x - EYE + 1, y + 1, x + EYE - 1, y + 1, ink);
  limb(g, x, y, EYE + 0.3, x, y, EYE + 0.3, [light]);
  const [px, py] = [Math.round(x), Math.round(y)];
  rect(g, px - 2, py - 1, 5, 4, ink);
  put(g, px - 1, py - 1, light);
}

function toes(g, x, y, dir) {
  line(g, x, y, x + 4 * dir, y, body);
  line(g, x, y - 1, x + 3 * dir, y - 1, body);
  put(g, x + 5 * dir, y - 1, body);
  put(g, x + dir, y + 1, body);
  put(g, x + 3 * dir, y + 1, body);
}

function face(g, s, cx, neck) {
  const m = Math.round(WIDE * 0.68), my = Math.round(neck + HEAD * 0.3);
  // The throat: a ball of light skin that pushes the chin up.
  if (s.sac > 0) {
    const r = 2 + (SAC - 2) * s.sac;
    const ball = grid(g.w, g.h);
    limb(ball, cx, my + r * 0.82, r, cx, my + r * 0.82, r, [body, light, light, light], 0.6);
    outline(ball, deep);
    stamp(g, ball, 0, 0);
    if (r > 4) rect(g, cx - r * 0.45, my + r * 0.4, 2, 1, paper);
  }
  line(g, cx - m, my, cx + m, my, ink);
  for (const d of [-1, 1]) {
    put(g, cx + d * (m + 1), my - 1, ink);
    put(g, cx + d, my - 3, ink);
  }
}

export function paintFrog(s = REST, g = grid(FROG.w, FROG.h)) {
  g.a.fill(0);
  const cx = FROG.w >> 1, y = FROG.h - 1 - FROG.foot, k = HALF / 2;
  const neck = y - TALL - WIDE * 0.34 - s.breath;
  // Hind legs, then the body on top of them.
  for (const d of [-1, 1]) {
    limb(g, cx + d * (HALF - 1), y - k, k, cx + d * (HALF + 1), y - k - 1, k * 0.8, SKIN);
    toes(g, cx + d * (HALF + 1), y, d);
  }
  limb(g, cx, y - HALF * 0.62, HALF * 0.86, cx, neck, HALF * 0.8, SKIN);
  limb(g, cx, y - HALF * 0.45, HALF * 0.55, cx, neck + 2, HALF * 0.6, [body, light, light]);
  for (const d of [-1, 1]) {
    const ax = cx + d * HALF * 0.62;
    limb(g, ax + d, neck + HEAD * 0.9, 2.2, ax, y - 1, 1.8, SKIN);
    rect(g, ax - 3, y, 6, 1, body);
  }
  limb(g, cx - WIDE + HEAD, neck, HEAD, cx + WIDE - HEAD, neck, HEAD, SKIN);
  for (const d of [-1, 1]) eye(g, cx + d * GAP, neck - HEAD - EYE * 0.35, s);
  face(g, s, cx, neck);
  return outline(shine(g));
}
