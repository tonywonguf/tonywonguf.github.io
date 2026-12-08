// Particle positions for the card visuals. Plate space: x in [-1, 1], y in [-H, H] with
// H = 1 / 1.586 (the ratio of a credit card), z above the plate in [0, 0.2].
// Each point is [x, y, z, w]. w in [0, 1] is the weight: 1 is a lit point (full size, full
// color), a small w is a quiet point (small, faint). A weight in [TONE_LO, TONE_HI] is drawn
// in the second colour (the signal): a second state, such as "possible" or "in progress".
// Pass 5: every picture fits the art window of the card (WINDOW), inside the foil frame, the
// title band and the footer band.
// The same function feeds the static SVG (build) and the three.js points (browser).

import { rng } from "./snake.js";

export const PLATE_H = 1 / 1.586;
export const KINDS = [
  "network-graph",
  "flow-columns",
  "waveform",
  "loop-ring",
  "point-cloud",
];

/** The art window in plate units: |x| <= hx, |y - cy| <= hy. */
export const WINDOW = { hx: 0.84, cy: -0.02, hy: 0.34 };
/** Weights in this range use the second colour. */
export const TONE_LO = 0.62;
export const TONE_HI = 0.9;
export const isTone = (w) => w >= TONE_LO && w <= TONE_HI;
// Pass 6: more and larger marks on the cards, so each picture reads in one glance.
export const CARD_POINTS = 1400; // marks per card
export const POINT_SIZE = 3.4; // CSS px of a mark at weight 0.5 before the size spread

const clampX = (x) => Math.max(-WINDOW.hx, Math.min(WINDOW.hx, x));
const clampY = (y) => Math.max(WINDOW.cy - WINDOW.hy, Math.min(WINDOW.cy + WINDOW.hy, y));
// The older pictures are drawn for the whole plate; this maps them into the window.
const toWindow = ([x, y, z, w]) => [
  (x / 0.96) * WINDOW.hx,
  WINDOW.cy + (y / (PLATE_H * 0.94)) * WINDOW.hy,
  z,
  w,
];
const gauss = (r) => (r() + r() + r() - 1.5) / 1.5;

/** Points on a straight dotted line from a to b. */
function line(out, a, b, k, w, r) {
  for (let i = 0; i < k; i++) {
    const t = (i + r() * 0.6) / k;
    out.push([
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      0.06 + r() * 0.03,
      w,
    ]);
  }
}

/** A dense cluster of k points around c. */
function blob(out, c, rad, k, w, r, z = 0.1) {
  for (let i = 0; i < k; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * rad;
    out.push([
      c[0] + Math.cos(a) * d,
      c[1] + Math.sin(a) * d * 0.9,
      z + r() * 0.04,
      w,
    ]);
  }
}

/** Loop: a ring through four stations; few points pass the gate. */
function loopRing(n, r) {
  const R = [0.62, PLATE_H * 0.7];
  const at = (a) => [Math.cos(a) * R[0], Math.sin(a) * R[1]];
  const stations = [0, 1, 2, 3].map((k) => (k / 4) * Math.PI * 2 + Math.PI / 4);
  const gate = stations[2];
  const out = [];
  for (const a of stations)
    blob(out, at(a), 0.06, Math.round(n * 0.06), 1, r, 0.14);
  const rest = n - out.length;
  for (let i = 0; i < rest; i++) {
    const a = r() * Math.PI * 2;
    // Before the gate the ring is busy; after it only a few points go on.
    const rel = (a - stations[0] + Math.PI * 4) % (Math.PI * 2);
    const afterGate = rel > (gate - stations[0] + Math.PI * 2) % (Math.PI * 2);
    if (afterGate && r() < 0.75) {
      const p = at(gate + (r() - 0.5) * 0.3);
      out.push([p[0] + gauss(r) * 0.04, p[1] + gauss(r) * 0.04, 0.05, 0.3]);
      continue;
    }
    const p = at(a);
    out.push([
      p[0] + gauss(r) * 0.018,
      p[1] + gauss(r) * 0.018,
      0.06 + r() * 0.04,
      afterGate ? 1 : 0.55,
    ]);
  }
  return out;
}

/** Nearest neighbours: a query point pulls its 10 nearest points closer. */
function pointCloud(n, r) {
  const q = [0.18, 0.04];
  const pts = [];
  for (let i = 0; i < n; i++)
    pts.push([(r() - 0.5) * 1.84, (r() - 0.5) * PLATE_H * 1.8]);
  const d = pts
    .map((p, i) => [Math.hypot(p[0] - q[0], p[1] - q[1]), i])
    .sort((a, b) => a[0] - b[0]);
  const near = new Set(d.slice(1, 11).map(([, i]) => i));
  const out = [];
  pts.forEach((p, i) => {
    if (i === d[0][1]) return out.push([q[0], q[1], 0.18, 1]);
    if (near.has(i)) {
      // Pulled half way toward the query.
      return out.push([
        q[0] + (p[0] - q[0]) * 0.45,
        q[1] + (p[1] - q[1]) * 0.45,
        0.14,
        1,
      ]);
    }
    out.push([p[0], p[1], 0.03 + r() * 0.04, 0.22]);
  });
  return out;
}

/** Points on a dashed line from a to b: dashes of length dash, gaps of length gap. */
function dashed(out, a, b, k, w, r, dash = 0.035, gap = 0.025, z = 0.08) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let i = 0; i < k; i++) {
    const d = r() * len;
    if (d % (dash + gap) > dash) continue;
    const t = d / len;
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z, w]);
  }
}

/** k points on the outline of a box (centre c, size sx x sy). */
function boxLine(out, c, sx, sy, k, w, r, z = 0.08) {
  const per = 2 * (sx + sy);
  for (let i = 0; i < k; i++) {
    let d = r() * per;
    let p;
    if (d < sx) p = [c[0] - sx / 2 + d, c[1] + sy / 2];
    else if ((d -= sx) < sy) p = [c[0] + sx / 2, c[1] + sy / 2 - d];
    else if ((d -= sy) < sx) p = [c[0] + sx / 2 - d, c[1] - sy / 2];
    else p = [c[0] - sx / 2, c[1] - sy / 2 + (d - sx)];
    out.push([p[0], p[1], z, w]);
  }
}

/** k points that fill a box (centre c, size sx x sy). */
function boxFill(out, c, sx, sy, k, w, r, z = 0.1) {
  for (let i = 0; i < k; i++)
    out.push([c[0] + (r() - 0.5) * sx, c[1] + (r() - 0.5) * sy, z + r() * 0.02, w]);
}

/**
 * Kumodesu, skill routing: a prompt on the left fans out to skill modules. The modules sit
 * on a confidence axis (right is more sure). Right of the threshold line the "sure" modules
 * light up (two or three); in the gray zone before it, "possible" modules show in the second
 * colour. All other modules stay quiet.
 */
function skillRouting(n, r) {
  const out = [];
  const prompt = [-0.7, -0.02];
  const thr = 0.46; // the threshold line
  const gray = [0.16, thr]; // the gray zone
  const yTop = 0.26;
  const yBot = -0.26;
  // The modules: 8 columns x 5 rows on the axis.
  const nodes = [];
  for (let gx = 0; gx < 8; gx++)
    for (let gy = 0; gy < 5; gy++)
      nodes.push([-0.36 + gx * 0.165 + (r() - 0.5) * 0.04, yBot + 0.02 + gy * 0.12 + (r() - 0.5) * 0.03]);
  const sure = [nodes[30 + 1], nodes[35 + 3], nodes[30 + 4]];
  const possible = [nodes[20 + 0], nodes[20 + 3]]; // the column in the gray zone
  blob(out, prompt, 0.05, Math.round(n * 0.09), 1, r, 0.16);
  // The axis: a dotted base line with ticks, and the threshold as a bright dashed line.
  dashed(out, [-0.42, yBot - 0.05], [0.8, yBot - 0.05], Math.round(n * 0.05), 0.35, r, 0.02, 0.02, 0.04);
  dashed(out, [thr, yBot - 0.07], [thr, yTop + 0.04], Math.round(n * 0.08), 1, r, 0.03, 0.022, 0.12);
  // The gray zone: a quiet ordered dither between the two lines.
  // About n * 0.08 points on the cells of a checker grid (so the count scales with n).
  const cells = [];
  for (let x = gray[0]; x < gray[1]; x += 0.03)
    for (let y = yBot - 0.02; y < yTop + 0.02; y += 0.04)
      if ((Math.round(x / 0.03) + Math.round(y / 0.04)) % 2 === 0) cells.push([x, y]);
  for (let i = 0; i < Math.round(n * 0.08); i++) {
    const [x, y] = cells[Math.floor(r() * cells.length)];
    out.push([x, y, 0.02, 0.2]);
  }
  for (const c of sure) line(out, prompt, c, Math.round(n * 0.05), 1, r);
  for (const c of sure) blob(out, c, 0.032, Math.round(n * 0.06), 1, r, 0.15);
  for (const c of possible) dashed(out, prompt, c, Math.round(n * 0.06), 0.75, r, 0.02, 0.03, 0.07);
  for (const c of possible) blob(out, c, 0.026, Math.round(n * 0.04), 0.75, r, 0.12);
  const rest = n - out.length;
  for (let i = 0; i < rest; i++) {
    const c = nodes[i % nodes.length];
    if (sure.includes(c) || possible.includes(c)) {
      out.push([c[0] + gauss(r) * 0.02, c[1] + gauss(r) * 0.02, 0.06, 0.5]);
      continue;
    }
    out.push([c[0] + gauss(r) * 0.012, c[1] + gauss(r) * 0.012, 0.03 + r() * 0.02, 0.18]);
  }
  return out;
}

/**
 * Murmel, the task board: three columns of task cards (to do, in progress, review). Two
 * agents (second colour) sit on the cards they claimed. One card moves on to review. Below,
 * one queue carries questions to the human (the ring on the right).
 */
function taskBoard(n, r) {
  const out = [];
  const cols = [-0.6, -0.16, 0.28];
  const cw = 0.3;
  const ch = 0.07;
  const top = 0.18;
  const card = (c, k) => [cols[c], top - k * 0.1];
  // Column heads: short bright bars.
  for (const x of cols) boxFill(out, [x, 0.27], cw, 0.018, Math.round(n * 0.025), 0.55, r, 0.06);
  // To do: four quiet outlined cards.
  for (let k = 0; k < 4; k++) boxLine(out, card(0, k), cw, ch, Math.round(n * 0.035), 0.4, r);
  // In progress: two claimed cards, filled; an agent on each, tied by a short line.
  for (let k = 0; k < 2; k++) {
    const c = card(1, k);
    boxFill(out, c, cw, ch, Math.round(n * 0.06), 1, r);
    const a = [c[0] + cw / 2 + 0.05, c[1] + 0.005];
    blob(out, a, 0.022, Math.round(n * 0.03), 0.8, r, 0.18);
    line(out, [c[0] + cw / 2, c[1]], a, Math.max(1, Math.round(n * 0.005)), 0.8, r);
  }
  // Review: two outlined cards in the second colour.
  for (let k = 0; k < 2; k++) boxLine(out, card(2, k), cw, ch, Math.round(n * 0.04), 0.7, r);
  // One card on its way from in progress to review (an arc).
  for (let i = 0; i < Math.round(n * 0.05); i++) {
    const t = r();
    out.push([cols[1] + (cols[2] - cols[1]) * t, top - 0.2 + 0.09 * Math.sin(t * Math.PI), 0.14, 1]);
  }
  // The question queue: one lane to the human.
  const lane = -0.28;
  dashed(out, [-0.74, lane], [0.6, lane], Math.round(n * 0.06), 0.35, r, 0.02, 0.02, 0.04);
  for (const x of [-0.46, -0.18, 0.1, 0.36]) blob(out, [x, lane], 0.018, Math.round(n * 0.02), 0.75, r, 0.12);
  // The human: a ring.
  for (let i = 0; i < Math.round(n * 0.06); i++) {
    const a = r() * Math.PI * 2;
    out.push([0.72 + Math.cos(a) * 0.055, lane + Math.sin(a) * 0.055, 0.15, 1]);
  }
  // The rest: more points on the quiet cards, so every card reads as a card.
  const rest = n - out.length;
  for (let i = 0; i < rest; i++) {
    const k = i % 6;
    const c = k < 4 ? card(0, k) : card(2, k - 4);
    boxLine(out, c, cw, ch, 1, k < 4 ? 0.4 : 0.7, r);
  }
  return out;
}

/**
 * saola, dictation: speech (a waveform) goes through two stages, exact phrase rules and a
 * small local model that cleans the text (second colour). Virtual keys type it (a row of
 * keys, some lit) into a line of text with a caret. A quiet bypass under the stages: when
 * the cleanup stops, the raw text still arrives.
 */
function dictation(n, r) {
  const out = [];
  const y0 = 0.04;
  // The waveform.
  for (let i = 0; i < Math.round(n * 0.3); i++) {
    const x = -0.84 + r() * 0.46;
    const t = (x + 0.84) / 0.46;
    const env = Math.sin(t * Math.PI) * (0.55 + 0.45 * Math.sin(x * 9.1));
    out.push([x, y0 + Math.sin(x * 31 + r() * 0.4) * 0.22 * Math.abs(env) * r(), 0.06 + r() * 0.06, 1]);
  }
  // Stage 1 (rules) and stage 2 (cleanup model), joined by dashed lines.
  const s1 = [-0.24, y0];
  const s2 = [0.0, y0];
  const k = (f) => Math.max(1, Math.round(n * f)); // counts scale with n
  dashed(out, [-0.36, y0], [s1[0] - 0.07, y0], k(0.015), 0.55, r, 0.02, 0.015);
  boxLine(out, s1, 0.13, 0.13, Math.round(n * 0.05), 0.75, r, 0.1);
  for (let j = 0; j < 3; j++) boxFill(out, [s1[0], s1[1] + 0.035 - j * 0.035], 0.08, 0.012, k(0.007), 0.75, r, 0.12);
  dashed(out, [s1[0] + 0.07, y0], [s2[0] - 0.07, y0], k(0.013), 0.55, r, 0.02, 0.015);
  boxLine(out, s2, 0.13, 0.13, Math.round(n * 0.05), 0.75, r, 0.1);
  blob(out, s2, 0.035, Math.round(n * 0.05), 0.75, r, 0.15);
  // The bypass: raw text when the cleanup stops.
  dashed(out, [-0.36, y0 - 0.02], [-0.3, -0.2], k(0.009), 0.3, r, 0.015, 0.02, 0.03);
  dashed(out, [-0.3, -0.2], [0.12, -0.2], Math.round(n * 0.04), 0.3, r, 0.015, 0.02, 0.03);
  dashed(out, [0.12, -0.2], [0.17, -0.15], k(0.007), 0.3, r, 0.015, 0.02, 0.03);
  dashed(out, [s2[0] + 0.07, y0], [0.15, 0.14], k(0.011), 0.55, r, 0.02, 0.015);
  // The keys: a row of seven, three lit (typed).
  for (let j = 0; j < 7; j++) {
    const c = [0.21 + j * 0.09, 0.16];
    if (j === 1 || j === 3 || j === 4) boxFill(out, c, 0.06, 0.06, Math.round(n * 0.022), 1, r, 0.14);
    else boxLine(out, c, 0.06, 0.06, Math.round(n * 0.018), 0.4, r);
  }
  // The text line: words on one base line, then the caret.
  for (let i = 0; i < Math.round(n * 0.12); i++) {
    const x = 0.17 + r() * 0.5;
    if (Math.floor((x - 0.17) * 24) % 4 === 3) continue;
    out.push([x, -0.12 + gauss(r) * 0.012, 0.06, 1]);
  }
  boxFill(out, [0.72, -0.105], 0.018, 0.09, Math.round(n * 0.025), 1, r, 0.16);
  // The rest: a quiet echo around the waveform (the room noise).
  const rest = n - out.length;
  for (let i = 0; i < rest; i++) {
    const x = -0.84 + r() * 0.46;
    out.push([x, y0 + gauss(r) * 0.06, 0.03, 0.3]);
  }
  return out;
}

const MAKERS = {
  "network-graph": skillRouting,
  "flow-columns": taskBoard,
  waveform: dictation,
  "loop-ring": (n, r) => loopRing(n, r).map(toWindow),
  "point-cloud": (n, r) => pointCloud(n, r).map(toWindow),
};

/** n points of the given kind; the same seed gives the same points. */
export function visualPoints(kind, n, seed = 1) {
  const make = MAKERS[kind];
  if (!make) throw new Error(`unknown visual ${kind}`);
  const pts = make(n, rng(seed * 7919 + 13));
  // Every part of a picture scales with n, so a small picture keeps all of its parts.
  if (pts.length > n * 1.05 + 8) throw new Error(`visual ${kind} made ${pts.length} points for ${n}`);
  return pts
    .slice(0, n)
    .map(([x, y, z, w]) => [
      clampX(x),
      clampY(y),
      Math.max(0, Math.min(0.2, z)),
      w,
    ]);
}
