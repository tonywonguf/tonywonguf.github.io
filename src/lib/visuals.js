// Particle positions for the card visuals. Plate space: x in [-1, 1], y in [-H, H] with
// H = 1 / 1.586 (the ratio of a credit card), z above the plate in [0, 0.2].
// The same function feeds the static SVG (build) and the three.js points (browser).

import { rng } from "./snake.js";

export const PLATE_H = 1 / 1.586;

/** Bar chart: one bar per value (0..100), dots fill each bar from the bottom. */
function bars(n, r, data) {
  const vals = data?.length ? data : [40, 70, 90];
  const k = vals.length;
  const gap = 0.16;
  const w = (1.3 - gap * (k - 1)) / k;
  const base = -PLATE_H * 0.62;
  const top = PLATE_H * 0.62;
  const out = [];
  const per = Math.floor(n / k);
  vals.forEach((v, i) => {
    const x0 = -0.65 + i * (w + gap);
    const h = ((top - base) * Math.max(0, Math.min(100, v))) / 100;
    for (let j = 0; j < per; j++) {
      // Denser toward the top edge of each bar, so the value reads clearly.
      const u = r();
      const t = 1 - u * u;
      out.push([x0 + r() * w, base + t * h, 0.04 + r() * 0.08]);
    }
  });
  return out;
}

/** Network: nodes as dense clusters, edges as dotted lines. */
function network(n, r) {
  const nodes = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + r() * 0.5;
    const rad = i === 0 ? 0 : 0.42 + r() * 0.2;
    nodes.push([
      i === 0 ? 0 : Math.cos(a) * rad * 1.2,
      i === 0 ? 0 : Math.sin(a) * rad * PLATE_H * 1.25,
    ]);
  }
  const edges = [];
  for (let i = 1; i < 7; i++) {
    edges.push([0, i]);
    edges.push([i, i === 6 ? 1 : i + 1]);
  }
  const out = [];
  const nodeDots = Math.floor(n * 0.45);
  for (let j = 0; j < nodeDots; j++) {
    const c = nodes[j % nodes.length];
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * (j % nodes.length === 0 ? 0.11 : 0.075);
    out.push([
      c[0] + Math.cos(a) * d,
      c[1] + Math.sin(a) * d,
      0.1 + r() * 0.06,
    ]);
  }
  while (out.length < n) {
    const [a, b] = edges[out.length % edges.length];
    const t = r();
    const p = nodes[a];
    const q = nodes[b];
    out.push([
      p[0] + (q[0] - p[0]) * t + (r() - 0.5) * 0.012,
      p[1] + (q[1] - p[1]) * t + (r() - 0.5) * 0.012,
      0.04 + r() * 0.04,
    ]);
  }
  return out;
}

/** Waveform: speech-like bursts along x, dots spread between the two envelopes. */
function wave(n, r) {
  const out = [];
  const env = (x) => {
    const burst =
      Math.exp(-(((x + 0.45) / 0.18) ** 2)) +
      0.8 * Math.exp(-(((x - 0.15) / 0.22) ** 2)) +
      0.5 * Math.exp(-(((x - 0.62) / 0.1) ** 2));
    return 0.03 + PLATE_H * 0.7 * burst;
  };
  for (let j = 0; j < n; j++) {
    const x = -0.85 + r() * 1.7;
    const a = env(x) * Math.abs(Math.sin(x * 38));
    const y = (r() * 2 - 1) * a;
    out.push([x, y, 0.05 + r() * 0.1]);
  }
  return out;
}

const KINDS = { bars, network, wave };

/** Points for a visual kind. Same seed and kind give the same points. */
export function visualPoints(kind, n, seed = 1, data) {
  const f = KINDS[kind];
  if (!f) throw new Error(`unknown visual ${kind}`);
  return f(Math.max(1, n | 0), rng(seed), data).slice(0, n);
}
