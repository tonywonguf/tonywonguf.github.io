// The geometry of a step into a scene: which part of the picture fills the screen, and where
// that part is on the page before the step.

// The cell of the picture that the visitor walks to.
const FOCUS = {
  kumodesu: { wide: [306, 90], narrow: [108, 88] },
  murmel: { wide: [306, 104], narrow: [108, 106] },
  saola: { wide: [226, 92], narrow: [66, 96] },
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * Where the visitor stands after the step. size: the CSS px of one cell there.
 * @returns x and y: the cell in the upper left corner of the screen; w and h: the picture in
 *   cells, high enough for the screen.
 */
export function cropOf(id, kind, [w, h], [vw, vh], size) {
  const cols = Math.ceil(vw / size), rows = Math.ceil(vh / size);
  // The words are below the picture. In each other case they are at the right of it (site.css).
  const below = vw <= 640 && vh >= vw;
  // A phone that lies shows few rows: a little more of the upper part, so the head of an animal is not cut.
  const low = rows < 80;
  const [fx, fy] = FOCUS[id][kind];
  const x = Math.round(fx - cols * (below ? 0.5 : 0.32)), y = Math.round(fy - rows * (below ? 0.22 : low ? 0.62 : 0.5));
  const at = { x: cols < w ? clamp(x, 0, w - cols) : x, y: rows < h ? clamp(y, 0, h - rows) : Math.max(0, y) };
  return { ...at, w, h: Math.max(h, at.y + rows), size };
}
/** The transform that puts the picture on its place in the page. r: the box of the picture there. */
export function stepFrom(r, w, k) {
  const c = r.width / w;
  return `translate(${r.left + k.x * k.size}px, ${r.top + k.y * k.size}px) scale(${c / k.size})`;
}
