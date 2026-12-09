// Pass 9: the dive. A click on a card grows the card's art window into a full view of the
// same live world (cards.js draws it; src/scripts/dive.js wires the dialog). This file holds
// the geometry and the timing, so unit tests can check them without a browser.

/** One art pixel of a world is 2 CSS px, on the card and in the dive. */
export const ART = 2;
/** The grow and the return, in ms (reduced motion: a fade in CSS, no grow). */
export const GROW_MS = 460;
export const SHRINK_MS = 340;

/**
 * The art window of a card on the screen, in CSS px: canvas = the bounding box of the
 * card's .plate-gl canvas, box = the window in plate units [x0, y0, x1, y1] (uWorld),
 * extraW = the canvas width in plate widths (EXTRA_W). The plate is centred in the canvas
 * and lies at z = 0, where the camera maps plate units linearly to the canvas.
 */
export function windowRect(canvas, box, extraW) {
  const k = canvas.width / (2 * extraW); // CSS px per plate unit
  const cx = canvas.left + canvas.width / 2;
  const cy = canvas.top + canvas.height / 2;
  return { x: cx + box[0] * k, y: cy - box[3] * k, w: (box[2] - box[0]) * k, h: (box[3] - box[1]) * k };
}

/** Ease out (cubic): fast start, soft landing. t in 0..1. */
export const easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 3);
/** Ease in and out (cubic), for the return. */
export const easeInOut = (t) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);

/** The rect between a and b at k (0 = a, 1 = b). */
export function lerpRect(a, b, k) {
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, w: a.w + (b.w - a.w) * k, h: a.h + (b.h - a.h) * k };
}

/**
 * A rect in CSS px to whole art pixels: { ax, ay, aw, ah }. The size is at least 1 x 1 and
 * at most the view (cols x rows art px), so the shader never draws outside its target.
 */
export function artRect(r, cols, rows) {
  const ax = Math.round(r.x / ART);
  const ay = Math.round(r.y / ART);
  const aw = Math.min(cols, Math.max(1, Math.round(r.w / ART)));
  const ah = Math.min(rows, Math.max(1, Math.round(r.h / ART)));
  return { ax, ay, aw, ah };
}

/** The size of the dive target in art px for a view of w x h CSS px. */
export const viewArt = (w, h) => [Math.max(1, Math.ceil(w / ART)), Math.max(1, Math.ceil(h / ART))];

/**
 * A move of the window: from rect a to rect b over ms, with an easing. at(now) gives the
 * rect and done; t0 is the start time (performance.now()).
 */
export function motion(a, b, ms, ease, t0) {
  return {
    at(now) {
      const t = ms > 0 ? (now - t0) / ms : 1;
      return { rect: lerpRect(a, b, ease(t)), done: t >= 1 };
    },
  };
}
