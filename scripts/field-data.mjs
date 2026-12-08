// Write public/field.json: the Spectre patch for the background field.
// Per tile: rotation index k (steps of 30 degrees) and the shift x, y in edge units.
// The browser rebuilds the corners and the adjacency graph from these numbers.
import { writeFileSync } from "node:fs";
import { patch } from "../src/lib/spectre.js";

export const BOX = [-92, -58, 92, 100];
const tiles = patch(5, BOX);
const flat = [];
for (const t of tiles) flat.push(t.k, +t.x.toFixed(3), +t.y.toFixed(3));
writeFileSync(
  new URL("../public/field.json", import.meta.url),
  JSON.stringify({ v: 1, box: BOX, tiles: flat }),
);
console.log(`field.json: ${tiles.length} tiles`);
