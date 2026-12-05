// Geometry helpers for the tests (not shipped).
export const area = (P) => {
  let a = 0;
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
};
export const inside = (p, P) => {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, yi] = P[i], [xj, yj] = P[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
// Proper crossing of segments ab and cd (shared end points do not count).
export const cross = (a, b, c, d, eps = 1e-9) => {
  const o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b);
  return ((o1 > eps && o2 < -eps) || (o1 < -eps && o2 > eps)) && ((o3 > eps && o4 < -eps) || (o3 < -eps && o4 > eps));
};
// All segments of all polylines (closed); returns the count of proper crossings.
export function crossings(polys, cell = 1) {
  const segs = [];
  polys.forEach((P, pi) => {
    for (let i = 0; i < P.length; i++) segs.push([P[i], P[(i + 1) % P.length], pi, i]);
  });
  const grid = new Map();
  segs.forEach((s, k) => {
    const x0 = Math.floor(Math.min(s[0][0], s[1][0]) / cell), x1 = Math.floor(Math.max(s[0][0], s[1][0]) / cell);
    const y0 = Math.floor(Math.min(s[0][1], s[1][1]) / cell), y1 = Math.floor(Math.max(s[0][1], s[1][1]) / cell);
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) {
        const key = x + "," + y;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(k);
      }
  });
  const seen = new Set();
  let n = 0;
  for (const list of grid.values())
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const key = a < b ? a * 1e7 + b : b * 1e7 + a;
        if (seen.has(key)) continue;
        seen.add(key);
        if (cross(segs[a][0], segs[a][1], segs[b][0], segs[b][1])) n++;
      }
  return n;
}
// Count, for each grid point in the box, how many polygons hold it.
export function cover(polys, box, step) {
  const idx = new Map();
  const cell = 5;
  polys.forEach((P, k) => {
    const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
    for (let x = Math.floor(Math.min(...xs) / cell); x <= Math.floor(Math.max(...xs) / cell); x++)
      for (let y = Math.floor(Math.min(...ys) / cell); y <= Math.floor(Math.max(...ys) / cell); y++) {
        const key = x + "," + y;
        if (!idx.has(key)) idx.set(key, []);
        idx.get(key).push(k);
      }
  });
  const hist = {};
  for (let x = box[0]; x <= box[2]; x += step)
    for (let y = box[1]; y <= box[3]; y += step) {
      const list = idx.get(Math.floor(x / cell) + "," + Math.floor(y / cell)) || [];
      let n = 0;
      for (const k of list) if (inside([x, y], polys[k])) n++;
      hist[n] = (hist[n] || 0) + 1;
    }
  return hist;
}
