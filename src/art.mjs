// The build puts this file before stage.js.
export const SOOT = [17, 17, 16];
export const FIELD = [245, 245, 242];
export const GREY = [43, 43, 40];
export const STONE = [93, 93, 85];

export function bayer(n) {
  let m = [0];
  for (let s = 1; s < n; s *= 2) {
    const next = new Array(s * s * 4);
    for (let y = 0; y < s; y++)
      for (let x = 0; x < s; x++) {
        const v = m[y * s + x] * 4;
        next[y * 2 * s + x] = v;
        next[y * 2 * s + x + s] = v + 2;
        next[(y + s) * 2 * s + x] = v + 3;
        next[(y + s) * 2 * s + x + s] = v + 1;
      }
    m = next;
  }
  return m.map((v) => (v + 0.5) / (n * n));
}

export function ditherTone(value, threshold) {
  const tone = Math.floor(value);
  return tone + (value - tone > threshold ? 1 : 0);
}

export const TURKEY_W = 76;
export const TURKEY_H = 64;
export const TURKEY_PALETTE = [
  null,
  SOOT,
  GREY,
  STONE,
  [70, 39, 36],
  [113, 56, 40],
  [160, 75, 44],
  [209, 114, 57],
  [223, 159, 90],
  [248, 213, 153],
  [79, 113, 137],
  [153, 191, 205],
  [146, 46, 56],
  [238, 100, 90],
  [181, 103, 59],
  FIELD,
];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const shade = (lo, hi, light) => lo + (hi - lo) * clamp(light, 0, 1);

const oval = (cx, cy, rx, ry, paint, tilt = 0) => (x, y) => {
  const v = (y - cy) / ry;
  if (Math.abs(v) > 1) return 0;
  const u = (x - cx - (y - cy) * tilt) / rx;
  const d = u * u + v * v;
  return d <= 1 ? paint(u, v, d) : 0;
};

const stroke = (x1, y1, x2, y2, r1, r2, paint) => {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length2 = dx * dx + dy * dy;
  return (x, y) => {
    const t = clamp(((x - x1) * dx + (y - y1) * dy) / length2, 0, 1);
    const r = r1 + (r2 - r1) * t;
    const u = (x - x1 - dx * t) / r;
    const v = (y - y1 - dy * t) / r;
    const d = u * u + v * v;
    return d <= 1 ? paint(u, v, d, t) : 0;
  };
};

function fan(x, y) {
  const dx = x - 31;
  const dy = 40 - y;
  const a = Math.atan2(dy, -dx);
  if (a < 0.07 || a >= 2.28) return 0;
  const f = (a - 0.07) * (9 / 2.21);
  const feather = Math.floor(f);
  const edge = Math.abs(f - feather - 0.5) * 2;
  const tip = 34 - 3 * ((a - 1.3) ** 2) - (feather % 2) * 0.85;
  const radius = Math.hypot(dx, dy);
  if (radius > tip - 4.8 * edge ** 3) return 0;
  const band = tip - radius;
  if (edge > 0.94 || radius > tip - 0.8) return 5;
  if (band < 4.5) return shade(8, 9, 0.96 - edge * 0.65 - feather * 0.03);
  if (band < 7.5) return shade(4, 5, 0.9 - edge);
  if (band < 10) return shade(6, 8, 0.62 - edge * 0.36);
  const barb = (radius + edge * 3) % 4 < 1.3 ? 0.1 : 0;
  const seam = edge > 0.78 ? (edge - 0.78) * 1.4 : 0;
  const shaft = edge < 0.13 ? 0.1 : 0;
  return shade(4, 7, 0.43 + radius * 0.016 - edge * 0.32 - feather * 0.033 + barb - seam + shaft);
}

function leg(hip, foot, lift, far) {
  const y = 61 - lift;
  const knee = (hip + foot) / 2 - 2;
  const feather = (u, v, d) => shade(4, 6, 0.85 - d * 0.55);
  const skin = (u, v, d, t) => far ? 7 : (t * 14) % 3 < 1 ? 14 : 8;
  return [
    stroke(hip, 49, knee, y - 5, 2.6, 1.4, feather),
    stroke(knee, y - 5, foot, y, 1.25, 1.05, skin),
    stroke(foot, y, foot + 4.5, y + 0.5, 1, 0.6, skin),
    stroke(foot, y, foot - 2.5, y + 0.5, 0.85, 0.6, skin),
  ];
}

function turkeyShapes(pose) {
  const peck = pose === 5 ? 1 : pose === 4 ? 0.52 : 0;
  const bob = [0, 1, 0, -1, 0, 1][pose];
  const [far, near, farLift, nearLift] = [
    [40, 31, 3, 0],
    [35, 39, 0, 5],
    [29, 43, 0, 2],
    [33, 37, 5, 0],
    [38, 32, 0, 0],
    [38, 32, 0, 0],
  ][pose];
  const hx = 56 + 11 * peck;
  const hy = 20 + 33 * peck + bob;
  const bendX = 48 + 10 * peck;
  const bendY = 29 + 12 * peck + bob;
  const neck = (u, v, d, t) => {
    if (d > 0.8) return 12;
    if (v > -0.12 && t < 0.7) return t * 20 % 3 < 1 ? 12 : 13;
    return shade(10, 11, 0.77 - 0.32 * v - 0.45 * d);
  };

  const shapes = [
    fan,
    ...leg(39, far, farLift, true),
    ...leg(33, near, nearLift, false),
    stroke(45, 42 + bob, bendX, bendY, 6, 3.5, neck),
    stroke(bendX, bendY, hx - 1, hy + 2, 3.5, 3.1, neck),
    oval(34, 43 + bob, 17.5, 12.5, (u, v, d) => {
      if (d > 0.9) return v > 0.24 ? 4 : 5;
      const scallop = Math.cos(u * 25 + Math.floor(v * 7) * 2.2) * 0.13;
      return shade(4, 7, 0.71 - u * 0.11 - v * 0.37 - d * 0.24 + scallop);
    }, -0.24),
    oval(31, 42 + bob, 12.5, 8, (u, v, d) => {
      if (d > 0.86) return 4;
      const row = (v * 12 + u * 3 + 14) % 3.6;
      const tip = row + 0.7 * Math.cos(u * 18 + Math.floor(v * 5));
      const light = 0.82 - 0.25 * v - 0.2 * d;
      return tip > 2.7 ? shade(7, 8, light) : shade(4, 7, light - row * 0.095);
    }, 0.44),
    oval(43, 37 + bob, 6.5, 5.4, (u, v, d) =>
      d > 0.86 ? 5 : shade(5, 7, 0.64 - v * 0.35 - d * 0.25),
    ),
    oval(hx + 0.4, hy + 4.6, 2.6, 4, (u, v, d) => d > 0.8 ? 12 : shade(12, 13, 0.72 - u * 0.25 - v * 0.35), -0.22),
    stroke(hx + 3, hy + 0.6, hx + 7.1, hy + 1 + 5.6 * peck, 2, 0.55,
      (u, v) => v < -0.2 ? 9 : v < 0.48 ? 8 : 14),
    oval(hx, hy, 4.5, 4.1, (u, v, d) =>
      d > 0.87 ? (v > 0.1 ? 3 : 10) : shade(10, 11, 0.87 - u * 0.26 - v * 0.42 - d * 0.2),
    ),
    stroke(hx + 2.8, hy - 2.35, hx + 4.3, hy - 0.45 + peck, 1.15, 0.8,
      (u, v) => v < 0.25 ? 13 : 12),
    oval(hx + 1.2, hy - 0.85, 1.6, 1.6, (u, v, d) => d > 0.65 ? 2 : 1),
    oval(hx + 1.5, hy - 1.2, 0.65, 0.7, () => 15),
  ];
  return shapes;
}

// Sample one band at a time. The dither stays fixed to the bird when it turns.
export function turkeyRows(pose, thresholds) {
  const shapes = turkeyShapes(pose);
  return (frame, from, to, dir = 1) => {
    for (let y = from; y < to; y++)
      for (let x = 0; x < TURKEY_W; x++) {
        let tone = 0;
        for (let i = shapes.length - 1; i >= 0 && !tone; i--)
          tone = shapes[i](x + 0.5, y + 0.5);
        const col = dir === 1 ? x : TURKEY_W - 1 - x;
        frame[y * TURKEY_W + col] = ditherTone(tone, thresholds[(y & 3) * 4 + (x & 3)]);
      }
  };
}

export function turkey(pose, dir = 1) {
  const frame = new Uint8Array(TURKEY_W * TURKEY_H);
  turkeyRows(pose, bayer(4))(frame, 0, TURKEY_H, dir);
  return frame;
}
