// Colored ASCII art for the stage: the turkey under the first screen.
// The build puts this file (without "export") at the start of dist/app.js, so stage.js can call it.
// A frame is { t: [rows of characters], k: [rows of color codes] }. Code "." is no color.
// The codes 0 to 9 and a to c select a color of the palette in stage.js.

// Shapes in square units: x from 0 to W, y from 0 to 2H (a cell is twice as tall as it is wide).
// Each shape is f(x, y), which gives [character, color] or null. Later shapes are on top.
export const ell = (cx, cy, rx, ry, paint) => (x, y) => {
  const u = (x - cx) / rx;
  const v = (y - cy) / ry;
  const d = u * u + v * v;
  return d <= 1 ? paint(u, v, d, x, y) : null;
};
export const seg = (x1, y1, x2, y2, w, ch, k) => (x, y) => {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(
    0,
    Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)),
  );
  const ex = x1 + t * dx - x;
  const ey = y1 + t * dy - y;
  return ex * ex + ey * ey <= w * w
    ? [typeof ch === "function" ? ch(dx, dy) : ch, k]
    : null;
};
export const slant = (dx, dy) =>
  Math.abs(dx) < Math.abs(dy) * 0.4 ? "|" : dx * dy > 0 ? "\\" : "/";

// Sample the shapes at the center of each cell. dir -1 draws the mirror image.
export function raster(shapes, W, H, dir) {
  const t = [];
  const k = [];
  for (let r = 0; r < H; r++) {
    let tr = "";
    let kr = "";
    for (let c = 0; c < W; c++) {
      const x0 = dir > 0 ? c + 0.5 : W - c - 0.5;
      const y0 = r * 2 + 1;
      let hit = null;
      for (const s of shapes) hit = s(x0, y0) || hit;
      if (!hit) {
        // Soft edge: if the cell center is empty, look at the four corners of the cell.
        let m = 0;
        let edge = null;
        [
          [-0.3, -0.6],
          [0.3, -0.6],
          [-0.3, 0.6],
          [0.3, 0.6],
        ].forEach(([ox, oy], i) => {
          let h = null;
          for (const s of shapes)
            h = s(x0 + (dir > 0 ? ox : -ox), y0 + oy) || h;
          if (h) {
            m |= 1 << i;
            edge = h;
          }
        });
        // Bits: 1 top left, 2 top right, 4 bottom left, 8 bottom right.
        if (m) hit = [" '''.)//.\\(\\.\\/o".charAt(m), edge[1]];
      }
      let ch = hit ? hit[0] : " ";
      if (dir < 0)
        ch = { "/": "\\", "\\": "/", "(": ")", ")": "(", ">": "<" }[ch] || ch;
      tr += ch;
      kr += hit && ch !== " " ? hit[1] : ".";
    }
    t.push(tr);
    k.push(kr);
  }
  return { t, k };
}

// The turkey. pose: 0 to 3 are walk steps, 4 and 5 are peck steps. dir: 1 faces right, -1 faces left.
export function turkey(pose, dir) {
  const walk = pose < 4;
  const peck = pose === 5 ? 1 : pose === 4 ? 0.5 : 0;
  const step = walk ? [0, 1, 0, -1][pose] : 0;
  // The tail fan: feathers that spread from a point behind the body.
  const tcx = 15;
  const tcy = 25;
  const tail = (x, y) => {
    const dx = x - tcx;
    const dy = y - tcy;
    const r = Math.hypot(dx, dy) / 21;
    const a = Math.atan2(dy, dx);
    if (r > 1 || a > -0.05 || a < -Math.PI + 0.05) return null;
    const f = ((-a - 0.05) / (Math.PI - 0.1)) * 9;
    const i = Math.floor(f);
    const e = f - i;
    // Round feather ends.
    if (r > 0.9 - 0.12 * Math.abs(e - 0.5) * 2 + 0.06) return null;
    const ch =
      Math.abs(dx) < Math.abs(dy) * 0.35 ? "|" : dx * dy > 0 ? "\\" : "/";
    if (e < 0.1 || e > 0.92) return [ch, "0"];
    if (r > 0.8) return ["o", "5"];
    if (r > 0.72) return ["=", i % 2 ? "0" : "3"];
    if (r > 0.6) return [ch, i % 2 ? "2" : "3"];
    return [ch, i % 2 ? "1" : "2"];
  };
  const body = ell(19, 29.5, 12, 9, (u, v, d, x, y) => {
    const l = 0.55 - 0.35 * u - 0.45 * v - 0.25 * d;
    const row = Math.floor(y / 2);
    const scale = (Math.floor(x) + row) % 2 ? "v" : "w";
    if (d > 0.82)
      return [
        Math.abs(v) > Math.abs(u) * 1.3
          ? v < 0
            ? "~"
            : "_"
          : u < 0
            ? "("
            : ")",
        "0",
      ];
    // Rows of small feathers. The light comes from the top left.
    return [l > 0.78 ? "o" : scale, l > 0.62 ? "2" : l > 0.36 ? "1" : "0"];
  });
  const wing = ell(18, 29, 7.5, 5, (u, v, d) =>
    d > 0.7
      ? [v < 0 ? "~" : "_", "0"]
      : [v < 0.2 ? ")" : "/", v < -0.3 ? "2" : "0"],
  );
  // Neck and head. The head goes down and forward to peck.
  const hx = 32 + 5 * peck;
  const hy = 14 + 21 * peck;
  const neck = seg(27, 26, hx - 0.5, hy + 2, 2.3, slant, "6");
  const head = ell(hx, hy, 3.2, 3.6, (u) => [
    u > 0.2 ? ")" : u < -0.5 ? "(" : "o",
    "6",
  ]);
  const eye = ell(hx + 0.9, hy - 0.8, 0.7, 0.8, () => ["@", "8"]);
  const beak = seg(hx + 2.4, hy, hx + 4.6, hy + 0.6 + 2 * peck, 0.9, ">", "7");
  const snood = seg(hx + 2.2, hy - 1.6, hx + 3.6, hy + 3.5, 0.75, "S", "4");
  const wattle = ell(hx + 0.9, hy + 4.2, 1.4, 2.6, (u, v) => [
    v > 0.3 ? "U" : "u",
    "4",
  ]);
  // Legs. Each walk step moves the feet.
  const fy = 43;
  const lx = 16 + 3 * step;
  const rx = 22 - 3 * step;
  const leg = (x0, x1) => seg(x0, 37, x1, fy - 1, 0.95, slant, "7");
  const foot = (x1) => (x, y) =>
    y > fy - 1.4 && y <= fy && Math.abs(x - x1) < 2.4
      ? [x < x1 - 0.7 ? "_" : x > x1 + 0.7 ? "_" : "^", "7"]
      : null;
  return raster(
    [
      tail,
      leg(17, lx),
      leg(21, rx),
      foot(lx),
      foot(rx),
      body,
      wing,
      neck,
      head,
      eye,
      wattle,
      snood,
      beak,
    ],
    46,
    22,
    dir,
  );
}
