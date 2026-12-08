// The still frame on the CPU: the same picture as one frame of the WebGL field, for reduced
// motion and for software GL. Runs in the field worker.

import { buildGraph, largestComponent, tileCenter } from "./graph.js";
import { outline } from "./template.js";
import { Snake } from "./snake.js";
import {
  inBox,
  toUnits,
  zones,
  zoneStrength,
  quilt,
  shade,
  MIN_REGION,
} from "./fieldlayout.js";

const GRID = 4; // edge units per grid cell

function pointIn(poly, x, y) {
  let c = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const yi = poly[i + 1];
    const yj = poly[j + 1];
    if (
      yi > y !== yj > y &&
      x < ((poly[j] - poly[i]) * (y - yi)) / (yj - yi) + poly[i]
    )
      c = !c;
  }
  return c;
}

/** Tile outlines in units (curved edges), as flat arrays. */
export function tilePolys(tiles) {
  const base = outline();
  return tiles.map((t) => {
    const p = new Float64Array(base.length * 2);
    base.forEach(([x, y], i) => {
      p[i * 2] = t.c * x - t.s * y + t.x;
      p[i * 2 + 1] = t.s * x + t.c * y + t.y;
    });
    return p;
  });
}

/** Tile id per canvas pixel (-1 = none). */
export function idMap(L, polys) {
  const grid = new Map();
  polys.forEach((p, k) => {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) {
      x0 = Math.min(x0, p[i]);
      x1 = Math.max(x1, p[i]);
      y0 = Math.min(y0, p[i + 1]);
      y1 = Math.max(y1, p[i + 1]);
    }
    for (let gx = Math.floor(x0 / GRID); gx <= Math.floor(x1 / GRID); gx++)
      for (let gy = Math.floor(y0 / GRID); gy <= Math.floor(y1 / GRID); gy++) {
        const key = gx * 100003 + gy;
        const list = grid.get(key);
        if (list) list.push(k);
        else grid.set(key, [k]);
      }
  });
  const ids = new Int32Array(L.cw * L.ch).fill(-1);
  for (let py = 0; py < L.ch; py++)
    for (let px = 0; px < L.cw; px++) {
      const [ux, uy] = toUnits(L, [(px + 0.5) * L.cell, (py + 0.5) * L.cell]);
      const list = grid.get(
        Math.floor(ux / GRID) * 100003 + Math.floor(uy / GRID),
      );
      if (!list) continue;
      for (const k of list) {
        if (pointIn(polys[k], ux, uy)) {
          ids[py * L.cw + px] = k;
          break;
        }
      }
    }
  return ids;
}

/** Play the game for some moves in the snake box; returns per-tile body, head and food. */
export function playStill(L, tiles, adj, steps = 140, seed = 7) {
  const N = tiles.length;
  const centers = tiles.map(tileCenter);
  const region = largestComponent(adj ?? buildGraph(tiles).adj, (i) =>
    inBox(L, centers[i]),
  );
  const body = new Float32Array(N);
  const head = new Float32Array(N);
  const food = new Float32Array(N);
  if (region.nodes.length < MIN_REGION) return { body, head, food, steps: 0 };
  let s;
  try {
    s = new Snake(region.adj, {
      seed,
      startLen: L.phone ? 4 : 5,
      maxLen: Math.max(6, Math.min(14, Math.floor(region.nodes.length * 0.3))),
      growAt: 5,
    });
  } catch {
    return { body, head, food, steps: 0 }; // no room for a safe start
  }
  for (let i = 0; i < steps; i++) s.step();
  const len = s.body.length;
  s.body.forEach((l, i) => (body[region.nodes[l]] = 1 - (0.5 * i) / len));
  head[region.nodes[s.head]] = 1;
  if (s.food >= 0) food[region.nodes[s.food]] = 1;
  return { body, head, food, steps: s.steps };
}

/** The mask: one shade() code per canvas pixel (0 off, 1..100 accent alpha, 101 signal). */
export function stillMask(L, ids, body, head, food) {
  const mask = new Uint8Array(L.cw * L.ch);
  const Z = zones(L, 0);
  const st = { b: 0, h: 0, g: 0, f: 0 };
  for (let py = 0; py < L.ch; py++)
    for (let px = 0; px < L.cw; px++) {
      const i = py * L.cw + px;
      const k = ids[i];
      if (k < 0) continue;
      const right = px + 1 < L.cw ? ids[i + 1] : k;
      const below = py + 1 < L.ch ? ids[i + L.cw] : k;
      const edge = right !== k || below !== k;
      const gap =
        edge || (px > 0 && ids[i - 1] !== k) || (py > 0 && ids[i - L.cw] !== k);
      st.b = body[k];
      st.h = head[k];
      st.f = food[k];
      // An outline pixel belongs to every tile that meets there.
      if (edge)
        for (const n of [right, below])
          if (n >= 0) {
            st.b = Math.max(st.b, body[n]);
            st.h = Math.max(st.h, head[n]);
            st.f = Math.max(st.f, food[n]);
          }
      mask[i] = shade(px, py, edge, st, quilt(k), zoneStrength(Z, px, py), gap);
    }
  return mask;
}
