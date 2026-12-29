// The still picture of the first screen, made by the same code as the live floor.
// Writes public/floor/tall.css and wide.css (masks as data URIs, so the first paint has them)
// and src/content/floor.json (the start of the snake).
import { mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import * as F from "../src/lib/floor.js";
import { Snake } from "../src/lib/snake.js";
import { maskPng } from "./png.mjs";
import { nameFont } from "./pixel-font.mjs";
import { SIZES } from "../src/lib/name.js";

const uri = (cols, rows, cells) => `url(data:image/png;base64,${maskPng(cols, rows, cells).toString("base64")})`;

// Play from a fixed seed, and take the moment when the head is nearest to the wanted place,
// with the snake, the route and the food on tiles that the narrowest screen has too, and a
// way out for the snake there.
function startOf(layout, tiles) {
  const down = F.lay(layout, tiles, layout.ends[0]);
  const groundOf = (half) => F.playground(tiles, (i) => down[i] === 1 && F.inside(tiles[i], half));
  const half = layout.usual / 2;
  const ground = groundOf(half);
  const narrow = groundOf(layout.narrow / 2);
  const mid = (l) => tiles[ground.nodes[l]].mid;
  const snake = new Snake(ground.adj, {
    seed: 3,
    startLen: layout.start.length,
    maxLen: layout.start.length,
    growAt: Infinity,
    far: 1,
    weight: (l, head) => F.aheadWeight(layout, mid(head), mid(l), half),
  });
  const shown = (l) => narrow.local.has(ground.nodes[l]);
  const off = (l, [x, y]) => Math.hypot(mid(l)[0] - x, mid(l)[1] - y);
  const small = new Snake(narrow.adj, { startLen: 3 });
  const free = (body) => small.reachesTail(body.map((l) => narrow.local.get(ground.nodes[l])));
  const { at, food } = layout.start;
  let best = null;
  for (let n = 0; n < 3000; n++) {
    snake.step();
    const far = off(snake.head, at);
    if (n < 60 || (best && far >= best.far) || !snake.body.every(shown) || !free(snake.body)) continue;
    best = { far, body: snake.body.slice() };
  }
  // The food: the free tile nearest to the wanted place, with a route that all screens show.
  const still = new Snake(ground.adj, { body: best.body, food: 0 });
  const open = ground.nodes.map((_, l) => l).filter((l) => shown(l) && !still.occ[l]);
  open.sort((a, b) => off(a, food) - off(b, food));
  still.food = open.find((l) => {
    still.food = l;
    const route = still.path();
    return route.length >= 4 && route.every(shown);
  });
  const [body, route] = [best.body, still.path()].map((list) => list.map((l) => ground.nodes[l]));
  console.log(`  ${narrow.nodes.length} to ${ground.nodes.length} tiles for the snake, head ${best.far.toFixed(0)} cells off, food after ${route.length}`);
  return { body, food: route.at(-1), route };
}

// Under the light of the season is the plain floor, for the mode that does not show it.
const strength = (code) => F.STRENGTH[code === F.SHADE ? F.SLAB : code === F.RIM ? F.LIPS : code] ?? 0;
const night = (code) => (code === F.RAY || code === F.RIM ? 255 : 0);
const day = (code) => (code === F.RAY || code === F.SHADE ? 255 : 0);

mkdirSync("public/floor", { recursive: true });
const starts = {};
for (const [name, layout] of Object.entries(F.LAYOUTS)) {
  const tiles = F.allTiles(layout);
  const { body, food, route } = startOf(layout, tiles);
  const look = F.newLook(tiles.length, null); // the fruit is an inline SVG: it changes with the season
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
  const [hx, hy] = tiles[food].heart.map(Math.floor);
  const part = (from, n, f) => uri(cols, n, all.subarray(from * cols, (from + n) * cols).map(f));
  const only = (code) => (c) => (c === code ? 255 : 0);
  // Each layer is two pictures, one above the other. Chrome counts the largest picture or text of
  // the page, and one picture of the full floor is larger than the name: then the speed gate fails.
  const half = 4 * Math.floor(rows / 8); // whole screen pixels also at 1.75 for each CSS px, so no seam
  const two = (f) => `${part(0, half, f)},${part(half, rows - half, f)}`;
  const layers = { t: strength, a: only(F.ACCENT), s: only(F.SIGNAL), k: only(F.INK), w: only(F.SHINE), r: night, d: day };
  const css = [
    // The name has the size of its floor. The font is here, so the first paint has the right letters.
    // A browser can need one frame to read it. In that frame Arial stands in with the same widths, so no word moves.
    `@font-face{font-family:Place Name;font-weight:700;font-display:swap;src:url(data:font/woff2;base64,${nameFont(SIZES[name]).toString("base64")})}`,
    `@font-face{font-family:Place Fallback;font-weight:700;src:local(Arial Bold),local(Liberation Sans Bold);size-adjust:${SIZES[name].plain}%}`,
    ...Object.entries(layers).map(([k, f]) => `.floor-${k}{mask-image:${two(f)}}`),
    `.floor>:is(${Object.keys(layers).map((k) => `.floor-${k}`)}){mask-position:0 0,0 calc(${half} * var(--c))}`,
    `.floor{--w:${cols};--h:${rows};--fx:${hx - 4};--fy:${hy - 4}}`,
  ];
  const lips = {};
  for (const end of layout.ends) {
    const c = codes(end);
    const top = (end - F.LIP) * cols;
    if (end !== layout.ends.at(-1) && codes(layout.ends.at(-1)).subarray(0, top).some((v, i) => v !== c[i])) throw new Error(`the floor above the lip changes at ${end}`);
    const lip = (f) => uri(cols, F.LIP, c.subarray(top).map(f));
    lips[`e${end}`] = lip((v) => strength(v));
    lips[`er${end}`] = lip(night);
    lips[`ed${end}`] = lip(day);
  }
  css.push(`.floor{${Object.entries(lips).map(([end, src]) => `--${end}:${src}`).join(";")}}`);
  let floor = "";
  for (const s of F.SCREENS) {
    floor = s.floor ?? floor;
    if (floor !== name) continue;
    const rule = ["e", "er", "ed"].map((k) => `.floor-${k}{mask-image:var(--${k}${s.rows})}`).join("");
    css.push(s.media ? `@media ${s.media}{${rule}}` : rule);
  }
  const text = css.join("\n");
  writeFileSync(`public/floor/${name}.css`, text);
  starts[name] = { body, food, route, v: createHash("sha256").update(text).digest("hex").slice(0, 8) };
  console.log(`floor/${name}.css: ${text.length} bytes`);
}
writeFileSync("src/content/floor.json", JSON.stringify(starts) + "\n");
