// Off the main thread: fetch the patch, rebuild the tiles, the adjacency graph, the tile
// centres and the curved tile triangles. Sends typed arrays (transferred, not copied).
import { decodeTiles, buildGraph, tileCenter } from "../lib/graph.js";
import { template } from "../lib/template.js";
import { fieldLayout } from "../lib/fieldlayout.js";
import { tilePolys, idMap, playStill, stillMask } from "../lib/stillframe.js";

self.onmessage = async (e) => {
  try {
    const data = await (await fetch(e.data.url)).json();
    const tiles = decodeTiles(data.tiles);
    const N = tiles.length;
    const adj = buildGraph(tiles).adj;
    if (e.data.still) {
      // Still frame: play, then rasterize on the CPU. No WebGL at all.
      const { W, H, heroBottom, band } = e.data.still;
      const L = fieldLayout(W, H, heroBottom, band, e.data.still);
      const g = playStill(L, tiles, adj);
      const mask = stillMask(L, idMap(L, tilePolys(tiles)), g.body, g.head, g.food, {
        ...g,
        centers: tiles.map(tileCenter),
        season: e.data.still.season,
      });
      const steps = g.steps;
      self.postMessage({ mask, cw: L.cw, ch: L.ch, cell: L.cell, steps }, [mask.buffer]);
      return;
    }
    const offsets = new Int32Array(N + 1);
    adj.forEach((a, i) => (offsets[i + 1] = offsets[i] + a.length));
    const list = new Int32Array(offsets[N]);
    adj.forEach((a, i) => list.set(a, offsets[i]));
    const rot = new Float32Array(N * 2);
    const off = new Float32Array(N * 2);
    const centers = new Float32Array(N * 2);
    tiles.forEach((t, i) => {
      rot.set([t.c, t.s], i * 2);
      off.set([t.x, t.y], i * 2);
      centers.set(tileCenter(t), i * 2);
    });
    const tri = template();
    self.postMessage({ N, offsets, list, rot, off, centers, tri }, [offsets.buffer, list.buffer, rot.buffer, off.buffer, centers.buffer, tri.buffer]);
  } catch (err) {
    self.postMessage({ error: String(err) });
  }
};
