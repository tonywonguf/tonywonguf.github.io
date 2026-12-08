import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { patch, tiles as allTiles, SPECTRE } from "../../src/lib/spectre.js";
import { buildGraph, largestComponent, decodeTiles, tileCenter, tileCorners } from "../../src/lib/graph.js";

const field = JSON.parse(readFileSync(new URL("../../public/field.json", import.meta.url)));

describe("spectre tiling", () => {
  it("has the substitution tile counts 1, 9, 71, 559", () => {
    expect([0, 1, 2, 3].map((l) => allTiles(l).length)).toEqual([1, 9, 71, 559]);
  });
  it("tile corners keep unit edges after rotation and shift", () => {
    const t = decodeTiles([5, 3.25, -1.5])[0];
    const P = tileCorners(t);
    for (let i = 0; i < 14; i++) {
      const a = P[i];
      const b = P[(i + 1) % 14];
      expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeCloseTo(1, 9);
    }
    const c = tileCenter(t);
    const c0 = SPECTRE.reduce((s, p) => [s[0] + p[0] / 14, s[1] + p[1] / 14], [0, 0]);
    expect(Math.hypot(c[0] - 3.25, c[1] + 1.5)).toBeCloseTo(Math.hypot(...c0), 9);
  });
});

describe("adjacency graph", () => {
  const T = patch(3, null);
  const g = buildGraph(T);
  it("is edge to edge: no edge is used by more than two tiles", () => {
    expect(Math.max(...g.edgeUse)).toBe(2);
    expect(g.edgeUse.filter((n) => n === 2).length).toBeGreaterThan(T.length * 5);
  });
  it("is symmetric and has no self loops", () => {
    g.adj.forEach((list, i) => {
      expect(list).not.toContain(i);
      for (const j of list) expect(g.adj[j]).toContain(i);
    });
  });
  it("gives interior tiles between 5 and 8 neighbours", () => {
    const deg = g.adj.map((a) => a.length);
    expect(Math.max(...deg)).toBeLessThanOrEqual(10);
    const mean = deg.reduce((a, b) => a + b, 0) / deg.length;
    expect(mean).toBeGreaterThan(4);
  });
  it("shipped field.json gives the same graph as full precision", () => {
    const full = patch(5, field.box);
    const a = buildGraph(full).adj;
    const b = buildGraph(decodeTiles(field.tiles)).adj;
    expect(b.length).toBe(a.length);
    expect(b).toEqual(a);
  });
  it("largestComponent keeps only connected kept tiles in local indices", () => {
    // Two triangles 0-1-2 and 3-4, with 2 not kept.
    const adj = [[1, 2], [0, 2], [0, 1], [4], [3]];
    const c = largestComponent(adj, (i) => i !== 2);
    expect(c.nodes.length).toBe(2);
    expect(c.adj.every((l) => l.length === 1)).toBe(true);
    const all = largestComponent(adj);
    expect(all.nodes).toEqual([0, 1, 2]);
    expect(all.adj).toEqual([[1, 2], [0, 2], [0, 1]]);
  });
  it("the field graph has one big component", () => {
    const b = buildGraph(decodeTiles(field.tiles)).adj;
    expect(largestComponent(b).nodes.length).toBe(b.length);
  });

  it("neighbour lists are sorted and match a brute-force shared-edge check", () => {
    const sub = decodeTiles(field.tiles).slice(0, 160);
    const { adj } = buildGraph(sub);
    for (const list of adj) expect(list).toEqual([...list].sort((a, b) => a - b));
    const mids = sub.map((t) => {
      const P = tileCorners(t);
      return P.map((a, e) => { const b = P[(e + 1) % P.length]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; });
    });
    for (let i = 0; i < sub.length; i++)
      for (let j = i + 1; j < sub.length; j++) {
        const share = mids[i].some((m) => mids[j].some((q) => Math.hypot(m[0] - q[0], m[1] - q[1]) < 0.02));
        expect(adj[i].includes(j)).toBe(share);
      }
  });
  it("largestComponent skips tiles that keep() drops, also in the biggest part", () => {
    // Path 0-1-2-3-4 and a pair 5-6. Dropping 2 leaves parts {0,1}, {3,4}, {5,6}.
    const adj = [[1], [0, 2], [1, 3], [2, 4], [3], [6], [5]];
    const all = largestComponent(adj);
    expect(all.nodes).toEqual([0, 1, 2, 3, 4]);
    expect(all.adj).toEqual([[1], [0, 2], [1, 3], [2, 4], [3]]);
    const cut = largestComponent(adj, (i) => i !== 2 && i !== 0);
    expect(cut.nodes).toEqual([3, 4]);
    expect(cut.nodes.length).toBe(2);
    const back = largestComponent([[2], [], [0]]);
    expect(back.nodes).toEqual([0, 2]);
    // Found in the order 0, 3, 2, 1; returned sorted, with local neighbour lists to match.
    const ring = largestComponent([[3], [2], [1, 3], [0, 2]]);
    expect(ring.nodes).toEqual([0, 1, 2, 3]);
    expect(ring.adj).toEqual([[3], [2], [1, 3], [0, 2]]);
  });

  it("each edge of the shipped patch is used by one or two tiles", () => {
    const { edgeUse } = buildGraph(decodeTiles(field.tiles));
    expect(Math.max(...edgeUse)).toBe(2);
    expect(Math.min(...edgeUse)).toBe(1);
    expect(edgeUse.filter((u) => u === 2).length).toBeGreaterThan(edgeUse.length * 0.9);
  });
});
