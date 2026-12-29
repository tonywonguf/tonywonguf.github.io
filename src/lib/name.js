// The letters of the name on the first screen: one round line of even weight, set in cells. No DOM.
// The build makes a small font from them (scripts/floor-data.mjs), so the name stays text.
//
// There are two sizes of the same drawing, because a cell is never scaled: one for the two lines of
// the tall floor and one for the single line of the wide floor. All lengths are in cells, and y = 0
// is the top of a capital.

// em: the font size. line: the thickness. cap and low: the height of a capital and of a small letter.
// drop: how far y and g go below the line. bar, wide: the width of T and W. gap: between two stems.
// space: the width of a space. plain: the size, in percent, at which Arial gives the words the same width.
export const SIZES = {
  tall: { em: 40, line: 6, cap: 30, low: 21, drop: 9, bar: 26, wide: 37, gap: 3, space: 11, plain: 94.3 },
  wide: { em: 54, line: 8, cap: 39, low: 27, drop: 12, bar: 34, wide: 47, gap: 4, space: 15, plain: 91.7 },
};
export const LETTERS = "TonyWg";

/** Points on a quarter turn or more around (x, y), from the angle a to b in degrees. */
const turn = (x, y, r, a, b) =>
  Array.from({ length: 33 }, (_, i) => {
    const t = ((a + ((b - a) * i) / 32) * Math.PI) / 180;
    return [x + r * Math.cos(t), y + r * Math.sin(t)];
  });

/** The middle lines of a letter, the width that it takes, and the way to the next letter. */
export function lines(c, { line, cap, low, drop, bar, wide, gap }) {
  const h = line / 2; // from the middle of the line to its edge
  const base = cap - h;
  const top = cap - low + h;
  const [l, r] = [h, low - h]; // the two stems of a small letter
  const half = (r - l) / 2;
  const [mx, my] = [l + half, base - half];
  const ring = [turn(mx, my, half, 0, 360)];
  // The stem on the right goes below the line and turns to the left. y and g share it.
  const hook = (drop + h) / 2;
  const tail = [[r, top], ...turn(r - hook, cap + drop - h - hook, hook, 0, 90), [l + h, cap + drop - h]];
  const stems = low + gap; // a stem beside a stem: the full gap
  const round = low + gap - 1; // a round side looks farther away
  return {
    T: { paths: [[[h, h], [bar - h, h]], [[bar / 2, h], [bar / 2, base]]], width: bar, step: bar - gap - 1 },
    o: { paths: ring, width: low, step: round },
    n: { paths: [[[l, top], [l, base]], [...turn(mx, top + half, half, 180, 360), [r, base]]], width: low, step: stems },
    y: { paths: [[[l, top], ...turn(mx, my, half, 180, 0)], tail], width: low, step: low },
    W: { paths: [[[h, h], [wide * 0.28, base], [wide / 2, h + Math.round(line * 0.8)], [wide * 0.72, base], [wide - h, h]]], width: wide, step: wide - 1 },
    g: { paths: [...ring, tail], width: low, step: low },
  }[c];
}

/** The distance from a point to a line from a to b. */
function away([x, y], [ax, ay], [bx, by]) {
  const [dx, dy] = [bx - ax, by - ay];
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

const PARTS = [1, 3, 5, 7].map((n) => n / 8); // the points in a cell that say how full it is

/** The cells of a letter, as rows of # and ".", from the top of a capital down. A cell that is half full counts. */
export function letter(c, size) {
  const { paths, width, step } = lines(c, size);
  const inside = (p) => paths.some((path) => path.some((b, i) => i > 0 && away(p, path[i - 1], b) <= size.line / 2));
  const rows = Array.from({ length: size.cap + size.drop }, (_, y) =>
    Array.from({ length: width }, (_, x) => (PARTS.flatMap((v) => PARTS.map((u) => inside([x + u, y + v]))).filter(Boolean).length >= 8 ? "#" : ".")).join(""),
  );
  return { rows, step };
}
