// How each scene builds itself while it comes in: the spider spins its web ring by ring, the
// marmots dig their rooms from the top down, and the desk is laid tile by tile.
import { threshold } from "../dither.js";

/** How much of a scene is built. top: its upper edge on the screen. high: the height of the screen. */
export const built = (top, high) => Math.max(0, Math.min(1, (high * 0.94 - top) / (high * 0.62)));

const clamp = (v) => Math.max(0, Math.min(1, v));
const hash = (x, y) => Math.abs(Math.sin(x * 127.1 + y * 311.7) * 43758.5453) % 1;

/** For each cell the moment (0 to 250) at which it shows. 0 is always there. */
export function order(id, L) {
  const out = new Uint8Array(L.w * L.h);
  const at = {
    kumodesu(x, y) {
      const [hx, hy] = L.hub, dx = (x - hx) / L.rx, dy = (y - hy) / L.ry, d = Math.hypot(dx, dy);
      if (d > 1.02 || d < 0.3) return 0;
      const turn = (Math.atan2(dy, dx) / (Math.PI * 2) + 1.25) % 1;
      return clamp((Math.floor((d - 0.3) * 9 - turn) + turn + 1) / 8);
    },
    murmel(x, y) {
      const d = y - L.top(x);
      return d < 2 ? 0 : clamp((d - 2) / (L.deep + L.room[1] * 2) + (threshold(x, y) - 0.5) * 0.12);
    },
    saola(x, y) {
      const bx = Math.floor(x / 14), by = Math.floor(y / 14);
      return y > L.floor - 2 ? 0 : clamp((1 - y / L.floor) * 0.62 + hash(bx, by) * 0.4);
    },
  }[id];
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) out[y * L.w + x] = Math.round(at(x, y) * 250);
  return out;
}
/** Clear the cells that are not built yet. */
export function hold(a, when, u) {
  const n = Math.floor(u * 251);
  for (let i = 0; i < a.length; i++) if (when[i] > n) a[i] = 0;
}
