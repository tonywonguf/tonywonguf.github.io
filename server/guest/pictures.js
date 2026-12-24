// The check of the drawing. The model reads words only, so this is the only check of a picture.
import { COLS, INKS, ROWS } from "../../src/lib/mark.js";
import { shortHash } from "../../src/lib/pow.js";

const CHANGED = 2; // cells that can be different from a blocked shape
const TURNS = [
  (x, y) => [x, y],
  (x, y) => [-x, y],
  (x, y) => [x, -y],
  (x, y) => [-x, -y],
  (x, y) => [y, x],
  (x, y) => [-y, x],
  (x, y) => [y, -x],
  (x, y) => [-y, -x],
];

/** The points [x, y, value] after a turn or a mirror, moved to the corner. */
function turned(points, turn) {
  const moved = points.map(([x, y, value]) => [...turn(x, y), value]);
  const left = Math.min(...moved.map((p) => p[0]));
  const top = Math.min(...moved.map((p) => p[1]));
  return moved.map(([x, y, value]) => [x - left, y - top, value]);
}

/** The `key` of a mark: one hash of its shape and inks for all positions, turns and mirrors. */
export function pictureKey(cells) {
  const points = [...cells].flatMap((ink, i) => (ink ? [[i % COLS, Math.floor(i / COLS), ink]] : []));
  const forms = TURNS.map((turn) => turned(points, turn).map((p) => String.fromCharCode(...p.map((n) => n + 33))).sort().join(""));
  return shortHash(forms.sort()[0]);
}

/** A list entry from rows of "#" and ".": the width, then one number for each row. */
export const shapeEntry = (rows) => [rows[0].length, ...rows.map((row) => [...row].reduce((n, c, x) => n + (c === "#" ? 2 ** x : 0), 0))];

/** The list with all turns and mirrors. Rows are bits: cell x is bit x + 1, with an empty edge. */
export function readShapes(entries) {
  const forms = new Map();
  for (const [width, ...rows] of entries) {
    const points = rows.flatMap((row, y) => Array.from({ length: width }, (_, x) => x).filter((x) => (row >> x) & 1).map((x) => [x, y, 1]));
    for (const turn of TURNS) {
      const form = turned(points, turn);
      const [w, h] = [0, 1].map((side) => Math.max(...form.map((p) => p[side])) + 1);
      const bits = Array(h + 2).fill(0);
      for (const [x, y] of form) bits[y + 1] |= 2 << x;
      if (w <= COLS && h <= ROWS) forms.set(bits.join(), { w, h, bits });
    }
  }
  return [...forms.values()];
}

function ones(n) {
  let sum = 0;
  for (let rest = n; rest; rest &= rest - 1) sum++;
  return sum;
}

/** True when the shape is in these rows with its empty edge, and 2 cells or fewer are different. */
function hasShape(rows, { w, h, bits }) {
  const window = 2 ** (w + 2) - 1;
  for (let top = 0; top <= ROWS - h; top++)
    for (let left = 0; left <= COLS - w; left++) {
      let different = 0;
      for (let y = 0; y < h + 2 && different <= CHANGED; y++) different += ones(((rows[top + y] >> left) & window) ^ bits[y]);
      if (different <= CHANGED) return true;
    }
  return false;
}

/** True when the painted cells, one ink, a set of inks or the hole in a drawing has a listed shape. */
export function hasListedShape(cells, shapes) {
  const seen = new Set();
  for (let inks = 1; inks < 2 ** INKS - 1; inks++) {
    const rows = Array(ROWS + 2).fill(0);
    cells.forEach((ink, i) => {
      if ((inks >> ink) & 1) rows[Math.floor(i / COLS) + 1] |= 2 << (i % COLS);
    });
    const key = rows.join();
    if (seen.has(key)) continue;
    seen.add(key);
    if (shapes.some((shape) => hasShape(rows, shape))) return true;
  }
  return false;
}
