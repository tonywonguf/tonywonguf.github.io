// The hill of Murmel: a cut through the ground with one shaft and one room for each marmot.
// The board (src/lib/board.js) decides what each marmot does; this file only shows it.
import { grid, put, rect, limb, line, stamp, outline, shine, shineOn, dither, rng, T } from "./pixel.js";
import { MARMOT, MARMOT_WHISTLE, MARMOT_TAIL, SLIP, STUMP, FLOWER } from "./sprites.js";
import { bark, grass } from "./land.js";
import { columnOf } from "../board.js";

export const HILL = {
  wide: { w: 460, h: 176, xs: [212, 306, 400], top: (x) => 89 - 12 * Math.exp(-(((x - 318) / 90) ** 2)) + 34 / (1 + Math.exp((x - 150) / 13)), deep: 46, room: [36, 17] },
  narrow: { w: 216, h: 186, xs: [46, 108, 170], top: (x) => 95 - 5 * Math.cos((x - 108) / 46), deep: 43, room: [27, 16] },
};
const PH = MARMOT.h;
const RISE = 62; // cells each second in the shaft

export function createHill(kind) {
  const L = HILL[kind];
  const ground = (x) => Math.round(L.top(x));
  const h = {
    kind, L, t: 0, ground,
    m: L.xs.map((x, i) => ({
      x, i, y: ground(x) + 22, dx: 0, blink: 1 + i * 1.3, mode: "peek", dir: i === L.xs.length - 1 ? -1 : 1, hold: null, look: 0,
      up: ground(x), room: ground(x) + L.deep + L.room[1] - 5,
    })),
    slips: new Map(), dust: [], notes: [], flowers: [],
  };
  h.bg = earth(h);
  return h;
}

function earth({ L, ground, m }) {
  const g = grid(L.w, L.h);
  const cx = L.w / 2;
  const half = L.kind === "narrow" ? 130 : 214;
  const r = rng(23);
  for (let x = 0; x < L.w; x++) {
    const y0 = ground(x);
    for (let y = y0; y < L.h; y++) {
      const d = y - y0;
      put(g, x, y, d < 2 ? T.snow : d < 5 ? T.g3 : T.g2);
    }
  }
  dither(g, 0, 0, L.w, L.h, T.g3, (x, y) => (y - ground(x) > 4 ? 0.55 - (y - ground(x)) / 34 : 0));
  dither(g, 0, 0, L.w, L.h, T.g1, (x, y) => (y - ground(x) - 22) / 50);
  // The ground goes out in a dither at the lower edge, so the page begins again.
  dither(g, 0, 0, L.w, L.h, 0, (x, y) => (y - (L.h - 20)) / 19);
  dither(g, 0, 0, L.w, L.h, 0, (x, y) => (y > ground(x) - 6 ? (Math.abs(x - cx) - half) / 22 : 0));
  // Stones.
  for (let i = 0; i < L.w / 9; i++) {
    const x = r() * L.w, y = ground(x) + 12 + r() * 70, R = 1.5 + r() * 2.6;
    if (y > L.h - 24 || m.some((q) => Math.abs(q.x - x) < L.room[0] + 6)) continue;
    limb(g, x, y, R, x + 3 + r() * 4, y, R * 0.8, [T.g2, T.g3, T.g4]);
  }
  // Roots.
  for (let i = 0; i < L.w / 22; i++) {
    let x = r() * L.w, y = ground(x) + 3;
    if (m.some((q) => Math.abs(q.x - x) < 20)) continue;
    for (let k = 0; k < 10 + r() * 14; k++) { put(g, x, y, T.g4); y++; x += r() < 0.4 ? (r() < 0.5 ? -1 : 1) : 0; }
  }
  for (const q of m) {
    const y0 = ground(q.x), [rw, rh] = L.room, ry = y0 + L.deep;
    const inside = (x, y) => {
      const wob = Math.round(Math.sin(y * 0.5 + q.i) * 0.8);
      if (y >= y0 && y <= ry && Math.abs(x - q.x + wob) < 14) return true;
      const ex = Math.abs(x - q.x) / rw, ey = (y - ry) / rh;
      return ex ** 4 + ey ** 4 < 1;
    };
    for (let y = y0 - 2; y < ry + rh + 3; y++)
      for (let x = q.x - rw - 3; x <= q.x + rw + 3; x++) {
        if (inside(x, y)) { put(g, x, y, T.hole); continue; }
        if (y > y0 && (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1))) put(g, x, y, inside(x, y - 1) ? T.g5 : T.g4);
      }
  }
  // The low light of the season on the wall of each hole that looks to the lower right.
  shine(g, 1, 4, T.hole);
  for (const q of m) {
    const y0 = ground(q.x), [rw, rh] = L.room, ry = y0 + L.deep;
    // A bed of hay, a lamp that is out, and food for the winter.
    const floor = ry + rh - 2;
    for (let k = 0; k < 46; k++) {
      const x = q.x - rw + 6 + r() * 15, y = floor - r() * 5 * (1 - Math.abs(x - q.x + rw - 13) / 11);
      line(g, x, y, x + 3, y - 1 + Math.round(r() * 2), k % 3 ? T.g3 : T.g4);
    }
    rect(g, q.x - rw + 7, ry - 6, 2, 3, T.g4);
    put(g, q.x - rw + 7, ry - 7, T.g3);
    for (const [dx, dy] of [[12, 0], [16, 0], [14, -3]]) { rect(g, q.x + dx, floor - 2 + dy, 3, 3, T.g4); put(g, q.x + dx + 1, floor - 3 + dy, T.g5); put(g, q.x + dx, floor - 2 + dy, T.g5); }
    // The mound of earth beside the hole.
    const heap = grid(L.w, L.h);
    for (const s of [-1, 1]) limb(heap, q.x + s * 16, y0 + 1, 3.6, q.x + s * 24, y0 + 2, 1.8, [T.g2, T.g3, T.g4, T.g5], 0.8);
    stamp(g, shine(heap), 0, 0);
  }
  // The tree of the web stands on this hill.
  if (L.w > 300) {
    const t = grid(L.w, L.h);
    const ramp = [T.g2, T.g3, T.g3, T.g4];
    limb(t, 440, -30, 15, 440, ground(440) - 8, 17, ramp);
    limb(t, 432, ground(432) - 9, 7, 423, ground(423), 2.4, ramp);
    bark(t, 6);
    outline(shineOn(t));
    for (let x = 0; x < L.w; x++) for (let y = ground(x) + 2; y < L.h; y++) t.a[y * L.w + x] = 0;
    stamp(g, t, 0, 0);
  }
  for (let i = 0; i < L.w / 26; i++) {
    const x = Math.floor(r() * L.w);
    if (m.some((q) => Math.abs(q.x - x) < 28) || x > 420) continue;
    put(g, x, ground(x) - 2, T.g5); put(g, x, ground(x) - 1, T.g5);
    rect(g, x - 1, ground(x) - 5, 3, 3, T.bloom);
    put(g, x, ground(x) - 4, T.g2);
  }
  grass(g, (x) => (m.some((q) => Math.abs(q.x - x) < 27) ? -9 : ground(x) - 1), 0, L.w, 31);
  return g;
}

/** Where each open thing of the board shows: one bubble for each marmot, the oldest first. */
export function bubbles(h, board) {
  return h.m.map((m, i) => {
    const mine = board.tasks.filter((t) => home(h, board, t) === i);
    const first = (col) => mine.find((t) => columnOf(t) === col);
    // The words of a new task stay in view until its marmot has the slip.
    return first("needs-you") ?? first("review") ?? first("ready") ?? mine.find((t) => columnOf(t) === "progress" && m.hold !== t.id) ?? null;
  });
}
export const working = (h, board, i) => board.tasks.find((t) => board.agents[i].task === t.id) ?? null;

/** The hole at which a task lies: its agent, or the marmot that will be free first. */
export function home(h, board, t) {
  if (t.agent) return board.agents.findIndex((a) => a.name === t.agent);
  const s = h.slips.get(t.id);
  if (s) return s.i;
  const ready = board.tasks.filter((x) => columnOf(x) === "ready" && h.slips.has(x.id)).map((x) => h.slips.get(x.id).i);
  const load = board.agents.map((a, i) => (a.task === null ? 0 : 2) + ready.filter((k) => k === i).length * 1.5 + i * 0.1);
  return load.indexOf(Math.min(...load));
}

/** Where a slip lies: beside the hole, on the side of the middle of the picture. */
const lie = (m, t) => m.x + m.dir * (20 + ((t.id * 5) % 8));

export function puff(h, x, y, n, t = T.g5) {
  for (let i = 0; i < n; i++) h.dust.push({ x, y, vx: (i / Math.max(1, n - 1) - 0.5) * 46, vy: -18 - ((i * 37) % 26), t: 0.42, c: t });
}

export function stepHill(h, board, dt, { jump = false } = {}) {
  h.t += dt;
  // The slips that lie on the grass or fall to it.
  for (const t of board.tasks) {
    const col = columnOf(t);
    let s = h.slips.get(t.id);
    if (!s) {
      const i = home(h, board, t);
      s = { i, x: lie(h.m[i], t), y: jump ? h.m[i].up : -12, vy: 0 };
      h.slips.set(t.id, s);
    }
    if (t.agent) {
      const k = board.agents.findIndex((a) => a.name === t.agent);
      if (k !== s.i) { s.i = k; s.x = lie(h.m[k], t); }
    }
    s.show = col === "ready" || col === "review" || (col === "progress" && h.m[s.i].hold !== t.id && h.m[s.i].mode === "fetch");
    const floor = h.ground(s.x) + 1;
    if (jump) s.y = floor;
    else if (s.y < floor) {
      s.vy += 420 * dt;
      s.y = Math.min(floor, s.y + s.vy * dt);
      if (s.y === floor) { puff(h, s.x, floor - 1, 5); s.vy = 0; }
    }
    if (col === "done" && !s.done) {
      s.done = true;
      const n = h.flowers.filter((f) => f.i === s.i).length;
      h.flowers.push({ i: s.i, x: h.m[s.i].x + h.m[s.i].dir * [28, -29, 34, -35, 31, -32][n % 6], t: jump ? -9 : h.t });
    }
  }
  h.m.forEach((m, i) => {
    m.blink -= dt;
    if (m.blink < -0.12) m.blink = 1.8 + ((h.t * 5.7 + i) % 3);
    const task = working(h, board, i);
    const col = task && columnOf(task);
    let goal = m.up + 20, next = "peek"; // the head looks out of the hole
    if (task && m.hold !== task.id) { goal = m.up; next = "fetch"; }
    else if (col === "needs-you") { goal = m.up; next = "whistle"; }
    else if (col === "progress") { goal = m.room; next = "work"; }
    else if (!task && m.hold !== null) { goal = m.up; next = "lay"; }
    else if (!jump) {
      next = idle(h.t, i);
      if (next === "dig") goal = m.room;
      if (next === "wave") goal = m.up;
      // It looks to one side, then to the other.
      m.look = next === "peek" ? [0, 1, 1, 0, -1, -1][Math.floor(h.t * 1.3 + i * 2) % 6] : 0;
    }
    if (task) m.look = 0;
    m.mode = next;
    const d = goal - m.y;
    const v = jump ? 1e5 : RISE * (next === "peek" || next === "dig" ? 0.8 : 2.2);
    m.moving = Math.abs(d) > 0.5;
    m.y = m.moving ? m.y + Math.sign(d) * Math.min(Math.abs(d), v * dt) : goal;
    const there = Math.abs(goal - m.y) < 0.5;
    if (next === "fetch") {
      const s = h.slips.get(task.id);
      const on = s && s.y >= h.ground(s.x);
      m.dx = there ? step(m.dx, on ? 7 : 3, dt, jump) : 0;
      if (there && on && m.dx >= 7) m.hold = task.id;
    } else if (next === "lay") {
      if (there) m.dx = step(m.dx, 7, dt, jump);
      if (there && m.dx >= 7) { m.hold = null; m.cheer = h.t; }
    } else if (m.dx) {
      m.dx = step(m.dx, 0, dt, jump);
      if (m.dx > 0.5 && next === "work") m.y = Math.min(m.y, m.up);
    }
    if (next === "whistle" && there && !jump && h.t - (m.blow ?? -9) > 1.7) { m.blow = h.t; }
    if (next === "work" && there && !jump && Math.floor(h.t * 6) !== Math.floor((h.t - dt) * 6) && Math.floor(h.t * 6) % 2) {
      h.dust.push({ x: m.x + 12, y: m.y - 11, vx: 10 + ((h.t * 91) % 14), vy: -26, t: 0.3, c: T.light });
    }
  });
  h.m.forEach((m) => {
    if (m.mode !== "dig" || m.moving || Math.floor(h.t * 7) === Math.floor((h.t - dt) * 7)) return;
    const side = Math.floor(h.t * 7) % 2 ? 1 : -1;
    h.dust.push({ x: m.x + side * 9, y: m.y - 4, vx: side * (16 + ((h.t * 53) % 16)), vy: -40, t: 0.36, c: T.g5 });
  });
  for (const p of h.dust) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 130 * dt; p.t -= dt; }
  h.dust = h.dust.filter((p) => p.t > 0);
}
/** What a marmot does with no task: it looks around, digs its room deeper, and waves. */
export function idle(t, i) {
  const at = (t + i * 3.7) % 11;
  return at < 4.6 ? "peek" : at < 9 ? "dig" : at < 10.6 ? "wave" : "peek";
}
const step = (v, to, dt, jump) => (jump ? to : v < to ? Math.min(to, v + 34 * dt) : Math.max(to, v - 34 * dt));

const box = grid(52, 48);
function paintMarmot(g, h, m) {
  box.a.fill(0);
  const bx = 15, top = 8;
  const walk = m.dx % 7 > 0.4;
  const blow = m.mode === "whistle" && h.t - (m.blow ?? -9) < 0.62;
  const cheer = h.t - (m.cheer ?? -9) < 0.5;
  const breath = Math.floor(h.t * 1.4 + m.i * 0.5) % 2;
  const s = blow ? MARMOT_WHISTLE : MARMOT;
  const lift = blow ? MARMOT_WHISTLE.h - PH : 0;
  const wag = Math.floor(h.t * (m.mode === "whistle" ? 5 : 1.1) + m.i) % 2;
  stamp(box, MARMOT_TAIL, bx - 5, top + 16 + wag, {});
  stamp(box, s, bx, top - lift);
  const hy = top - lift + (blow ? 1 : 0);
  if (!blow && m.blink < 0) for (const e of [5, 14]) { rect(box, bx + e, hy + 6, 2, 3, T.body); rect(box, bx + e, hy + 7, 2, 1, T.ink); }
  else if (!blow) for (const e of [5, 14]) {
    if (m.look) { rect(box, bx + e, hy + 6, 2, 3, T.body); rect(box, bx + e + m.look, hy + 6, 2, 3, T.ink); }
    put(box, bx + e + m.look, hy + 6, T.light);
  }
  // The arms: on the belly, up with a slip, or at the work.
  const arm = (side, x1, y1) => {
    const x0 = bx + 10 + side * 8;
    limb(box, x0, top + 17, 2.2, bx + 10 + x1, top + y1, 1.7, [T.deep, T.shade, T.shade]);
    rect(box, bx + 10 + x1 - 1, top + y1 - 1, 2, 2, T.deep);
  };
  if (m.hold !== null && m.mode !== "work" && !cheer) {
    rect(box, bx + 4, top + 15, SLIP.w + 2, SLIP.h + 2, T.ink);
    stamp(box, SLIP, bx + 5, top + 16);
    arm(-1, -6, 20); arm(1, 6, 20);
  } else if (m.mode === "work" && !m.moving) {
    const hit = Math.floor(h.t * 6 + m.i) % 2;
    arm(-1, -5, 20); arm(1, 5, hit ? 13 : 19);
    limb(box, bx + 15, top + (hit ? 12 : 18), 0.8, bx + 12, top + (hit ? 7 : 21), 0.8, [T.mark]);
  } else if (m.mode === "dig" && !m.moving) {
    const k = Math.floor(h.t * 7) % 2;
    arm(-1, -7, k ? 25 : 17); arm(1, 7, k ? 17 : 25);
  } else if (m.mode === "wave" && !m.moving) {
    arm(-1, -4, 20); arm(1, 11, Math.floor(h.t * 7) % 2 ? 5 : 8);
  } else if (blow || cheer) { arm(-1, -9, 11); arm(1, 9, 11); }
  else { arm(-1, -4, 19 + breath); arm(1, 4, 19 + breath); }
  outline(shine(box));
  const hop = cheer ? -Math.round(Math.sin(((h.t - m.cheer) / 0.5) * Math.PI) * 5) : 0;
  const y = Math.round(m.y) - PH - top + 1 + (walk ? Math.floor(h.t * 9) % 2 : 0) + hop;
  const work = m.mode === "work" && !m.moving;
  stamp(g, box, Math.round(m.x + m.dx * m.dir) - 25, y, work ? { clipY: Math.round(m.y) - 7 } : {});
  if (work) {
    stamp(g, STUMP, m.x - 11, m.y - 9);
    stamp(g, SLIP, m.x - 5, m.y - 13);
  }
  if (blow) {
    const n = Math.floor((h.t - m.blow) * 14);
    for (let k = 0; k < 3; k++) {
      const R = 7 + k * 5 + (n % 3);
      if (n < k * 2) continue;
      for (const side of [-1, 1]) for (let a = -0.5; a <= 0.5; a += 0.09) put(g, m.x + side * (12 + Math.cos(a) * R), y + 16 + Math.sin(a) * R, T.mark);
    }
  }
}

export function paintHill(h, board, g) {
  g.a.set(h.bg.a);
  for (const f of h.flowers) {
    const n = Math.min(FLOWER.h, Math.floor((h.t - f.t) * 26));
    const y = h.ground(f.x) + 1;
    if (n > 0) stamp(g, FLOWER, f.x - 3, y - n, { clipY: y });
  }
  for (const m of h.m) {
    if ((m.mode !== "work" && m.mode !== "dig") || m.moving) continue;
    // A lamp on the wall lights the room while the marmot works.
    const [rw] = h.L.room, y = m.y - 20 + (Math.floor(h.t * 5) % 7 === 0 ? 1 : 0);
    dither(g, m.x - rw + 1, m.y - 25, rw * 2 - 2, 26, T.g3, (X, Y) => (g.a[Y * g.w + X] === T.hole ? 1.02 - Math.hypot(X - m.x + rw - 8, (Y - y) * 1.3) / 34 : 0));
    rect(g, m.x - rw + 6, y - 2, 4, 5, T.ink);
    rect(g, m.x - rw + 7, y - 1, 2, 3, T.light);
  }
  for (const m of h.m) paintMarmot(g, h, m);
  for (const [id, s] of h.slips) {
    if (!s.show || h.m.some((m) => m.hold === id)) continue;
    const l = grid(SLIP.w + 2, SLIP.h + 2);
    stamp(l, SLIP, 1, 1);
    outline(l);
    stamp(g, l, s.x - 6, s.y - SLIP.h - 1);
    const t = board.tasks.find((q) => q.id === id);
    if (t && columnOf(t) === "review") rect(g, s.x - 5, s.y - 6, SLIP.w, 2, T.mark);
  }
  for (const p of h.dust) put(g, p.x, p.y, p.c);
}
