// An otter that grades papers: it sits at a stump with a rubber stamp, and it lies back on its
// books when a script does the work. Picture only; papers.js holds the state.
import { grid, limb, outline, shine, put, rect, sprite, stamp, T } from "./pixel.js";

const HEAD = sprite(`
  ......sssssss.......
  ....sssbbbbsssss....
  ..sssbbbbbbbbssssd..
  .sddsbbbbbbbbbbsssd.
  .sdddsbbbbbbkkbbbskk
  .ssddsbbbbbbkkbbbkkk
  .sssssbbbbbbbbblllkk
  .ssssbbbbbblllllllk.
  .dssssbbbblllllllll.
  .ddssssbblllllkkkl..
  ..ddsssssllllllll...
  ...ddsssslllllll....
  .....dddsslll.......
`);
const HEAD_FRONT = sprite(
  `
  .....ssssss
  .ddssssbbbb
  dddssbbbbbb
  ddssbbbbbbb
  .ssbbbbbbbb
  .sbbbkkbbbb
  .sbbbkkbbkk
  .sbbbbbllkk
  .ssbblllllk
  .dssblllllk
  ..dsslllkkl
  ...dsslllll
  ....ddsllll
  `,
  { mirror: true },
);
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

// The joints of each pose, from the point on the floor below the hip.
export const POSES = {
  wait: { hip: [0, -11], chest: [6, -29], head: [-3, -48], knee: [12, -9], foot: [18, -2], elbow: [15, -23], hand: [25, -34], front: 1 },
  look: { hip: [0, -11], chest: [8, -28], head: [2, -44], knee: [12, -9], foot: [18, -2], elbow: [14, -21], hand: [23, -36] },
  lift: { hip: [0, -11], chest: [4, -30], head: [-3, -48], knee: [12, -9], foot: [18, -2], elbow: [16, -37], hand: [24, -51] },
  slam: { hip: [1, -11], chest: [11, -26], head: [5, -40], knee: [12, -9], foot: [18, -2], elbow: [21, -22], hand: [32, -31] },
  rest: { hip: [4, -9], chest: [-13, -21], head: [-31, -43], knee: [19, -25], foot: [31, -24], elbow: [-8, -13], hand: [1, -20], lazy: 1 },
};
const JOINTS = ["hip", "chest", "head", "knee", "foot", "elbow", "hand"];
export function between(a, b, u) {
  const p = u < 0.5 ? { ...a } : { ...b };
  for (const j of JOINTS) p[j] = [0, 1].map((k) => a[j][k] + (b[j][k] - a[j][k]) * u);
  return p;
}

const S = grid(120, 84), OX = 56, OY = 78;
/** x, y: the floor below the hip. o: { breath, shut, wag, held } */
export function paintOtter(g, x, y, p, o) {
  S.a.fill(0);
  const P = (j, dx = 0, dy = 0) => [OX + p[j][0] + dx, OY + p[j][1] + dy];
  const b = o.breath;
  const [hx, hy] = P("hip"), [cx, cy] = P("chest", 0, b), [kx, ky] = P("knee"), [fx, fy] = P("foot");
  // The tail lies on the floor and its end moves.
  limb(S, hx - 4, hy + 5, 5, hx - 17, OY - 4, 3.4, FAR);
  limb(S, hx - 17, OY - 4, 3.4, hx - 28, OY - 4 - o.wag * 3, 1.6, FAR);
  // Far leg and far arm.
  if (p.lazy) {
    limb(S, hx, hy, 6, kx - 5, ky + 7, 4, FAR);
    limb(S, kx - 5, ky + 7, 3.6, fx - 4, fy - 4 - b, 2.6, FAR);
    rect(S, fx - 6, fy - 10 - b, 4, 7, T.deep);
  } else limb(S, cx + 3, cy + 5, 3.6, cx + 13, cy + 15, 2.6, FAR);
  // The long body with a light belly.
  limb(S, hx, hy, 11, cx, cy + 3, 8.4, COAT, 0.8);
  if (p.lazy) limb(S, hx - 1, hy - 5, 5, cx + 5, cy - 2, 4, [T.shade, T.light, T.light]);
  else limb(S, hx + 5, hy - 1, 5, cx + 4, cy + 3, 4, [T.shade, T.light, T.light]);
  limb(S, cx, cy, 7.6, cx + (p.lazy ? -7 : 1), cy - 9, 6.6, COAT, 0.8);
  // Near leg.
  limb(S, hx + 2, hy + 3, 7, kx, ky, 5, COAT, 0.8);
  limb(S, kx, ky, 4.4, fx - 2, fy, 2.6, COAT, 0.8);
  if (p.lazy) {
    // The sole of the foot, toes up.
    rect(S, fx - 3, fy - 9, 5, 11, T.shade);
    rect(S, fx - 2, fy - 7, 3, 7, T.light);
    for (const k of [0, 2, 4]) put(S, fx - 3 + k, fy - 10, T.shade);
  } else limb(S, fx - 4, fy, 2.4, fx + 5, fy + 0.5, 2, [T.deep, T.shade, T.shade]);
  const [ax, ay] = P("head", 0, b);
  if (p.front) {
    stamp(S, HEAD_FRONT, ax, ay);
    if (o.shut) for (const e of [5, 14]) { rect(S, ax + e, ay + 5, 2, 1, T.body); rect(S, ax + e, ay + 6, 2, 1, T.ink); }
  } else {
    stamp(S, HEAD, ax, ay);
    if (p.lazy || o.shut) {
      rect(S, ax + 12, ay + 4, 2, 2, T.body);
      rect(S, ax + 11, ay + 5, 4, 1, T.ink);
      if (p.lazy) { put(S, ax + 10, ay + 6, T.ink); put(S, ax + 15, ay + 6, T.ink); }
    }
  }
  // Near arm, and the stamp in the hand.
  const [ex, ey] = P("elbow", 0, b), [wx, wy] = P("hand", 0, p.lazy ? b : 0);
  limb(S, cx + (p.lazy ? 1 : 2), cy + 3, 4.4, ex, ey, 3.4, COAT, 0.8);
  limb(S, ex, ey, 3.2, wx, wy, 2.5, COAT, 0.8);
  if (o.held) {
    stamp(S, STAMP, wx - 4, wy - 4);
    limb(S, wx - 2, wy + 1, 2.4, wx + 3, wy + 1, 1.8, [T.deep, T.shade, T.body]);
  }
  outline(shine(S));
  stamp(g, S, x - OX, y - OY);
}
