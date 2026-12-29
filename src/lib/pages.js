// How large the pages of the resume are: 1 is the full width of the window.
const MOST = 4;
// A page is 612 points wide. At this width its small text has the size of small text on the site.
const READ = 860;
// The second press of a double tap comes in this time.
const DOUBLE = 350;

const between = (v, a, b) => Math.max(a, Math.min(b, v));

/** The size after a press on a page. px: the width of a page at size 1, since: ms from the last press. */
export function pressed(zoom, px, since) {
  if (since < DOUBLE) return zoom;
  return zoom > 1 ? 1 : between(READ / px, 1.5, 3);
}

const gap = ([[ax, ay], [bx, by]]) => Math.hypot(ax - bx, ay - by);

/** The size while two fingers move, from their first places to the places now. A place is [x, y]. */
export const pinched = (zoom, first, now) => between((zoom * gap(now)) / gap(first), 1, MOST);

/** The point between two fingers. */
export const middle = ([[ax, ay], [bx, by]]) => [(ax + bx) / 2, (ay + by) / 2];
