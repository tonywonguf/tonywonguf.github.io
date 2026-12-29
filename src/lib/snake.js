// Snake engine on any graph (the site uses the Spectre adjacency graph).
//
// Safety invariant: after every move there is a path from the head to the tail through
// free tiles. The engine only takes moves that keep it.
// Why a safe move always exists: when the snake does not grow, the first step of a shortest
// path from the head to the tail keeps the invariant, because the old tail tile becomes
// free and it touches the new tail. A move onto food that would break the invariant if the
// snake grew is taken without growth. So the snake never gets stuck and never dies.
// Removing tail segments (the shrink phase) also keeps the invariant.
// The shrink is gradual: one tile each shrinkEvery moves, down to shrinkTo.

/** Small seeded random generator (mulberry32). Returns numbers in [0, 1). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Snake {
  /**
   * @param {number[][]} adj neighbour lists (local indices)
   * @param {object} o options: seed, startLen (>= 3), maxLen, growAt (foods at max
   *   length before the shrink phase), shrinkEvery (moves for each tile that the shrink phase
   *   takes off; default 34), shrinkTo (the length at which it stops; default half of maxLen,
   *   never less than startLen), weight(i, head) (food spawn weight, default 1),
   *   far (the share of the reachable tiles, farthest from the head, that can get food;
   *   default 0.3; 1 means any reachable tile), body and food (a fixed start; the body must
   *   be a path, head first, from which the head reaches the tail)
   */
  constructor(adj, o = {}) {
    if (!adj.length) throw new Error("empty graph");
    this.adj = adj;
    this.n = adj.length;
    this.random = rng(o.seed ?? 1);
    this.startLen = Math.max(3, o.startLen ?? 4);
    this.maxLen = Math.max(this.startLen, Math.min(o.maxLen ?? 40, this.n - 2));
    this.growAt = o.growAt ?? 6;
    this.shrinkEvery = Math.max(1, o.shrinkEvery ?? 34);
    this.shrinkTo = Math.min(this.maxLen, Math.max(this.startLen, o.shrinkTo ?? Math.ceil(this.maxLen / 2)));
    this.sinceDrop = 0; // moves since the shrink phase took a tile off
    this.weight = o.weight ?? (() => 1);
    this.far = Math.min(1, Math.max(0, o.far ?? 0.3));
    this.occ = new Uint8Array(this.n);
    this.mark = new Int32Array(this.n);
    this.dist = new Int32Array(this.n);
    this.queue = new Int32Array(this.n);
    this.stamp = 0;
    this.steps = 0;
    this.eaten = 0;
    this.fullFoods = 0;
    this.shrinking = false;
    this.sinceEat = 0;
    this.wanted = []; // food that a visitor put down, after the food the snake goes for now
    this.given = false; // the food is from a visitor
    this.body = o.body && this.reachesTail(o.body) ? o.body.slice() : this.#startBody();
    for (const v of this.body) this.occ[v] = 1;
    this.food = -1;
    if (o.food >= 0 && !this.occ[o.food]) this.food = o.food;
    else this.spawnFood();
  }

  // A simple path of startLen tiles, found by a greedy walk from a random tile. The path
  // must already keep the invariant (the head reaches the tail), or the first move fails.
  #startBody() {
    for (let tries = 0; tries < 400; tries++) {
      const path = [Math.floor(this.random() * this.n)];
      const used = new Set(path);
      while (path.length < this.startLen) {
        const last = path[path.length - 1];
        const next = this.adj[last].filter((v) => !used.has(v));
        if (!next.length) break;
        const v = next[Math.floor(this.random() * next.length)];
        path.push(v);
        used.add(v);
      }
      if (path.length === this.startLen && this.reachesTail(path)) return path;
    }
    throw new Error("graph too small for the snake");
  }

  /**
   * A visitor puts food on tile v. It takes the place of food that the snake found itself;
   * else it waits its turn. Returns false on a tile of the snake or a tile that has food.
   */
  feed(v) {
    if (this.occ[v] || this.wanted.includes(v) || (this.given && v === this.food)) return false;
    if (this.given) this.wanted.push(v);
    else {
      this.food = v;
      this.given = true;
      this.sinceEat = 0;
    }
    return true;
  }

  #nextFood() {
    this.sinceEat = 0;
    this.given = this.wanted.length > 0;
    if (this.given) this.food = this.wanted.shift();
    else this.spawnFood();
  }

  get head() {
    return this.body[0];
  }

  get tail() {
    return this.body[this.body.length - 1];
  }

  /**
   * Put food on a free tile, chosen by weight. Returns the tile or -1.
   * Far first: among the free tiles that the head can reach, only the farthest share
   * (this.far, by path distance from the head) can get the food, so the snake travels a
   * long way. When no reachable tile has weight, any free tile with weight can.
   */
  spawnFood() {
    const w = (i) => (this.occ[i] ? 0 : this.weight(i, this.head));
    this.#bfs(this.head, this.occ);
    const st = this.stamp;
    let pool = [];
    for (let i = 0; i < this.n; i++) if (this.mark[i] === st && i !== this.head && w(i) > 0) pool.push(i);
    if (pool.length) {
      pool.sort((a, b) => this.dist[b] - this.dist[a] || a - b);
      pool = pool.slice(0, Math.max(1, Math.ceil(pool.length * this.far)));
    } else {
      for (let i = 0; i < this.n; i++) if (w(i) > 0) pool.push(i);
    }
    let total = 0;
    for (const i of pool) total += w(i);
    if (total <= 0) {
      this.food = -1;
      return -1;
    }
    let r = this.random() * total;
    let pick = -1;
    for (const i of pool) {
      pick = i;
      r -= w(i);
      if (r < 0) break;
    }
    this.food = pick;
    this.sinceEat = 0;
    return pick;
  }

  // Breadth-first distances from src over free tiles. target (if >= 0) may be occupied.
  // Returns the distance to target, or -1. this.dist holds distances for tiles with
  // this.mark === this.stamp.
  #bfs(src, occ, target = -1) {
    const st = ++this.stamp;
    const { mark, dist, queue, adj } = this;
    let head = 0;
    let tail = 0;
    mark[src] = st;
    dist[src] = 0;
    queue[tail++] = src;
    while (head < tail) {
      const u = queue[head++];
      if (u === target) return dist[u];
      for (const v of adj[u]) {
        if (mark[v] === st) continue;
        if (occ[v] && v !== target) continue;
        mark[v] = st;
        dist[v] = dist[u] + 1;
        queue[tail++] = v;
      }
    }
    return -1;
  }

  /** The number of moves from the head to each tile over free tiles, or -1. */
  distances() {
    this.#bfs(this.head, this.occ);
    return Array.from(this.dist, (d, i) => (this.mark[i] === this.stamp ? d : -1));
  }

  /** True when the head of body can reach its tail through tiles not in body. */
  reachesTail(body) {
    const occ = new Uint8Array(this.n);
    for (const v of body) occ[v] = 1;
    const h = body[0];
    const t = body[body.length - 1];
    occ[h] = 0;
    const d = this.#bfs(h, occ, t);
    return d > 0;
  }

  /** Distances from food over free tiles (current state), as a function of a tile. */
  #foodDistance() {
    if (this.food < 0) return () => Infinity;
    this.#bfs(this.food, this.occ);
    const st = this.stamp;
    const mark = this.mark.slice();
    const dist = this.dist.slice();
    return (v) => (mark[v] === st ? dist[v] : Infinity);
  }

  /**
   * The planned route: a shortest path over free tiles from the head to the food (next tile
   * first, food last). Empty when there is no food or no free path.
   */
  path() {
    if (this.food < 0) return [];
    const d = this.#foodDistance();
    const out = [];
    let at = this.head;
    let dist = Infinity;
    for (const v of this.adj[at]) if (d(v) < dist) dist = d(v);
    while (dist < Infinity && out.length <= this.n) {
      let next = -1;
      for (const v of this.adj[at])
        if (d(v) === dist && (next < 0 || v < next)) next = v;
      if (next < 0) break;
      out.push(next);
      if (next === this.food) return out;
      at = next;
      dist--;
    }
    return [];
  }

  /** The safe moves: [{ to, grow }]. Exported for tests. */
  safeMoves() {
    const out = [];
    const body = this.body;
    const tail = this.tail;
    const canGrow = !this.shrinking && body.length < this.maxLen;
    for (const c of this.adj[this.head]) {
      if (this.occ[c] && c !== tail) continue;
      const eats = c === this.food || this.wanted.includes(c);
      if (eats && canGrow && c !== tail) {
        const grown = [c, ...body];
        if (this.reachesTail(grown)) {
          out.push({ to: c, grow: true });
          continue;
        }
      }
      const moved = [c, ...body.slice(0, -1)];
      if (this.reachesTail(moved)) out.push({ to: c, grow: false });
    }
    return out;
  }

  /** One move. Returns { to, grow, ate, dropped } where dropped is the freed tile or -1. */
  step() {
    const moves = this.safeMoves();
    if (!moves.length) throw new Error("no safe move: invariant broken");
    const d = this.#foodDistance();
    let best = moves[0];
    let bestScore = Infinity;
    for (const m of moves) {
      // Lower is better: distance to food, a bonus for eating, a small random tie break.
      const score = (m.to === this.food ? -1 : d(m.to)) + this.random() * 0.5;
      if (score < bestScore) {
        bestScore = score;
        best = m;
      }
    }
    const aside = this.wanted.indexOf(best.to); // food on the way to other food
    const ate = best.to === this.food || aside >= 0;
    let dropped = -1;
    if (!best.grow) {
      dropped = this.body.pop();
      this.occ[dropped] = 0;
    }
    this.body.unshift(best.to);
    this.occ[best.to] = 1;
    if (this.shrinking) {
      // One tile at a time, and not in a move with a meal: that drop waits for the next move.
      this.sinceDrop++;
      if (this.sinceDrop >= this.shrinkEvery && !ate && this.body.length > this.shrinkTo) {
        const extra = this.body.pop();
        this.occ[extra] = 0;
        this.sinceDrop = 0;
      }
      if (this.body.length <= this.shrinkTo) this.shrinking = false;
    }
    this.steps++;
    this.sinceEat++;
    if (ate) {
      this.eaten++;
      if (!this.shrinking && this.body.length >= this.maxLen) {
        this.fullFoods++;
        if (this.fullFoods >= this.growAt) {
          this.shrinking = true;
          this.fullFoods = 0;
          this.sinceDrop = 0;
        }
      }
      if (aside >= 0) this.wanted.splice(aside, 1);
      else this.#nextFood();
    } else if (this.sinceEat > 3 * this.n) {
      // Food the snake cannot reach for a long time moves.
      this.#nextFood();
    }
    return { to: best.to, grow: best.grow, ate, dropped };
  }
}
