// The small things in the air of each place: leaves, crumbs, sparks, drops and sheets of paper.
// The cursor makes them, and the way down makes a few. Positions are cells of the page.
import { rng, sprite, T } from "../animals/pixel.js";

const r = rng(99);
const LEAF = [sprite("mm.\nmmm\n.mm"), sprite(".m.\nmmm\n.m."), sprite("mmm\nmm.")];
const FLAKE = [sprite(".l.\nlll\n.l."), sprite("l.l\n.l.\nl.l"), sprite("ll\nll")];
const DRY = [sprite("55.\n554\n.44"), sprite(".5.\n554\n.4."), sprite("554\n44.")];
const CRUMB = [sprite("55\n54"), sprite("554\n.44"), sprite(".5\n55")];
const PAGE = [sprite("ppppp\np111p\nppppp\np11pp\nppppp"), sprite(".pppp\npp1pp\nppppp\npppp."), sprite("ppppp\nppppp")];
export const KINDS = {
  // weight: how fast it falls. air: how fast it stops. sway: from side to side.
  leaf: { weight: 20, air: 1.9, sway: 26, life: 4.2, art: LEAF, tone: T.bloom },
  flake: { weight: 15, air: 2, sway: 18, life: 4.6, art: FLAKE },
  dry: { weight: 24, air: 1.8, sway: 30, life: 4, art: DRY },
  crumb: { weight: 210, air: 0.4, sway: 0, life: 1, art: CRUMB },
  drop: { weight: 190, air: 0.3, sway: 0, life: 0.8, tone: T.light, size: 2 },
  page: { weight: 30, air: 1.6, sway: 40, life: 2.8, art: PAGE },
  spark: { weight: -3, air: 1.2, sway: 12, life: 2.4, tone: T.light, size: 2, blink: true },
};
/** The thing that moves in each place. The canopy has the leaves of its season. n: 0 to 1. */
export const kindOf = (place, season, n = 0) => ({ canopy: season !== "winter" ? "leaf" : n < 0.6 ? "flake" : "dry", earth: "crumb", wood: "spark", river: "drop", hill: "page", end: "drop" })[place] ?? "spark";

export const createAir = () => ({ t: 0, list: [] });
export function add(air, kind, x, y, vx = 0, vy = 0, max = 120) {
  if (air.list.length >= max) air.list.shift();
  const p = { kind, x, y, vx, vy, t: 0, a: r() * 6.28, life: KINDS[kind].life * (0.75 + r() * 0.5) };
  air.list.push(p);
  return p;
}
export function stepAir(air, dt) {
  air.t += dt;
  for (const p of air.list) {
    const k = KINDS[p.kind];
    p.t += dt;
    p.a += dt * 3.1;
    p.vy += k.weight * dt * (k.air > 1 ? 2 : 1);
    const slow = Math.exp(-k.air * dt);
    p.vx *= slow;
    p.vy *= slow;
    p.x += (p.vx + Math.cos(p.a) * k.sway) * dt;
    p.y += p.vy * dt;
  }
  air.list = air.list.filter((p) => p.t < p.life);
}
/** A push from the cursor: the things near it move with it. */
export function push(air, x, y, vx, vy, reach = 26) {
  for (const p of air.list) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < reach) { const f = (1 - d / reach) * 0.7; p.vx += vx * f; p.vy += vy * f; }
  }
}
/** How many things a move of the cursor throws up: a quick move throws many. far: cells. */
export const countOf = (far, speed) => Math.min(12, Math.round((far / 7) * (1 + Math.min(1.6, speed / 320))));
/** The words, the controls and the pond: no thing shows over them. */
export const KEEP_CLEAR = "h2, h3, p, figcaption, .tag, a, button:not(.pool), input, textarea, .job, li, .glass, .fix, .koi-stage";
/** Where a thing shows: not over a box [x0, y0, x1, y1]. */
export const clear = (p, boxes, m = 5) => !boxes.some(([a, b, c, d]) => p.x > a - m && p.x < c + 1 && p.y > b - m && p.y < d + 1);

/** The cells of one thing: calls put(x, y, w, h, tone). */
export function drawOne(p, put) {
  const k = KINDS[p.kind], x = Math.round(p.x), y = Math.round(p.y);
  if (k.art) {
    const s = k.art[Math.floor(Math.abs(p.a) * 1.3) % k.art.length];
    for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) if (s.a[j * s.w + i]) put(x + i, y + j, 1, 1, k.tone ?? s.a[j * s.w + i]);
  } else {
    put(x, y, k.size, k.size, k.blink && Math.sin(p.a * 2.4) < -0.3 ? T.g5 : k.tone);
    if (k.blink) for (const [a, b] of [[-1, 0], [2, 1], [0, -1], [1, 2]]) put(x + a, y + b, 1, 1, T.shade);
  }
}
