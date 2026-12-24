// The first picture of each scene, before a script runs: the build writes it as a PNG, and
// the browser starts from the same state, so nothing jumps when the canvas takes over.
import { grid } from "./pixel.js";
import { ask, createWeb, paintWeb } from "./web.js";
import { createHill, paintHill, stepHill } from "./hill.js";
import { createDesk, paintDesk } from "./desk.js";
import { createBoard, tick } from "../board.js";
import data from "../../content/animals.json" with { type: "json" };

export const startWeb = (kind, picks, score = [], chars = 8) => {
  const w = createWeb(kind);
  ask(w, score, picks, { jump: true, chars });
  return w;
};
export const startBoard = () => tick(createBoard({ agents: data.murmel.agents, tasks: data.murmel.tasks }), data.murmel.startMs);
export function startHill(kind, board) {
  const h = createHill(kind);
  for (let i = 0; i < 4; i++) stepHill(h, board, 0.001, { jump: true });
  return h;
}

const PAINT = {
  kumodesu: (kind, { picks, score, chars }) => { const w = startWeb(kind, picks, score, chars); w.still = true; const g = grid(w.L.w, w.L.h); paintWeb(w, g); return g; },
  murmel: (kind) => { const b = startBoard(); const h = startHill(kind, b); const g = grid(h.L.w, h.L.h); paintHill(h, b, g); return g; },
  saola: (kind) => { const d = createDesk(kind); const g = grid(d.L.w, d.L.h); paintDesk(d, g); return g; },
};
export const still = (id, kind, first) => PAINT[id](kind, first);
