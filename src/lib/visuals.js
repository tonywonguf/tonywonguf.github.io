// Particle positions for the card visuals. Plate space: x in [-1, 1], y in [-H, H] with
// H = 1 / 1.586 (the ratio of a credit card), z above the plate in [0, 0.2].
// Each point is [x, y, z, w]. w in [0, 1] is the weight: 1 is a lit point (full size, full
// color), a small w is a quiet point (small, faint).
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

const clampX = (x) => Math.max(-0.96, Math.min(0.96, x));
const clampY = (y) => Math.max(-PLATE_H * 0.94, Math.min(PLATE_H * 0.94, y));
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

/**
 * Routing: one prompt point on the left, a field of skill nodes on the right. The prompt
 * lights two or three nodes (dense, full weight) and links to them; the rest stay quiet.
 */
function networkGraph(n, r) {
  const prompt = [-0.74, 0];
  const nodes = [];
  for (let gx = 0; gx < 7; gx++)
    for (let gy = 0; gy < 5; gy++) {
      nodes.push([
        -0.28 + gx * 0.19 + (r() - 0.5) * 0.08,
        (gy - 2) * PLATE_H * 0.36 + (r() - 0.5) * 0.06,
      ]);
    }
  // The lit nodes: spread over the field, so the links fan out.
  const lit = [nodes[7 + 1], nodes[17 + 3], nodes[27 + 0]];
  const out = [];
  blob(out, prompt, 0.07, Math.round(n * 0.12), 1, r, 0.16);
  for (const c of lit) line(out, prompt, c, Math.round(n * 0.07), 0.8, r);
  for (const c of lit) blob(out, c, 0.045, Math.round(n * 0.09), 1, r, 0.14);
  const rest = n - out.length;
  for (let i = 0; i < rest; i++) {
    const c = nodes[i % nodes.length];
    if (lit.includes(c)) {
      out.push([c[0] + gauss(r) * 0.03, c[1] + gauss(r) * 0.03, 0.08, 0.6]);
      continue;
    }
    out.push([
      c[0] + gauss(r) * 0.018,
      c[1] + gauss(r) * 0.018,
      0.03 + r() * 0.02,
      0.18,
    ]);
  }
  return out;
}

/** Flow: points move through three columns (backlog, in progress, review). */
function flowColumns(n, r) {
  const cols = [-0.58, 0, 0.58];
  const fill = [0.5, 0.3, 0.2];
  const out = [];
  for (let i = 0; i < n; i++) {
    const u = r();
    const c = u < fill[0] ? 0 : u < fill[0] + fill[1] ? 1 : 2;
    // Columns fill from the bottom; a few points travel between columns.
    if (r() < 0.08) {
      const t = r();
      const from = cols[Math.min(c, 1)];
      const to = cols[Math.min(c, 1) + 1];
      out.push([
        from + (to - from) * t,
        PLATE_H * (0.2 - 0.25 * Math.sin(t * Math.PI)),
        0.14,
        1,
      ]);
      continue;
    }
    const h = PLATE_H * (0.5 + 0.45 * (1 - c * 0.3));
    const y = -PLATE_H * 0.7 + Math.pow(r(), 1.6) * h;
    out.push([
      cols[c] + (r() - 0.5) * 0.3,
      y,
      0.04 + r() * 0.06,
      c === 2 ? 1 : 0.55,
    ]);
  }
  return out;
}

/** Waveform: speech on the left settles into a line of text on the right. */
function waveform(n, r) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const x = -0.92 + r() * 1.84;
    const t = (x + 0.92) / 1.84; // 0 left .. 1 right
    if (t < 0.62) {
      const env =
        Math.sin((t / 0.62) * Math.PI) * (0.55 + 0.45 * Math.sin(x * 7.3));
      const amp = PLATE_H * 0.62 * Math.abs(env);
      out.push([
        x,
        Math.sin(x * 23 + r() * 0.4) * amp * r(),
        0.05 + r() * 0.08,
        0.7 + 0.3 * r(),
      ]);
    } else {
      // Words: short dashes on one baseline, with gaps between them.
      const word = Math.floor((t - 0.62) * 22);
      if (word % 4 === 3) {
        out.push([x, -PLATE_H * 0.02 + gauss(r) * 0.01, 0.04, 0.25]);
        continue;
      }
      out.push([x, gauss(r) * 0.025, 0.06, 1]);
    }
  }
  return out;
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

const MAKERS = {
  "network-graph": networkGraph,
  "flow-columns": flowColumns,
  waveform,
  "loop-ring": loopRing,
  "point-cloud": pointCloud,
};

/** n points of the given kind; the same seed gives the same points. */
export function visualPoints(kind, n, seed = 1) {
  const make = MAKERS[kind];
  if (!make) throw new Error(`unknown visual ${kind}`);
  const pts = make(n, rng(seed * 7919 + 13));
  return pts
    .slice(0, n)
    .map(([x, y, z, w]) => [
      clampX(x),
      clampY(y),
      Math.max(0, Math.min(0.2, z)),
      w,
    ]);
}
