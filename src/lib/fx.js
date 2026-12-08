// Seasonal ambient pixels: spring petals, summer fireflies, autumn leaves, winter snow.
// Pure functions of (season, mode, seed, time): the same inputs give the same frame, and the
// motion loops every LOOP seconds. No Math.random.
// Method after the pixelfx library by Patch and Sprite Fusion's pixel art effects by Hugo
// Duprez (both MIT): each particle is a seeded path through time (fall, sway, wander), drawn
// as a few crisp pixels, with depth layers that move at their own speeds. This file is our
// own code; see THIRD-PARTY-NOTICES.txt.
// Light mode has its own look: a glow washes out on a bright page, so in light mode the
// particles use solid, darker colours and no halo.

export const LOOP = 24; // seconds
export const SEASON_FX = {
  spring: "petals",
  summer: "fireflies",
  autumn: "leaves",
  winter: "snow",
};

/** A hash in [0, 1) of integers (seeded, stable across runs). */
export function rand(seed, i, j = 0) {
  let h =
    Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(i + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 13) ^ Math.imul(j + 7, 0x27d4eb2f), 0x165667b1);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const TAU = Math.PI * 2;
const wrap = (v, n) => ((v % n) + n) % n;

/** How many particles: sparse on purpose. */
export const count = (phone) => (phone ? 10 : 24);

/**
 * The particles at time t (seconds) in a box of w x h pixels.
 * Returns [{ x, y, layer (0 far, 1 near), frame (0 or 1), pulse (0..1) }].
 */
export function particles(season, t, w, h, n, seed = 1) {
  const kind = SEASON_FX[season] ?? "snow";
  const out = [];
  for (let i = 0; i < n; i++) {
    const R = (k) => rand(seed, i, k);
    const layer = R(0) < 0.65 ? 0 : 1;
    const ph = R(1) * TAU;
    if (kind === "fireflies") {
      // Wander on a slow loop (two sines per axis) and glow up on their own rhythm.
      const cx = R(2) * w;
      const cy = (0.15 + 0.7 * R(3)) * h;
      const ax = 6 + 10 * R(4);
      const ay = 4 + 6 * R(5);
      const k1 = 1 + Math.floor(R(6) * 2);
      const k2 = 2 + Math.floor(R(7) * 2);
      const u = (TAU * t) / LOOP;
      const pulse = Math.max(0, Math.sin(u * (2 + Math.floor(R(8) * 3)) + ph));
      out.push({
        x: wrap(cx + ax * Math.sin(u * k1 + ph), w),
        y: cy + ay * Math.sin(u * k2 + ph * 1.7),
        layer,
        frame: 0,
        pulse,
      });
      continue;
    }
    // Falling kinds: m falls per loop (near ones faster), a sway, a little wind.
    const m = layer ? 3 + Math.floor(R(2) * 2) : 2;
    const u = wrap((t / LOOP) * m + R(3), 1);
    const sway = (kind === "snow" ? 2 : 6) + (kind === "snow" ? 3 : 8) * R(4);
    const f = kind === "leaves" ? 0.5 + 0.4 * R(5) : 0.8 + 0.8 * R(5);
    const wind = kind === "petals" ? 0.35 : kind === "leaves" ? 0.2 : 0.08;
    const x0 = R(6) * w;
    const y = -6 + u * (h + 12);
    const a = Math.sin(TAU * f * u * 3 + ph);
    out.push({
      x: wrap(x0 + u * h * wind + sway * a, w),
      y,
      layer,
      // A flutter: the sprite flips when the swing turns.
      frame: Math.cos(TAU * f * u * 3 + ph) > 0 ? 0 : 1,
      pulse: 1,
    });
  }
  return out;
}

// Sprites: [dx, dy, colour key]. Keys: a accent, s signal, k ink, w shine.
const SPRITES = {
  snow: [
    [[0, 0, "w"]],
    [
      [0, 0, "w"],
      [1, 0, "a"],
      [-1, 0, "a"],
      [0, 1, "a"],
      [0, -1, "a"],
    ],
  ],
  petals: [
    [[[0, 0, "a"]], [[0, 0, "a"]]],
    [
      [
        [0, 0, "a"],
        [1, 0, "a"],
        [0, 1, "s"],
      ],
      [
        [0, 0, "a"],
        [0, 1, "a"],
        [1, 1, "s"],
      ],
    ],
  ],
  leaves: [
    [[[0, 0, "s"]], [[0, 0, "s"]]],
    [
      [
        [0, 0, "s"],
        [1, 0, "s"],
        [-1, 0, "s"],
        [0, -1, "s"],
        [0, 1, "a"],
      ],
      [
        [0, 0, "s"],
        [1, -1, "s"],
        [-1, 1, "s"],
        [0, 1, "a"],
      ],
    ],
  ],
};

/**
 * The pixels of one particle: [x, y, key, alpha]. Dark mode fireflies get a halo of Bayer
 * pixels; light mode gets solid, darker marks with no halo.
 */
export function pixelsOf(season, mode, p, threshold) {
  const kind = SEASON_FX[season] ?? "snow";
  const X = Math.round(p.x);
  const Y = Math.round(p.y);
  const light = mode === "light";
  if (kind === "fireflies") {
    if (p.pulse < 0.15) return [];
    if (light) {
      // A dark body and a lit tail: reads on a bright page.
      return p.layer
        ? [
            [X, Y, "k", 1],
            [X + 1, Y, "s", 1],
          ]
        : [[X, Y, "s", 1]];
    }
    const px = [[X, Y, "w", 1]];
    // The halo: ring pixels lit by a Bayer threshold, so the glow is a pattern, not a blur.
    const r = p.layer ? 2 : 1;
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const d = Math.hypot(dx, dy);
        if (!d || d > r + 0.2) continue;
        if (threshold(X + dx, Y + dy) < p.pulse * (1 - d / (r + 1)))
          px.push([X + dx, Y + dy, "s", 1]);
      }
    return px;
  }
  if (kind === "snow") {
    const shape = SPRITES.snow[p.layer];
    // White snow is not visible on a bright page: light mode uses the accent for all of it.
    return shape.map(([dx, dy, k]) => [
      X + dx,
      Y + dy,
      light ? "a" : k,
      p.layer ? 1 : 0.7,
    ]);
  }
  const shape = SPRITES[kind][p.layer][p.frame];
  return shape.map(([dx, dy, k]) => [X + dx, Y + dy, k, p.layer ? 1 : 0.6]);
}
