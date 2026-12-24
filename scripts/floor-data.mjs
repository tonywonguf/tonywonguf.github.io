// The still picture of the first screen, made by the same code as the live floor.
// Writes public/floor/tall.css and wide.css (masks as data URIs, so the first paint has them)
// and src/content/floor.json (the start of the snake).
import { mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import sharp from "sharp";
import * as F from "../src/lib/floor.js";
import { Snake } from "../src/lib/snake.js";

const uri = async (cols, rows, alpha) => {
  const px = Buffer.alloc(cols * rows * 4);
  alpha.forEach((a, i) => (px[i * 4 + 3] = a));
  const out = await sharp(px, { raw: { width: cols, height: rows, channels: 4 } }).webp({ lossless: true, effort: 6 }).toBuffer();
  return `url(data:image/webp;base64,${out.toString("base64")})`;
};

// Play from a fixed seed, and take the moment when the head is nearest to the wanted place.
function startOf(layout, tiles) {
  const down = F.lay(layout, tiles, layout.ends[0]);
  const reach = layout.narrow / 2 - 5;
  const ground = F.playground(tiles, (i) => down[i] === 1 && Math.abs(tiles[i].mid[0]) < reach);
  const mid = (l) => tiles[ground.nodes[l]].mid;
  const snake = new Snake(ground.adj, {
    seed: 3,
    startLen: layout.start.length,
    maxLen: layout.start.length,
    growAt: Infinity,
    far: 1,
    weight: (l, head) => F.aheadWeight(layout, mid(head), mid(l), reach),
  });
  let best = null;
  for (let n = 0; n < 900; n++) {
    snake.step();
    const [x, y] = mid(snake.head);
    const far = Math.hypot(x - layout.start.at[0], y - layout.start.at[1]);
    const route = snake.path().length;
    if (n > 60 && route >= 5 && route <= 9 && (!best || far < best.far))
      best = { far, body: snake.body.map((l) => ground.nodes[l]), food: ground.nodes[snake.food], route: snake.path().map((l) => ground.nodes[l]) };
  }
  console.log(`  ${ground.nodes.length} tiles for the snake on the narrowest screen, head ${best.far.toFixed(0)} cells off`);
  return best;
}

mkdirSync("public/floor", { recursive: true });
const starts = {};
for (const [name, layout] of Object.entries(F.LAYOUTS)) {
  const tiles = F.allTiles(layout);
  const { body, food, route } = startOf(layout, tiles);
  const look = F.newLook(tiles.length);
  body.forEach((k, i) => (look.order[k] = i));
  look.length = body.length;
  route.forEach((k) => (look.route[k] = 1));
  look.food[food] = 1;
  const cols = layout.width;
  const left = -cols / 2;
  const codes = (rows) => {
    const view = { ids: F.raster(tiles, left, cols, rows), cols, rows, left, down: F.lay(layout, tiles, rows), tiles };
    const out = new Uint8Array(cols * rows);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) out[y * cols + x] = F.cell(view, look, x, y);
    return out;
  };
  const rows = layout.ends.at(-1) - F.LIP;
  const all = codes(layout.ends.at(-1));
  const view = { ids: F.raster(tiles, left, cols, rows), cols };
  for (const [x, y, code] of F.marks(F.startFace(tiles, body, food)))
    if (F.onFace(view, look, x - left, y)) all[y * cols + x - left] = code;
  // The fruit is an inline SVG, because it changes with the season.
  const [hx, hy] = tiles[food].heart.map(Math.floor);
  for (let y = hy - 4; y <= hy + 4; y++) for (let x = hx - 4; x <= hx + 4; x++) all[y * cols + x - left] = 0;
  const part = (from, n, f) => uri(cols, n, all.subarray(from * cols, (from + n) * cols).map(f));
  const only = (code) => (c) => (c === code ? 255 : 0);
  const css = [
    `.floor-t{mask-image:${await part(0, rows, (c) => F.STRENGTH[c] ?? 0)}}`,
    `.floor-a{mask-image:${await part(0, rows, only(F.ACCENT))}}`,
    `.floor-s{mask-image:${await part(0, rows, only(F.SIGNAL))}}`,
    `.floor-k{mask-image:${await part(0, rows, only(F.INK))}}`,
    `.floor-w{mask-image:${await part(0, rows, only(F.SHINE))}}`,
    `.floor{--w:${cols};--h:${rows};--fx:${hx - 4};--fy:${hy - 4}}`,
  ];
  const lips = {};
  for (const end of layout.ends) {
    const c = codes(end);
    const top = (end - F.LIP) * cols;
    if (end !== layout.ends.at(-1) && codes(layout.ends.at(-1)).subarray(0, top).some((v, i) => v !== c[i])) throw new Error(`the floor above the lip changes at ${end}`);
    lips[end] = await uri(cols, F.LIP, c.subarray(top).map((v) => F.STRENGTH[v] ?? 0));
  }
  css.push(`.floor{${Object.entries(lips).map(([end, src]) => `--e${end}:${src}`).join(";")}}`);
  let floor = "";
  for (const s of F.SCREENS) {
    floor = s.floor ?? floor;
    if (floor !== name) continue;
    const rule = `.floor-e{mask-image:var(--e${s.rows})}`;
    css.push(s.media ? `@media ${s.media}{${rule}}` : rule);
  }
  const text = css.join("\n");
  writeFileSync(`public/floor/${name}.css`, text);
  starts[name] = { body, food, v: createHash("sha256").update(text).digest("hex").slice(0, 8) };
  console.log(`floor/${name}.css: ${text.length} bytes`);
}
writeFileSync("src/content/floor.json", JSON.stringify(starts) + "\n");
