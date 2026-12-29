import { describe, it, expect } from "vitest";
import { patch } from "../../src/lib/spectre.js";
import { buildGraph, largestComponent, tileCenter } from "../../src/lib/graph.js";
import { Snake, rng } from "../../src/lib/snake.js";

const tiles = patch(5, [-92, -58, 92, 100]);
const full = buildGraph(tiles).adj;
// The hero region the site uses: a box of about 60 x 40 units.
const region = largestComponent(full, (i) => {
  const [x, y] = tileCenter(tiles[i]);
  return x > -10 && x < 50 && y > -20 && y < 20;
});

function check(s) {
  const seen = new Set(s.body);
  expect(seen.size).toBe(s.body.length); // no self collision
  for (let i = 1; i < s.body.length; i++) expect(s.adj[s.body[i - 1]]).toContain(s.body[i]);
  expect(s.reachesTail(s.body)).toBe(true);
  if (s.food >= 0) expect(seen.has(s.food)).toBe(false);
  let occ = 0;
  for (const v of s.occ) occ += v;
  expect(occ).toBe(s.body.length);
}

describe("snake engine", () => {
  it("region is big enough", () => {
    expect(region.nodes.length).toBeGreaterThan(150);
  });

  it("never dies over 100,000 steps on the Spectre graph", () => {
    const s = new Snake(region.adj, { seed: 7, startLen: 4, maxLen: 60, growAt: 4 });
    let ate = 0;
    let maxLen = 0;
    let shrank = false;
    let prevLen = s.body.length;
    for (let i = 0; i < 100000; i++) {
      const r = s.step();
      if (r.ate) ate++;
      maxLen = Math.max(maxLen, s.body.length);
      if (s.body.length < prevLen) shrank = true;
      prevLen = s.body.length;
      // Full checks are slow; check every step cheaply, deep every 97 steps.
      expect(s.adj[s.body[1]]).toContain(s.body[0]);
      if (i % 97 === 0) check(s);
    }
    check(s);
    expect(s.steps).toBe(100000);
    expect(ate).toBeGreaterThan(1000); // it plays well, not only safely
    expect(maxLen).toBe(60);
    expect(shrank).toBe(true);
  }, 120000);

  it("is safe with a long snake on a small graph (stress)", () => {
    const small = largestComponent(full, (i) => {
      const [x, y] = tileCenter(tiles[i]);
      return x > 0 && x < 14 && y > 0 && y < 12;
    });
    const s = new Snake(small.adj, { seed: 3, startLen: 3, maxLen: small.adj.length, growAt: 1000 });
    for (let i = 0; i < 20000; i++) {
      s.step();
      check(s);
    }
    expect(s.body.length).toBeGreaterThan(small.adj.length * 0.4);
  }, 60000);

  it("every safe move keeps the invariant and a safe move always exists", () => {
    const s = new Snake(region.adj, { seed: 11, maxLen: 80 });
    for (let i = 0; i < 3000; i++) {
      const moves = s.safeMoves();
      expect(moves.length).toBeGreaterThan(0);
      for (const m of moves) {
        const nb = m.grow ? [m.to, ...s.body] : [m.to, ...s.body.slice(0, -1)];
        expect(new Set(nb).size).toBe(nb.length);
        expect(s.reachesTail(nb)).toBe(true);
      }
      s.step();
    }
  });

  it("goes straight for reachable food on a path graph", () => {
    // Path 0-1-2-...-9, snake 2,1,0 (head 2), food at 6.
    const adj = Array.from({ length: 10 }, (_, i) => [i - 1, i + 1].filter((j) => j >= 0 && j < 10));
    const ring = Array.from({ length: 12 }, (_, i) => [(i + 11) % 12, (i + 1) % 12]);
    const s = new Snake(ring, { seed: 1, startLen: 3, maxLen: 6 });
    s.body.forEach((v) => (s.occ[v] = 0));
    s.body = [2, 1, 0];
    s.body.forEach((v) => (s.occ[v] = 1));
    s.food = 6;
    const path = [];
    for (let i = 0; i < 4; i++) path.push(s.step().to);
    expect(path).toEqual([3, 4, 5, 6]);
    expect(s.body.length).toBe(4); // grew once
    expect(adj.length).toBe(10);
  });

  it("eats without growing when growth would trap it", () => {
    // Ring of 6: snake fills 5 tiles, food on the last free tile. Growing to 6 would leave
    // the head next to the tail (safe), so use maxLen to block growth instead.
    const ring = Array.from({ length: 6 }, (_, i) => [(i + 5) % 6, (i + 1) % 6]);
    const s = new Snake(ring, { seed: 2, startLen: 3, maxLen: 4 });
    s.body.forEach((v) => (s.occ[v] = 0));
    s.body = [3, 2, 1, 0];
    s.body.forEach((v) => (s.occ[v] = 1));
    s.food = 4;
    const r = s.step();
    expect(r.to).toBe(4);
    expect(r.ate).toBe(true);
    expect(r.grow).toBe(false);
    expect(s.body).toEqual([4, 3, 2, 1]);
  });

  it("refuses growth that breaks the invariant", () => {
    // A ring 0-1-2-3 plus a dead-end 4 off tile 2: growing into 4 traps the head.
    const adj = [[1, 3], [0, 2], [1, 3, 4], [2, 0], [2]];
    const s = new Snake(adj, { seed: 5, startLen: 3, maxLen: 10 });
    s.body.forEach((v) => (s.occ[v] = 0));
    s.body = [2, 1, 0];
    s.body.forEach((v) => (s.occ[v] = 1));
    s.food = 4;
    const moves = s.safeMoves();
    expect(moves.find((m) => m.to === 4 && m.grow)).toBeUndefined();
  });

  it("rng is deterministic per seed and in [0, 1)", () => {
    const a = rng(42);
    const b = rng(42);
    const c = rng(43);
    const xs = Array.from({ length: 1000 }, a);
    expect(Array.from({ length: 1000 }, b)).toEqual(xs);
    expect(c()).not.toBe(xs[0]);
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(new Set(xs).size).toBeGreaterThan(990);
  });

  it("food spawns only on free tiles and follows the weight", () => {
    const s = new Snake(region.adj, { seed: 9, weight: (i) => (i === 5 ? 1 : 0) });
    if (!s.occ[5]) expect(s.food).toBe(5);
    const z = new Snake(region.adj, { seed: 9, weight: () => 0 });
    expect(z.food).toBe(-1);
    expect(() => new Snake([])).toThrow();
  });

  it("rng matches the mulberry32 reference values", () => {
    const r = rng(1);
    expect([r(), r(), r()]).toEqual([0.6270739405881613, 0.002735721180215478, 0.5274470399599522]);
  });

  it("keeps the given options, zero values included", () => {
    expect(new Snake(region.adj, { seed: 0 }).body).toEqual(new Snake(region.adj, { seed: 0 }).body);
    expect(new Snake(region.adj, { seed: 0 }).body).not.toEqual(new Snake(region.adj, { seed: 1 }).body);
    expect(new Snake(region.adj, { growAt: 0 }).growAt).toBe(0);
    expect(new Snake(region.adj, { startLen: 5, maxLen: 0 }).maxLen).toBe(5);
    expect(new Snake(region.adj, { startLen: 1 }).startLen).toBe(3);
    expect(new Snake(region.adj, { startLen: 0 }).startLen).toBe(3);
    expect(new Snake(region.adj).maxLen).toBe(40);
    expect(new Snake([[1, 4], [0, 2], [1, 3], [2, 4], [3, 0]], { startLen: 3, maxLen: 40 }).maxLen).toBe(3);
  });

  it("start bodies vary with the seed: start tile and turns", () => {
    const bodies = Array.from({ length: 40 }, (_, k) => new Snake(region.adj, { seed: k + 1, startLen: 6 }).body);
    expect(new Set(bodies.map((b) => b[0])).size).toBeGreaterThan(30);
    // Not always the first free neighbour.
    const firstPick = bodies.filter((b) => {
      const used = new Set([b[0]]);
      return region.adj[b[0]].filter((v) => !used.has(v))[0] === b[1];
    }).length;
    expect(firstPick).toBeLessThan(35);
    expect(firstPick).toBeGreaterThan(0);
  });

  it("with far = 1, food is spread evenly over the free tiles", () => {
    const ring = Array.from({ length: 8 }, (_, i) => [(i + 7) % 8, (i + 1) % 8]);
    const s = new Snake(ring, { seed: 3, startLen: 3, far: 1 });
    const counts = new Map();
    for (let k = 0; k < 5000; k++) {
      const f = s.spawnFood();
      counts.set(f, (counts.get(f) ?? 0) + 1);
    }
    expect(counts.size).toBe(5);
    for (const [f, c] of counts) {
      expect(s.occ[f]).toBe(0);
      expect(c).toBeGreaterThan(800);
      expect(c).toBeLessThan(1200);
    }
  });

  // Pass 6: food spawns far from the head, so the visitor sees the snake travel.
  const bfsFrom = (g) => {
    const d = new Array(g.n).fill(-1);
    d[g.head] = 0;
    const q = [g.head];
    while (q.length) {
      const u = q.shift();
      for (const v of g.adj[u]) if (d[v] < 0 && !g.occ[v]) { d[v] = d[u] + 1; q.push(v); }
    }
    return d;
  };
  it("food spawns far: the median spawn is beyond 60 % of the farthest reachable tile", () => {
    const ratios = [];
    for (let seed = 1; seed <= 40; seed++) {
      const g = new Snake(region.adj, { seed, startLen: 5, maxLen: 12 });
      for (let k = 0; k < 400; k++) {
        const before = g.food;
        g.step();
        if (g.food >= 0 && g.food !== before) {
          const d = bfsFrom(g);
          const max = Math.max(...d);
          expect(g.occ[g.food]).toBe(0); // free
          expect(d[g.food]).toBeGreaterThan(0); // reachable now
          ratios.push(d[g.food] / max);
        }
      }
    }
    ratios.sort((a, b) => a - b);
    expect(ratios.length).toBeGreaterThan(100);
    expect(ratios[Math.floor(ratios.length / 2)]).toBeGreaterThan(0.6);
    // The old rule (far = 1) is much closer on the same seeds: the change is real.
    const old = [];
    for (let seed = 1; seed <= 10; seed++) {
      const g = new Snake(region.adj, { seed, startLen: 5, maxLen: 12, far: 1 });
      const d = bfsFrom(g);
      old.push(d[g.food] / Math.max(...d));
    }
    old.sort((a, b) => a - b);
    expect(old[5]).toBeLessThan(ratios[Math.floor(ratios.length / 2)]);
  });
  it("far spawn keeps the weight rule, is the same for the same seed, and never kills", () => {
    const right = (i) => (tileCenter(tiles[region.nodes[i]])[0] > 20 ? 1 : 0);
    const a = new Snake(region.adj, { seed: 9, weight: right });
    const b = new Snake(region.adj, { seed: 9, weight: right });
    for (let k = 0; k < 3000; k++) {
      const ma = a.step();
      const mb = b.step();
      expect(ma.to).toBe(mb.to);
      if (a.food >= 0) expect(right(a.food)).toBe(1);
      expect(a.reachesTail(a.body)).toBe(true);
    }
    expect(a.eaten).toBeGreaterThan(10);
  });
  it("falls back to any tile with weight when no reachable tile has weight", () => {
    // A ring 0..5 and a separate pair 6-7: the snake lives on the ring.
    const adj = [[5, 1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 0], [7], [6]];
    const g = new Snake(adj, { seed: 2, startLen: 3, weight: (i) => (i >= 6 ? 1 : 0) });
    expect(g.body.every((v) => v < 6)).toBe(true);
    expect([6, 7]).toContain(g.food);
    const none = new Snake(adj, { seed: 2, startLen: 3, weight: () => 0 });
    expect(none.food).toBe(-1);
  });
  it("the far share is clamped to 0 .. 1", () => {
    expect(new Snake(region.adj, { seed: 1, far: 5 }).far).toBe(1);
    expect(new Snake(region.adj, { seed: 1, far: -1 }).far).toBe(0);
    expect(new Snake(region.adj, { seed: 1 }).far).toBe(0.3);
    // far = 0 still gives food: the single farthest tile.
    expect(new Snake(region.adj, { seed: 1, far: 0 }).food).toBeGreaterThanOrEqual(0);
  });

  it("far = 0 picks the farthest tile, the lowest index on a tie", () => {
    let ties = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const g = new Snake(region.adj, { seed, startLen: 5, far: 0 });
      const d = bfsFrom(g);
      const max = Math.max(...d);
      const at = d.map((v, i) => (v === max ? i : -1)).filter((i) => i >= 0);
      if (at.length > 1) ties++;
      expect(g.food).toBe(at[0]);
    }
    expect(ties).toBeGreaterThan(0); // the tie rule was really tested
  });

  it("chases food on tile 0 too", () => {
    const ring = Array.from({ length: 12 }, (_, i) => [(i + 11) % 12, (i + 1) % 12]);
    const s = new Snake(ring, { seed: 4, startLen: 3, maxLen: 6 });
    s.body.forEach((v) => (s.occ[v] = 0));
    s.body = [4, 5, 6];
    s.body.forEach((v) => (s.occ[v] = 1));
    s.food = 0;
    s.sinceEat = 0;
    const path = [];
    for (let i = 0; i < 4; i++) path.push(s.step().to);
    expect(path).toEqual([3, 2, 1, 0]);
  });

  it("takes a shortest path to the food on a grid", () => {
    // 9 x 9 grid; Manhattan distance is the shortest path when the body is not in the way.
    const N = 9;
    const adj = Array.from({ length: N * N }, (_, k) => {
      const x = k % N, y = Math.floor(k / N), out = [];
      if (x > 0) out.push(k - 1);
      if (x < N - 1) out.push(k + 1);
      if (y > 0) out.push(k - N);
      if (y < N - 1) out.push(k + N);
      return out;
    });
    for (let seed = 1; seed <= 20; seed++) {
      const s = new Snake(adj, { seed, startLen: 3, maxLen: 3 });
      s.body.forEach((v) => (s.occ[v] = 0));
      s.body = [0, 1, 2]; // head at the top-left corner, body to the right
      s.body.forEach((v) => (s.occ[v] = 1));
      s.food = 8 * N + 6; // (6, 8)
      s.sinceEat = 0;
      let n = 0;
      while (s.steps === n && !s.step().ate) n++;
      expect(n + 1).toBe(14);
    }
  });

  it("shrinks to the lower length, never below, then grows again", () => {
    const ring = Array.from({ length: 30 }, (_, i) => [(i + 29) % 30, (i + 1) % 30]);
    const s = new Snake(ring, { seed: 6, startLen: 4, maxLen: 8, growAt: 2 });
    let shrank = false;
    let regrew = false;
    let low = Infinity;
    for (let i = 0; i < 20000 && !regrew; i++) {
      s.step();
      if (s.shrinking) shrank = true;
      if (shrank) low = Math.min(low, s.body.length);
      if (shrank && !s.shrinking && s.body.length > 4) regrew = true;
    }
    expect(shrank).toBe(true);
    expect(low).toBe(4);
    expect(regrew).toBe(true);
  });

  it("moves food that the snake cannot reach", () => {
    // Two rings: the snake lives on tiles 0..9, the food starts on tile 15 (other ring).
    const adj = Array.from({ length: 20 }, (_, i) => (i < 10 ? [(i + 9) % 10, (i + 1) % 10] : [10 + ((i + 9) % 10), 10 + ((i + 1) % 10)]));
    const s = new Snake(adj, { seed: 2, startLen: 3, weight: (i) => (i < 10 ? 1 : 0) });
    s.body.forEach((v) => (s.occ[v] = 0));
    s.body = [2, 1, 0];
    s.body.forEach((v) => (s.occ[v] = 1));
    s.food = 15;
    s.sinceEat = 0;
    for (let i = 0; i < 3 * 20; i++) s.step();
    expect(s.food).toBe(15); // still waiting
    s.step();
    expect(s.food).toBeLessThan(10);
    expect(s.occ[s.food]).toBe(0);
  });

  it("goes to food on tile 0 by a shortest path when it has a choice", () => {
    const N = 9;
    const adj = Array.from({ length: N * N }, (_, k) => {
      const x = k % N, y = Math.floor(k / N), out = [];
      if (x > 0) out.push(k - 1);
      if (x < N - 1) out.push(k + 1);
      if (y > 0) out.push(k - N);
      if (y < N - 1) out.push(k + N);
      return out;
    });
    for (let seed = 1; seed <= 10; seed++) {
      const s = new Snake(adj, { seed, startLen: 3, maxLen: 3 });
      s.body.forEach((v) => (s.occ[v] = 0));
      s.body = [40, 41, 42]; // head at the centre (4, 4)
      s.body.forEach((v) => (s.occ[v] = 1));
      s.food = 0;
      s.sinceEat = 0;
      let n = 1;
      while (!s.step().ate) n++;
      expect(n).toBe(8);
    }
  });

  it("on the Spectre graph it eats each food in the fewest moves almost always", () => {
    const s = new Snake(region.adj, { seed: 11, startLen: 3, maxLen: 3 });
    const bfs = (from, to) => {
      const dist = new Map([[from, 0]]);
      const q = [from];
      while (q.length) {
        const u = q.shift();
        if (u === to) return dist.get(u);
        for (const v of s.adj[u]) if (!dist.has(v) && (!s.occ[v] || v === to)) { dist.set(v, dist.get(u) + 1); q.push(v); }
      }
      return -1;
    };
    let exact = 0;
    let foods = 0;
    for (let k = 0; k < 300; k++) {
      const want = bfs(s.head, s.food);
      let n = 1;
      while (!s.step().ate && n < 500) n++;
      foods++;
      if (n === want) exact++;
    }
    expect(foods).toBe(300);
    expect(exact / foods).toBeGreaterThan(0.95);
  });
});

describe("snake start state (bug: the start body broke the invariant)", () => {
  // A ring of 6 tiles with a long dead-end path of 12 tiles. A start body on the path has no
  // way from the head back to the tail, so the first move threw "no safe move".
  const ringTail = () => {
    const adj = Array.from({ length: 18 }, () => []);
    const link = (a, b) => (adj[a].push(b), adj[b].push(a));
    for (let i = 0; i < 6; i++) link(i, (i + 1) % 6);
    link(0, 6);
    for (let i = 6; i < 17; i++) link(i, i + 1);
    return adj;
  };
  it("every start body keeps the head-to-tail invariant, and the snake never dies", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const s = new Snake(ringTail(), { seed, startLen: 3, maxLen: 5 });
      expect(s.reachesTail(s.body)).toBe(true);
      for (let i = 0; i < 200; i++) s.step();
      check(s);
    }
  });
  it("a graph with no cycle throws at once, not on the first move", () => {
    const path = Array.from({ length: 10 }, (_, i) => [i - 1, i + 1].filter((v) => v >= 0 && v < 10));
    expect(() => new Snake(path, { seed: 1, startLen: 3 })).toThrow(/too small/);
  });
});

describe("the slow shrink", () => {
  const ring = Array.from({ length: 60 }, (_, i) => [(i + 59) % 60, (i + 1) % 60]);
  /** Plays until the first shrink ends. Returns each move from its first to its last one. */
  const shrink = (s) => {
    const moves = [];
    for (let i = 0; i < 20000; i++) {
      const before = s.body.length;
      const was = s.shrinking;
      const { ate } = s.step();
      if (was) moves.push({ ate, diff: s.body.length - before, len: s.body.length });
      if (was && !s.shrinking) return moves;
    }
    throw new Error("no shrink ended");
  };
  const drops = (moves) => moves.flatMap((m, i) => (m.diff < 0 ? [i] : []));
  it("by default loses one tile each 34 moves or more, and ends at half of the full length", () => {
    const s = new Snake(region.adj, { seed: 7, startLen: 5, maxLen: 24, growAt: 3 });
    expect([s.shrinkEvery, s.shrinkTo]).toEqual([34, 12]);
    const moves = shrink(s);
    const at = drops(moves);
    expect(at).toHaveLength(12);
    expect(at[0]).toBeGreaterThanOrEqual(33);
    for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeGreaterThanOrEqual(34);
    expect(Math.min(...moves.map((m) => m.diff))).toBe(-1);
    expect(moves.at(-1).len).toBe(12);
    expect(moves.length).toBeLessThan(12 * 34 + 30);
    check(s);
  });
  it("takes the pace and the lower length as options", () => {
    const s = new Snake(ring, { seed: 6, startLen: 4, maxLen: 10, growAt: 1, shrinkEvery: 5, shrinkTo: 8 });
    const at = drops(shrink(s));
    expect(at).toEqual([4, 9]);
    expect(s.body.length).toBe(8);
  });
  it("keeps the lower length between the start length and the full length, and the pace at 1 or more", () => {
    const of = (o) => new Snake(region.adj, { startLen: 6, maxLen: 9, ...o });
    expect(of({}).shrinkTo).toBe(6);
    expect(of({ maxLen: 15 }).shrinkTo).toBe(8);
    expect(of({ shrinkTo: 1 }).shrinkTo).toBe(6);
    expect(of({ maxLen: 15, shrinkTo: 0 }).shrinkTo).toBe(6);
    expect(of({ shrinkTo: 99 }).shrinkTo).toBe(9);
    expect(of({ shrinkEvery: 0 }).shrinkEvery).toBe(1);
  });
  it("starts after growAt meals at the full length, and loses nothing when the lower length is the full one", () => {
    const s = new Snake(ring, { seed: 6, startLen: 4, maxLen: 8, growAt: 2, shrinkTo: 8, shrinkEvery: 1 });
    let full = 0;
    while (!s.shrinking) if (s.step().ate && s.body.length === 8) full++;
    expect(full).toBe(2);
    s.step();
    expect([s.shrinking, s.body.length]).toEqual([false, 8]);
  });
  it("never loses a tile in the move in which it eats, and loses it soon after", () => {
    let late = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = new Snake(ring, { seed, startLen: 4, maxLen: 12, growAt: 1, shrinkEvery: 3, far: 1 });
      const moves = shrink(s);
      for (const m of moves) if (m.ate) expect(m.diff).toBe(0);
      const at = drops(moves);
      for (let i = 1; i < at.length; i++) if (at[i] - at[i - 1] > 3) late++;
      expect(moves.at(-1).len).toBe(6);
    }
    expect(late).toBeGreaterThan(0); // a meal did come at the time of a drop
  });
  it("counts no meal to the next shrink while it shrinks, and grows again after it", () => {
    const s = new Snake(ring, { seed: 3, startLen: 4, maxLen: 8, growAt: 2, shrinkEvery: 40 });
    shrink(s);
    expect([s.body.length, s.fullFoods]).toEqual([4, 0]);
    while (s.body.length < 8) s.step();
    expect(s.shrinking).toBe(false);
  });
});

describe("food from a visitor", () => {
  // A ring of 12 tiles.
  const ring = Array.from({ length: 12 }, (_, i) => [(i + 11) % 12, (i + 1) % 12].sort((a, b) => a - b));
  const start = () => new Snake(ring, { body: [2, 1, 0], food: 5, startLen: 3, maxLen: 6 });
  it("takes the place of food that the snake found itself", () => {
    const s = start();
    expect(s.given).toBe(false);
    expect(s.feed(8)).toBe(true);
    expect([s.food, s.given, s.wanted]).toEqual([8, true, []]);
  });
  it("more food waits its turn, and no tile gets food two times", () => {
    const s = start();
    s.feed(5);
    expect(s.feed(5)).toBe(false);
    expect(s.feed(7)).toBe(true);
    expect(s.feed(7)).toBe(false);
    expect(s.feed(1)).toBe(false); // on the snake
    const ate = [];
    for (let n = 0; n < 5; n++) if (s.step().ate) ate.push(s.head);
    expect(ate).toEqual([5, 7]);
    expect([s.given, s.wanted.length, s.eaten]).toEqual([false, 0, 2]);
  });
  it("eats food that is on the way to other food", () => {
    const s = start();
    s.feed(7);
    s.feed(4);
    s.step();
    expect(s.step()).toMatchObject({ to: 4, ate: true, grow: true });
    expect([s.food, s.wanted]).toEqual([7, []]);
  });
  it("distances: the moves from the head over free tiles, or -1", () => {
    expect(start().distances()).toEqual([-1, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
  it("starts with a body that is given only when its head can get to its tail", () => {
    const line = [[1], [0, 2], [1, 3], [2, 4], [3, 5], [4]];
    expect(() => new Snake(line, { body: [2, 1, 0] })).toThrow("too small");
    expect(start().body).toEqual([2, 1, 0]);
  });
});
