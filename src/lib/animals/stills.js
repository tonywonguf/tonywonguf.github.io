// The first picture of each scene, before a script runs: the build writes it as SVG, and the
// browser starts from the same state, so nothing jumps when the canvas takes over.
import { grid, toPaths } from "./pixel.js";
import { ask, createWeb, paintWeb } from "./web.js";
import { createHill, paintHill, stepHill } from "./hill.js";
import { createDesk, paintDesk } from "./desk.js";
import { createBoard, tick } from "../board.js";
import data from "../../content/animals.json" with { type: "json" };

export const startWeb = (kind, picks, score = []) => {
  const w = createWeb(kind);
  ask(w, score, picks, { jump: true });
  return w;
};
export const startBoard = () => tick(createBoard({ agents: data.murmel.agents, tasks: data.murmel.tasks }), data.murmel.startMs);
export function startHill(kind, board) {
  const h = createHill(kind);
  for (let i = 0; i < 4; i++) stepHill(h, board, 0.001, { jump: true });
  return h;
}

const PAINT = {
  kumodesu: (kind, picks) => { const w = startWeb(kind, picks); w.still = true; const g = grid(w.L.w, w.L.h); paintWeb(w, g); return g; },
  murmel: (kind) => { const b = startBoard(); const h = startHill(kind, b); const g = grid(h.L.w, h.L.h); paintHill(h, b, g); return g; },
  saola: (kind) => { const d = createDesk(kind); const g = grid(d.L.w, d.L.h); paintDesk(d, g); return g; },
};
export function stillSvg(id, kind, picks) {
  const g = PAINT[id](kind, picks);
  const body = toPaths(g).map((p) => `<path fill="var(--pw-${p.tone})" d="${p.d}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g.w} ${g.h}" shape-rendering="crispEdges"><g id="s">${body}</g></svg>`;
}
