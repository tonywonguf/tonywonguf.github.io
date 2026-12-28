// The river in cells, for a wide and a narrow page. On a phone it turns back on itself.
export const FISH = 2000;
export const CATCH = 20;
export const STICKS = 24;

export const RIVER = {
  wide: {
    w: 460, h: 226, dir: 1,
    pool: { x0: 0, x1: 227, top: 82, floor: 196 },
    lip: [227, 236], perch: [186, 60], branch: 238,
    fall: [235, 249], up: 146, down: 172, bed: 202,
    river: [236, 416], dam: 362, start: 274, test: 318,
    last: [416, 436], sticks: [257, 108, 4], fade: 14,
  },
  narrow: {
    w: 216, h: 490, dir: -1,
    pool: { x0: 0, x1: 172, top: 88, floor: 202 },
    lip: [172, 179], perch: [146, 66], branch: 216,
    fall: [179, 193], up: 398, down: 422, bed: 450,
    river: [34, 193], dam: 82, start: 160, test: 128,
    last: [16, 34], sticks: [170, 343, -5], fade: 0,
  },
};
/** The floor of the pool and the bed of the lower river at x. */
export const poolFloor = (L, x) => {
  const { x0, x1, floor } = L.pool;
  const u = (x - x0) / (x1 - x0);
  return Math.round(floor - 5 + Math.sin(x / 19) * 2.5 + Math.sin(x / 7) - Math.max(0, u - 0.88) * 300 - Math.max(0, u - 0.95) * 900);
};
export const bedAt = (L, x) => {
  const end = L.dir > 0 ? L.river[1] - x : x - L.river[0];
  return Math.round(L.bed + Math.sin(x / 17) * 2 + Math.sin(x / 6) * 0.8 - Math.max(0, 1 - end / 26) * (L.bed - L.down - 4));
};
