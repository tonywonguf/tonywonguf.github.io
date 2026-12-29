// A gator that grades papers: it sits at a stump with a rubber stamp, and it lies back on its
// books when a script does the work. Picture only; papers.js holds the state.
import { at, grid, limb, line, outline, shine, put, rect, sprite, stamp, T } from "./pixel.js";

// The head from the side: two eyes on top, a long flat snout, a bump for the nose, a smile.
const HEAD = sprite(`
  ........bbbbb.........................
  ...bbb.bbbbbbb........................
  ..bbbbbbbbbbbbb.......................
  ..bbbbbbbbbbbbb.......................
  ..bbbbbbbbbbbbb................bbbb...
  .sbbbbbbbbbbbbbb..............bbbbbb..
  .ssbbbbbbbbbbbbbbbbbbbbbbbbbbbbbkkbbb.
  sssbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
  ssssbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
  sssssbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
  sssssskbbbbssssssssssssssssssssssssss.
  dssssskkbbkkkkkkkkkkkkkkkkkkkkkkkkkk..
  dsssssskkkklllkkllkkllkkllkkllkkllk...
  dssssssssllllkllllllllllllllllllll....
  .dssssssssbbsbbbsbbbsbbbsbbbsbbb......
  ..ddsssssssssssssssssssssss...........
  ....ddddssssss........................
`);
const EYES = [[8, 1, 5], [3, 2, 3]]; // near, far: x, y, width
export const STAMP = sprite(`
  ....kkkkk....
  ...kmllmmk...
  ...kmmmmmk...
  ...kmmmmmk...
  ....kmmmk....
  ....kmmmk....
  ....kmmmk....
  ..kkkmmmkkk..
  .kmmmmmmmmmk.
  .kmmmmmmmmmk.
  .k555555555k.
  .kkkkkkkkkkk.
`);
const COAT = [T.deep, T.shade, T.body];
const FAR = [T.deep, T.deep, T.shade];
const BELLY = [T.shade, T.light, T.light];

// The joints of each pose, from the point on the floor below the hip. tilt: how far the end of
// the snout is above the eyes, in cells for each cell of its length.
export const POSES = {
  wait: { hip: [0, -11], chest: [3, -28], head: [-9, -50], knee: [12, -8], foot: [17, -2], elbow: [13, -21], hand: [23, -28], tilt: 0 },
  look: { hip: [0, -11], chest: [4, -27], head: [-7, -49], knee: [12, -8], foot: [17, -2], elbow: [11, -19], hand: [17, -25], tilt: -0.22 },
  lift: { hip: [0, -11], chest: [2, -28], head: [-14, -47], knee: [12, -8], foot: [17, -2], elbow: [15, -28], hand: [26, -38], tilt: 0.3 },
  slam: { hip: [1, -11], chest: [7, -26], head: [-3, -48], knee: [12, -8], foot: [17, -2], elbow: [20, -20], hand: [32, -30], tilt: -0.1 },
  rest: { hip: [4, -9], chest: [-13, -20], head: [-34, -41], knee: [19, -23], foot: [31, -22], elbow: [-6, -13], hand: [2, -19], tilt: 0.12, lazy: 1 },
};
const JOINTS = ["hip", "chest", "head", "knee", "foot", "elbow", "hand"];
export function between(a, b, u) {
  const p = u < 0.5 ? { ...a } : { ...b };
  for (const j of JOINTS) p[j] = [0, 1].map((k) => a[j][k] + (b[j][k] - a[j][k]) * u);
  p.tilt = a.tilt + (b.tilt - a.tilt) * u;
  return p;
}

/** The row of a column of the head, in whole cells: the snout goes up or down in steps. */
const drop = (x, tilt) => -Math.round(Math.max(0, x - 12) * tilt);

function head(g, ax, ay, p, o) {
  for (let y = 0; y < HEAD.h; y++)
    for (let x = 0; x < HEAD.w; x++) {
      const t = HEAD.a[y * HEAD.w + x];
      if (t) put(g, ax + x, ay + y + drop(x, p.tilt), t);
    }
  for (const [ex, ey, w] of EYES) {
    const x = ax + ex, y = ay + ey;
    if (p.lazy || o.shut) { line(g, x, y + 2, x + w - 1, y + 2, T.ink); if (p.lazy) put(g, x + w - 1, y + 1, T.ink); continue; }
    rect(g, x, y, w, 4, T.light);
    // The pupil: it looks along the snout, or down at the sheet.
    rect(g, x + w - 2 - (p.tilt < -0.15 ? 1 : 0), y + (p.tilt < -0.15 ? 2 : 1), 2, 2, T.ink);
  }
}

/** The ridges of the back: small teeth along a line, from (x0, y0) to (x1, y1), that point to (nx, ny). */
function ridges(g, x0, y0, x1, y1, nx, ny, n) {
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 + ((y1 - y0) * i) / n);
    limb(g, x, y, 1.6, x + nx * 2.4, y + ny * 2.4, 0.5, [T.deep, T.shade]);
  }
}

const S = grid(130, 90), OX = 66, OY = 84;
/** x, y: the floor below the hip. o: { breath, shut, wag, held } */
export function paintGator(g, x, y, p, o) {
  S.a.fill(0);
  const P = (j, dx = 0, dy = 0) => [OX + p[j][0] + dx, OY + p[j][1] + dy];
  const b = o.breath;
  const [hx, hy] = P("hip"), [cx, cy] = P("chest", 0, b), [kx, ky] = P("knee"), [fx, fy] = P("foot");
  const [ax, ay] = P("head", 0, b).map(Math.round), flat = OY - 5;
  // The thick tail lies on the floor. Its end goes up and down.
  const tip = OY - 7 - o.wag * 4;
  ridges(S, hx - 12, flat - 7, hx - 29, flat - 2, -0.35, -1, 4);
  limb(S, hx - 4, hy + 4, 8, hx - 20, flat, 5, COAT, 0.8);
  limb(S, hx - 20, flat, 5, hx - 31, OY - 4, 3, COAT, 0.8);
  limb(S, hx - 31, OY - 4, 3, hx - 38, tip, 1.1, COAT, 0.8);
  // Far leg and far arm.
  if (p.lazy) {
    limb(S, hx, hy, 6, kx - 5, ky + 7, 4.4, FAR);
    limb(S, kx - 5, ky + 7, 4, fx - 4, fy - 4 - b, 3, FAR);
    rect(S, fx - 6, fy - 10 - b, 4, 7, T.deep);
  } else limb(S, cx + 5, cy + 5, 3.2, cx + 13, cy + 12, 2.4, FAR);
  // The ridges down the back, then the body with a light belly in bands.
  if (p.lazy) ridges(S, cx - 6, cy + 8, hx - 8, hy + 6, -0.6, 1, 3);
  else ridges(S, cx - 9, cy - 9, hx - 11, hy - 3, -1, -0.25, 5);
  limb(S, hx, hy, 11.4, cx, cy + 3, 8.8, COAT, 0.8);
  const [b0, b1] = p.lazy ? [[hx - 1, hy - 5, 5.4], [cx + 5, cy - 2, 4.4]] : [[hx + 5, hy - 1, 5.8], [cx + 4, cy + 1, 4.6]];
  limb(S, ...b0, ...b1, BELLY);
  for (let i = 0; i < 5; i++) {
    const u = (i + 0.5) / 5, X = b0[0] + (b1[0] - b0[0]) * u, Y = b0[1] + (b1[1] - b0[1]) * u;
    for (let k = -5; k <= 5; k++) {
      const [q, r] = p.lazy ? [X + k * 0.3, Y + k] : [X + k, Y];
      if (at(S, Math.round(q), Math.round(r)) === T.light) put(S, q, r, T.shade);
    }
  }
  // The neck goes up behind the jaw.
  limb(S, cx - 1, cy, 8, ax + 8, ay + 11, 6.4, COAT, 0.8);
  // Near leg.
  limb(S, hx + 2, hy + 3, 7, kx, ky, 5.4, COAT, 0.8);
  limb(S, kx, ky, 4.8, fx - 2, fy, 3, COAT, 0.8);
  if (p.lazy) {
    // The sole of the foot, toes up.
    rect(S, fx - 3, fy - 9, 5, 11, T.shade);
    rect(S, fx - 2, fy - 7, 3, 7, T.light);
    for (const k of [0, 2, 4]) put(S, fx - 3 + k, fy - 10, T.light);
  } else {
    limb(S, fx - 4, fy, 2.6, fx + 5, fy + 0.5, 2, [T.deep, T.shade, T.shade]);
    for (const k of [1, 4, 7]) put(S, fx + k, fy + 2, T.light);
  }
  head(S, ax, ay, p, o);
  // Near arm, and the stamp in the hand.
  const [ex, ey] = P("elbow", 0, b), [wx, wy] = P("hand", 0, p.lazy ? b : 0);
  limb(S, cx + 3, cy + 4, 4, ex, ey, 3.2, COAT, 0.8);
  limb(S, ex, ey, 3, wx, wy, 2.4, COAT, 0.8);
  if (o.held) {
    stamp(S, STAMP, wx - 4, wy - 4);
    limb(S, wx - 2, wy + 1, 2.4, wx + 3, wy + 1, 1.8, [T.deep, T.shade, T.body]);
  }
  outline(shine(S));
  stamp(g, S, x - OX, y - OY);
}
