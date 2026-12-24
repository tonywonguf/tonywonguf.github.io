// The picture check. A picture that moves, turns or mirrors keeps the same hash.
import { COLS, INKS } from "../../src/lib/mark.js";
import { shortHash } from "../../src/lib/pow.js";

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

/** One hash for all positions, turns and mirrors of a list of points [x, y, value]. */
function patternHash(points) {
  const forms = TURNS.map((turn) => {
    const moved = points.map(([x, y, value]) => [...turn(x, y), value]);
    const left = Math.min(...moved.map((p) => p[0]));
    const top = Math.min(...moved.map((p) => p[1]));
    return moved.map(([x, y, value]) => String.fromCharCode(33 + x - left, 33 + y - top, 33 + value)).sort().join("");
  });
  return shortHash(forms.sort()[0]);
}

const pointsOf = (cells, value) =>
  [...cells].flatMap((ink, i) => (value(ink) ? [[i % COLS, Math.floor(i / COLS), value(ink)]] : []));

/** The `key` of a mark: its shape and its inks. */
export const pictureKey = (cells) => patternHash(pointsOf(cells, (ink) => ink));

/** The entry for the list of blocked pictures: the shape of the painted cells in any ink. */
export const shapeHash = (cells) => patternHash(pointsOf(cells, (ink) => (ink ? 1 : 0)));

/** True when the painted cells, one ink, a set of inks or the hole in a drawing has a listed shape. */
export function hasListedShape(cells, list) {
  if (!list.size) return false;
  for (let inks = 1; inks < 2 ** INKS - 1; inks++) {
    const points = pointsOf(cells, (ink) => (inks >> ink) & 1);
    if (points.length && list.has(patternHash(points))) return true;
  }
  return false;
}
