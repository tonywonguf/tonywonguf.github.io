// Adjacency graph of a Spectre patch.
// Two tiles are neighbours when they share a unit edge. The Spectre tiling is edge to edge,
// so a shared edge has the same two end points in both tiles (in opposite order).

import { SPECTRE } from "./spectre.js";

// Distinct edge midpoints are at least 0.25 units apart. Midpoints closer than 0.05 are
// the same edge. A grid of 0.2 cells finds them without rounding at cell borders, so the
// 0.001 rounding of shipped tile positions does not split an edge.
const CELL = 0.2;
const SAME = 0.05;

/** Corners of one tile from its rotation (c, s) and shift (x, y). */
export function tileCorners(t) {
  return SPECTRE.map(([px, py]) => [
    t.c * px - t.s * py + t.x,
    t.s * px + t.c * py + t.y,
  ]);
}

/** Middle of one tile (mean of its 14 corners). */
export function tileCenter(t) {
  const P = tileCorners(t);
  let x = 0;
  let y = 0;
  for (const p of P) {
    x += p[0];
    y += p[1];
  }
  return [x / P.length, y / P.length];
}

/**
 * Build the neighbour lists. Returns { adj, edgeUse } where adj[i] is a sorted array of
 * tile indices and edgeUse counts how many tiles use each edge (1 or 2 in a valid patch).
 */
export function buildGraph(tiles) {
  const grid = new Map();
  const mids = [];
  const users = [];
  const find = (x, y) => {
    const gx = Math.floor(x / CELL);
    const gy = Math.floor(y / CELL);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const cell = grid.get(`${gx + dx},${gy + dy}`);
        if (!cell) continue;
        for (const id of cell) {
          const m = mids[id];
          if (Math.abs(m[0] - x) < SAME && Math.abs(m[1] - y) < SAME) return id;
        }
      }
    const id = mids.length;
    mids.push([x, y]);
    users.push([]);
    const k = `${gx},${gy}`;
    const cell = grid.get(k);
    if (cell) cell.push(id);
    else grid.set(k, [id]);
    return id;
  };
  tiles.forEach((t, i) => {
    const P = tileCorners(t);
    for (let e = 0; e < P.length; e++) {
      const a = P[e];
      const b = P[(e + 1) % P.length];
      users[find((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)].push(i);
    }
  });
  const sets = tiles.map(() => new Set());
  const edgeUse = [];
  for (const list of users) {
    edgeUse.push(list.length);
    if (list.length === 2 && list[0] !== list[1]) {
      sets[list[0]].add(list[1]);
      sets[list[1]].add(list[0]);
    }
  }
  return { adj: sets.map((s) => [...s].sort((a, b) => a - b)), edgeUse };
}

/**
 * The induced subgraph on the tiles where keep(i) is true, reduced to its largest
 * connected component. Returns { nodes, adj } with adj in local indices; nodes maps a
 * local index to the original tile index.
 */
export function largestComponent(adj, keep = () => true) {
  const n = adj.length;
  const seen = new Int32Array(n).fill(-1);
  let best = [];
  for (let s = 0; s < n; s++) {
    if (seen[s] !== -1 || !keep(s)) continue;
    const comp = [s];
    seen[s] = s;
    for (let q = 0; q < comp.length; q++) {
      for (const v of adj[comp[q]]) {
        if (seen[v] === -1 && keep(v)) {
          seen[v] = s;
          comp.push(v);
        }
      }
    }
    if (comp.length > best.length) best = comp;
  }
  best.sort((a, b) => a - b);
  const local = new Map(best.map((g, i) => [g, i]));
  return {
    nodes: best,
    adj: best.map((g) =>
      adj[g].filter((v) => local.has(v)).map((v) => local.get(v)),
    ),
  };
}

/** Tiles from the flat list of public/field.json: [k, x, y, k, x, y, ...]. */
export function decodeTiles(flat) {
  const out = [];
  for (let i = 0; i + 2 < flat.length; i += 3) {
    const k = flat[i];
    const a = (k * Math.PI) / 6;
    out.push({ k, c: Math.cos(a), s: Math.sin(a), x: flat[i + 1], y: flat[i + 2] });
  }
  return out;
}
