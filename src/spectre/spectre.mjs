// Spectre tiling generator and edge morph.
//
// The tiling follows the substitution system of the paper
//   D. Smith, J. S. Myers, C. S. Kaplan, C. Goodman-Strauss,
//   "A chiral aperiodic monotile", Combinatorial Theory 4(2), 2024 (arXiv:2305.17743),
// as given in C. S. Kaplan's reference program (https://cs.uwaterloo.ca/~csk/spectre/,
// file spectre.js, 2023). Nine tile types (Gamma ... Psi); Gamma is the "Mystic",
// a pair of Spectres. Each level has 8 child slots, and each level is a mirror image of the
// one below, so all tiles of one level have the same handedness.
//
// Tile(1,1) has 14 unit edges. A Spectre replaces each edge with the same curve that is
// point symmetric about the edge midpoint. Such a curve fits its neighbour in a tiling of
// one handedness and never fits a mirror tile, so every non-zero curve gives a strictly
// chiral aperiodic tiling. The morph changes only that curve.

const S3 = Math.sqrt(3);

// The 14 corners of Tile(1,1), as in the reference program.
export const SPECTRE = [
  [0, 0],
  [1, 0],
  [1.5, -S3 / 2],
  [1.5 + S3 / 2, 0.5 - S3 / 2],
  [1.5 + S3 / 2, 1.5 - S3 / 2],
  [2.5 + S3 / 2, 1.5 - S3 / 2],
  [3 + S3 / 2, 1.5],
  [3, 2],
  [3 - S3 / 2, 1.5],
  [2.5 - S3 / 2, 1.5 + S3 / 2],
  [1.5 - S3 / 2, 1.5 + S3 / 2],
  [0.5 - S3 / 2, 1.5 + S3 / 2],
  [-S3 / 2, 1.5],
  [0, 1],
];

export const LABELS = [
  "Gamma",
  "Delta",
  "Theta",
  "Lambda",
  "Xi",
  "Pi",
  "Sigma",
  "Phi",
  "Psi",
];

// Affine maps [a, b, c, d, e, f]: x' = a x + b y + c, y' = d x + e y + f.
export const IDENT = [1, 0, 0, 0, 1, 0];
export const mul = (A, B) => [
  A[0] * B[0] + A[1] * B[3],
  A[0] * B[1] + A[1] * B[4],
  A[0] * B[2] + A[1] * B[5] + A[2],
  A[3] * B[0] + A[4] * B[3],
  A[3] * B[1] + A[4] * B[4],
  A[3] * B[2] + A[4] * B[5] + A[5],
];
export const rot = (a) => [
  Math.cos(a),
  -Math.sin(a),
  0,
  Math.sin(a),
  Math.cos(a),
  0,
];
export const trans = (x, y) => [1, 0, x, 0, 1, y];
export const apply = (M, p) => [
  M[0] * p[0] + M[1] * p[1] + M[2],
  M[3] * p[0] + M[4] * p[1] + M[5],
];
export const det = (M) => M[0] * M[4] - M[1] * M[3];

// The key points that place children inside a supertile.
const QUAD = [SPECTRE[3], SPECTRE[5], SPECTRE[7], SPECTRE[11]];

// Child types for each supertile type, in the 8 slots. null = empty slot.
export const RULES = {
  Gamma: ["Pi", "Delta", null, "Theta", "Sigma", "Xi", "Phi", "Gamma"],
  Delta: ["Xi", "Delta", "Xi", "Phi", "Sigma", "Pi", "Phi", "Gamma"],
  Theta: ["Psi", "Delta", "Pi", "Phi", "Sigma", "Pi", "Phi", "Gamma"],
  Lambda: ["Psi", "Delta", "Xi", "Phi", "Sigma", "Pi", "Phi", "Gamma"],
  Xi: ["Psi", "Delta", "Pi", "Phi", "Sigma", "Psi", "Phi", "Gamma"],
  Pi: ["Psi", "Delta", "Xi", "Phi", "Sigma", "Psi", "Phi", "Gamma"],
  Sigma: ["Xi", "Delta", "Xi", "Phi", "Sigma", "Pi", "Lambda", "Gamma"],
  Phi: ["Psi", "Delta", "Psi", "Phi", "Sigma", "Pi", "Phi", "Gamma"],
  Psi: ["Psi", "Delta", "Psi", "Phi", "Sigma", "Psi", "Phi", "Gamma"],
};

// Level 0: every type is one Spectre, except Gamma, the Mystic of two Spectres.
function base() {
  const sys = {};
  for (const l of LABELS) sys[l] = { quad: QUAD, kids: null, label: l };
  sys.Gamma = {
    quad: QUAD,
    label: "Gamma",
    kids: [
      { node: { kids: null }, T: IDENT },
      {
        node: { kids: null },
        T: mul(trans(SPECTRE[8][0], SPECTRE[8][1]), rot(Math.PI / 6)),
      },
    ],
  };
  return sys;
}

// One substitution step: build the next level from the current one.
function up(sys) {
  const quad = sys.Delta.quad;
  const R = [-1, 0, 0, 0, 1, 0];
  const steps = [
    [60, 3, 1],
    [0, 2, 0],
    [60, 3, 1],
    [60, 3, 1],
    [0, 2, 0],
    [60, 3, 1],
    [-120, 3, 3],
  ];
  const Ts = [IDENT];
  let ang = 0;
  let r = IDENT;
  let tq = quad.slice();
  for (const [a, from, to] of steps) {
    ang += a;
    if (a !== 0) {
      r = rot((ang * Math.PI) / 180);
      tq = quad.map((p) => apply(r, p));
    }
    const p = apply(Ts[Ts.length - 1], quad[from]);
    Ts.push(mul(trans(p[0] - tq[to][0], p[1] - tq[to][1]), r));
  }
  for (let i = 0; i < Ts.length; i++) Ts[i] = mul(R, Ts[i]);
  const superQuad = [
    apply(Ts[6], quad[2]),
    apply(Ts[5], quad[1]),
    apply(Ts[3], quad[2]),
    apply(Ts[0], quad[1]),
  ];
  const out = {};
  for (const l of LABELS) {
    const kids = [];
    RULES[l].forEach((c, i) => {
      if (c) kids.push({ node: sys[c], T: Ts[i] });
    });
    out[l] = { quad: superQuad, kids, label: l };
  }
  return out;
}

// All Spectres of a supertile of the given type and level, as affine maps from Tile(1,1).
// Each tile also gets the index of its level-1 and level-2 ancestor (g1, g2), the type of
// its level-1 ancestor (l1), and mystic = true for the two Spectres of a Mystic.
// The maps are normalised to determinant +1 (a global mirror when the level is odd).
export function tiles(level, type = "Delta") {
  let sys = base();
  for (let i = 0; i < level; i++) sys = up(sys);
  const out = [];
  const flip = level % 2 ? [-1, 0, 0, 0, 1, 0] : IDENT;
  let group = [0, 0];
  const walk = (node, M, depth, l1) => {
    if (!node.kids) {
      out.push({ M, g1: group[0], g2: group[1], l1, mystic: depth < 0 });
      return;
    }
    for (const k of node.kids) {
      // depth is the level of node; a child of a level-2 node is a level-1 supertile.
      if (depth === 3) group[1]++;
      if (depth === 2) group[0]++;
      walk(k.node, mul(M, k.T), depth - 1, depth === 1 ? node.label : l1);
    }
  };
  walk(sys[type], flip, level, level === 0 ? type : null);
  return out;
}

export const corners = (M) => SPECTRE.map((p) => apply(M, p));

// The middle of Tile(1,1) (mean of its corners).
export const CENTER = SPECTRE.reduce(
  (s, p) => [s[0] + p[0] / 14, s[1] + p[1] / 14],
  [0, 0],
);

// Tile data for the renderer: per tile the rotation (cos, sin), the shift (x, y), the
// rotation index k in 0..11 (steps of 30 degrees) and the group indices. Tiles whose
// middle is outside the box [x0, y0, x1, y1] (edge units, centred patch) are left out.
export function patch(level, box, type = "Delta") {
  const all = tiles(level, type);
  let cx = 0;
  let cy = 0;
  for (const { M } of all) {
    const c = apply(M, CENTER);
    cx += c[0];
    cy += c[1];
  }
  cx /= all.length;
  cy /= all.length;
  const out = [];
  for (const { M, g1, g2 } of all) {
    const c = apply(M, CENTER);
    const x = c[0] - cx;
    const y = c[1] - cy;
    if (box && (x < box[0] || x > box[2] || y < box[1] || y > box[3])) continue;
    const k =
      ((Math.round(Math.atan2(M[3], M[0]) / (Math.PI / 6)) % 12) + 12) % 12;
    out.push({ c: M[0], s: M[3], x: M[2] - cx, y: M[5] - cy, k, g1, g2 });
  }
  return out;
}

// The edge curve: offset along the left normal of an edge at parameter t in [0, 1].
// f(t) = a sin(2 pi t) + b sin(4 pi t) + c sin(6 pi t). Every term is odd about t = 1/2,
// so f(1 - t) = -f(t), which is the condition for a Spectre edge.
export const curve = (t, w) =>
  w[0] * Math.sin(2 * Math.PI * t) +
  w[1] * Math.sin(4 * Math.PI * t) +
  w[2] * Math.sin(6 * Math.PI * t);

// Spectre variants the morph visits. Each one is a non-zero curve, so no frame is Tile(1,1)
// (the straight shape that admits mirror tiles, like the hat and the turtle).
// The tests show that every weight set on the path keeps a margin of 2x or more to the
// first crossing of two edges.
export const VARIANTS = [
  [0.2, 0, 0],
  [0.07, 0.045, 0],
  [0.21, -0.05, 0],
  [0.09, 0.015, 0.015],
];

// Smoother step (zero speed and zero acceleration at both ends).
const ease = (x) => x * x * x * (x * (6 * x - 15) + 10);

// The curve weights at phase p (any real number; one unit = one full cycle through all
// variants). Neighbouring variants blend with a smooth step, so the speed is zero at each
// variant.
export function morph(p, variants = VARIANTS) {
  const n = variants.length;
  const k = progress(p, n);
  const i = Math.floor(k) % n;
  const j = (i + 1) % n;
  const u = k - Math.floor(k);
  return variants[i].map((v, q) => v + (variants[j][q] - v) * u);
}

// Eased position on the cycle, in [0, n): the integer part is the variant, the rest the
// eased blend to the next one. Its speed is zero at every variant.
export function progress(p, n = VARIANTS.length) {
  const x = (((p % 1) + 1) % 1) * n;
  const i = Math.floor(x);
  return (i % n) + ease(x - i);
}

// The slow pan, in edge units, as a closed loop driven by the eased progress, so the view
// also rests at every variant. a and b are the half sizes of the loop.
export function pan(p, a = 1.6, b = 1, n = VARIANTS.length) {
  const th = (2 * Math.PI * progress(p, n)) / n;
  return [a * (Math.cos(th) - 1), b * Math.sin(th)];
}

// The outline of one tile: n samples per edge (the corner first), in the order of the
// corners. Used by the tests and the static fallback.
export function outline(M, w, n = 8) {
  const P = corners(M);
  const flip = det(M) < 0 ? -1 : 1;
  const out = [];
  for (let i = 0; i < 14; i++) {
    const a = P[i];
    const b = P[(i + 1) % 14];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    // The normal is fixed in tile space; a mirror map flips it with the tile.
    const nx = -dy * flip;
    const ny = dx * flip;
    for (let j = 0; j < n; j++) {
      const t = j / n;
      const f = curve(t, w);
      out.push([a[0] + dx * t + nx * f, a[1] + dy * t + ny * f]);
    }
  }
  return out;
}
