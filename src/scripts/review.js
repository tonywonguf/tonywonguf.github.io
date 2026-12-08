// Palette review page: still dithered snake frames per candidate, picks, and copy.
import { decodeTiles, buildGraph, largestComponent, tileCorners, tileCenter } from "../lib/graph.js";
import { Snake } from "../lib/snake.js";
import { threshold } from "../lib/dither.js";

const W = 96;
const H = 56;

// One shared mask: 0 off, 1 outline, 2 body, 3 head or food. Intensity in the low bits.
async function buildMask() {
  const data = await (await fetch("/field.json")).json();
  const tiles = decodeTiles(data.tiles);
  const E = 4.2; // px per edge unit
  const near = tiles.map((t, i) => [i, tileCenter(t)]).filter(([, [x, y]]) => Math.abs(x - 2) < W / E / 2 + 4 && Math.abs(y) < H / E / 2 + 4);
  const sub = near.map(([i]) => tiles[i]);
  const polys = sub.map(tileCorners);
  const adj = buildGraph(sub).adj;
  const region = largestComponent(adj);
  const snake = new Snake(region.adj, { seed: 4, startLen: 6, maxLen: 14 });
  for (let i = 0; i < 90; i++) snake.step();
  const role = new Uint8Array(sub.length);
  snake.body.forEach((l, k) => (role[region.nodes[l]] = k === 0 ? 3 : 2));
  if (snake.food >= 0) role[region.nodes[snake.food]] = 3;
  const inside = (P, x, y) => {
    let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      if (P[i][1] > y !== P[j][1] > y && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
    }
    return c;
  };
  const id = new Int32Array(W * H).fill(-1);
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++) {
      const x = (px - W / 2) / E + 2;
      const y = (py - H / 2) / E;
      for (let k = 0; k < polys.length; k++) if (inside(polys[k], x, y)) { id[py * W + px] = k; break; }
    }
  const mask = new Uint8Array(W * H);
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++) {
      const i = py * W + px;
      const k = id[i];
      if (k < 0) continue;
      const edge = (px + 1 < W && id[i + 1] !== k) || (py + 1 < H && id[i + W] !== k);
      const t = threshold(px, py);
      const r = role[k];
      if (edge) mask[i] = r ? 0 : 0.5 > t ? 1 : 0;
      else if (r === 3) mask[i] = 0.95 > t ? 3 : 0;
      else if (r === 2) mask[i] = 0.85 > t ? 2 : 0;
    }
  return mask;
}

const hex = (h) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export async function review() {
  const mask = await buildMask();
  const paint = (li) => {
    const t = JSON.parse(li.dataset.tokens);
    const c = li.querySelector("canvas");
    const ctx = c.getContext("2d");
    const img = ctx.createImageData(W, H);
    const cols = [null, [...hex(t.accent), 130], [...hex(t.accent), 255], [...hex(t.signal), 255]];
    for (let i = 0; i < mask.length; i++) {
      const col = cols[mask[i]];
      if (!col) continue;
      img.data.set(col, i * 4);
    }
    ctx.putImageData(img, 0, 0);
  };
  const io = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { paint(e.target); io.unobserve(e.target); }
  }, { rootMargin: "400px" });
  document.querySelectorAll(".pr-card").forEach((li) => io.observe(li));

  const KEY = "palette-picks";
  const out = document.getElementById("out");
  const count = document.getElementById("count");
  let picks = {};
  try { picks = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch {}
  const update = () => {
    const sets = {};
    let n = 0;
    for (const [name, id] of Object.entries(picks)) {
      const input = document.querySelector(`input[name="${name}"][value="${id}"]`);
      if (!input) continue;
      input.checked = true;
      const [season, mode] = name.split("-");
      sets[season] ??= {};
      sets[season][mode] = { pick: id, ...JSON.parse(input.closest(".pr-card").dataset.tokens) };
      n++;
    }
    out.value = JSON.stringify(sets, null, 1);
    count.textContent = `${n} of 8 picked`;
  };
  document.addEventListener("change", (e) => {
    if (e.target.type !== "radio") return;
    picks[e.target.name] = e.target.value;
    try { localStorage.setItem(KEY, JSON.stringify(picks)); } catch {}
    update();
  });
  document.getElementById("copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(out.value); count.textContent += ", copied"; } catch { out.select(); }
  });
  update();
}
