// Exact nearest neighbors with the C core of tonywonguf/miltoast in WebAssembly.
// scripts/miltoast-wasm/build.sh makes the module, and public/work/miltoast.json names its commit.

export const MAX_K = 1000; // the limit of mt_search

/** Load the module once, then make any number of indexes: (await loadVectors()).createIndex(points) */
export async function loadVectors(url = "/work/miltoast.wasm", get = fetch) {
  const res = await get(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const streams = WebAssembly.instantiateStreaming && res.headers.get("content-type") === "application/wasm";
  const { instance } = streams ? await WebAssembly.instantiateStreaming(res) : await WebAssembly.instantiate(await res.arrayBuffer());
  const c = instance.exports;
  const io = { vector: c.mt_demo_alloc(8), indexes: c.mt_demo_alloc(4 * MAX_K), distances: c.mt_demo_alloc(8 * MAX_K) };
  return { createIndex: (points = []) => createIndex(c, io, points) };
}

function checked(n) {
  if (n < 0) throw new Error(`miltoast: status ${-n}`);
  return n;
}

function createIndex(c, io, points) {
  const db = c.mt_demo_new(2);
  if (!db) throw new Error("miltoast: no memory");
  let size = 0;

  // Each call makes new views, because a view is empty after the memory grows.
  const put = (x, y) => new Float32Array(c.memory.buffer, io.vector, 2).set([x, y]);

  const index = {
    get size() {
      return size;
    },
    /** Add a point and return its index. */
    add(x, y) {
      put(x, y);
      const i = checked(c.mt_demo_add(db, io.vector));
      size = i + 1;
      return i;
    },
    /** The k nearest points, nearest first. Points at the same distance keep the order of adding. */
    nearest(x, y, k) {
      put(x, y);
      const n = checked(c.mt_demo_search(db, io.vector, Math.min(k, MAX_K), io.indexes, io.distances));
      const distances = new Float64Array(c.memory.buffer, io.distances, n);
      // The engine gives the squared distance.
      return Array.from(new Int32Array(c.memory.buffer, io.indexes, n), (i, rank) => ({ index: i, distance: Math.sqrt(distances[rank]) }));
    },
    /** Give the memory back. Do not use the index after this. */
    free: () => c.mt_demo_free(db),
  };
  for (const [x, y] of points) index.add(x, y);
  return index;
}
