import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Rng } from "../../src/lib/gate.js";
import { loadVectors, MAX_K } from "../../src/lib/vectors.js";

const wasm = readFileSync("public/work/miltoast.wasm");
const serve = (type = "application/wasm", status = 200) => vi.fn(async () => new Response(wasm, { status, headers: { "content-type": type } }));
const load = () => loadVectors(undefined, serve());

function bruteForce(points, x, y, k) {
  const [qx, qy] = [Math.fround(x), Math.fround(y)];
  return points
    .map(([px, py], index) => ({ index, distance: Math.hypot(Math.fround(px) - qx, Math.fround(py) - qy) }))
    .sort((a, b) => a.distance - b.distance || a.index - b.index)
    .slice(0, k);
}

function same(got, want) {
  expect(got.map((h) => h.index)).toEqual(want.map((h) => h.index));
  got.forEach((h, i) => expect(Math.abs(h.distance - want[i].distance)).toBeLessThan(1e-6));
}

describe("the module", () => {
  it("is the file that miltoast.json describes, and is small", () => {
    const about = JSON.parse(readFileSync("public/work/miltoast.json", "utf8"));
    expect(about.bytes).toBe(wasm.length);
    expect(about.sha256).toBe(createHash("sha256").update(wasm).digest("hex"));
    expect(about.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(gzipSync(wasm).length).toBeLessThan(12_000);
  });

  it("needs nothing from the page", () => {
    expect(WebAssembly.Module.imports(new WebAssembly.Module(wasm))).toEqual([]);
  });
});

describe("loadVectors", () => {
  afterEach(() => vi.restoreAllMocks());

  it("compiles while it loads when the server sends the right type", async () => {
    const stream = vi.spyOn(WebAssembly, "instantiateStreaming");
    const get = serve();
    const { createIndex } = await loadVectors(undefined, get);
    expect(get).toHaveBeenCalledWith("/work/miltoast.wasm");
    expect(stream).toHaveBeenCalledTimes(1);
    expect(createIndex([[1, 1]]).nearest(1, 1, 1)).toEqual([{ index: 0, distance: 0 }]);
  });

  it("falls back to the full buffer for a different type or an old browser", async () => {
    const stream = vi.spyOn(WebAssembly, "instantiateStreaming");
    const plain = await loadVectors("/x.wasm", serve("application/octet-stream"));
    expect(stream).not.toHaveBeenCalled();
    expect(plain.createIndex([[1, 1]]).size).toBe(1);
    stream.mockRestore();

    const real = WebAssembly.instantiateStreaming;
    WebAssembly.instantiateStreaming = undefined;
    try {
      expect((await load()).createIndex([[1, 1]]).size).toBe(1);
    } finally {
      WebAssembly.instantiateStreaming = real;
    }
  });

  it("reports a failed load", async () => {
    await expect(loadVectors("/x.wasm", serve("text/html", 404))).rejects.toThrow("/x.wasm: HTTP 404");
  });
});

describe("nearest", () => {
  it("agrees with brute force on 2,000 points and 200 queries", async () => {
    const rng = new Rng(1);
    const points = Array.from({ length: 2000 }, () => [rng.unit() * 2 - 1, rng.unit() * 2 - 1]);
    const index = (await load()).createIndex(points);
    expect(index.size).toBe(2000);
    for (let q = 0; q < 200; q++) {
      const [x, y] = [rng.unit() * 2 - 1, rng.unit() * 2 - 1];
      same(index.nearest(x, y, 10), bruteForce(points, x, y, 10));
    }
    // The engine gives 1,000 results at most, and a full result leaves the index whole.
    expect(MAX_K).toBe(1000);
    for (let i = 0; i < 2; i++) same(index.nearest(0, 0, 2000), bruteForce(points, 0, 0, 1000));
  });

  it("gives the plain distance, not the square", async () => {
    expect((await load()).createIndex([[3, 4]]).nearest(0, 0, 1)).toEqual([{ index: 0, distance: 5 }]);
  });

  it("keeps the order of adding for equal distances", async () => {
    const ring = Array.from({ length: 120 }, (_, i) => [[1, 0], [0, 1], [-1, 0], [0, -1]][i % 4]);
    const hits = (await load()).createIndex([[2, 2], ...ring]).nearest(0, 0, 120);
    expect(hits.map((h) => h.index)).toEqual(ring.map((_, i) => i + 1));
  });

  it("gives all points when k is larger than the count", async () => {
    const { createIndex } = await load();
    const index = createIndex([[5, 0], [1, 0], [3, 0]]);
    expect(index.nearest(0, 0, 50).map((h) => h.index)).toEqual([1, 2, 0]);
    expect(index.nearest(0, 0, 0)).toEqual([]);
    expect(createIndex().nearest(0, 0, 3)).toEqual([]);
  });

  it("refuses bad numbers with the status of the engine", async () => {
    const { createIndex } = await load();
    const index = createIndex([[1, 1]]);
    expect(() => index.nearest(NaN, 0, 1)).toThrow("miltoast: status 8");
    expect(() => index.nearest(0, 0, -1)).toThrow("miltoast: status 10");
    expect(() => index.add(Infinity, 0)).toThrow("miltoast: status 8");
    expect(index.size).toBe(1);
  });
});

describe("indexes", () => {
  it("takes a point later", async () => {
    const index = (await load()).createIndex([[9, 9]]);
    expect(index.add(1, 2)).toBe(1);
    expect(index.size).toBe(2);
    expect(index.nearest(1, 2, 1)).toEqual([{ index: 1, distance: 0 }]);
  });

  it("keeps two indexes apart, and one still works after the other is gone", async () => {
    const { createIndex } = await load();
    const a = createIndex([[0, 0], [1, 0]]);
    const b = createIndex([[7, 7]]);
    expect(a.nearest(7, 7, 5).map((h) => h.index)).toEqual([1, 0]);
    expect(b.nearest(0, 0, 5)).toHaveLength(1);
    a.free();
    expect(b.nearest(7, 7, 1)).toEqual([{ index: 0, distance: 0 }]);
  });

  it("uses the memory again after free", async () => {
    const instantiate = vi.spyOn(WebAssembly, "instantiateStreaming");
    const { createIndex } = await load();
    const { instance } = await instantiate.mock.results[0].value;
    const points = Array.from({ length: 500 }, (_, i) => [i, 0]);
    createIndex(points).free();
    const bytes = instance.exports.memory.buffer.byteLength;
    for (let i = 0; i < 20; i++) createIndex(points).free();
    expect(instance.exports.memory.buffer.byteLength).toBe(bytes);
    instantiate.mockRestore();
  });

  it("says when the memory is full", async () => {
    const exports = { mt_demo_alloc: () => 8, mt_demo_new: () => 0 };
    const stream = vi.spyOn(WebAssembly, "instantiateStreaming").mockResolvedValue({ instance: { exports } });
    const { createIndex } = await load();
    expect(() => createIndex([])).toThrow("miltoast: no memory");
    stream.mockRestore();
  });
});
