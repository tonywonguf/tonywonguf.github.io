// The pictures of the resume pages: a press makes a page larger at that place, and two fingers
// give it any size. Only the pages change, so the bar with Close stays where it is.
import { middle, pinched, pressed } from "../lib/pages.js";

const done = new WeakSet();

export function start(sheet) {
  if (done.has(sheet)) return;
  done.add(sheet);
  const pane = sheet.querySelector(".pdf-fallback"), pages = sheet.querySelector(".pages");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let zoom = 1, last = -Infinity, pinch = null, wide = 0;

  /** The place on a page under a point of the screen, as shares of that page. */
  const grab = (x, y) => {
    const far = (r) => Math.max(r.top - y, y - r.bottom, 0);
    const img = [...pages.children].reduce((a, b) => (far(b.getBoundingClientRect()) < far(a.getBoundingClientRect()) ? b : a));
    const r = img.getBoundingClientRect();
    return { img, x: (x - r.left) / r.width, y: (y - r.top) / r.height };
  };
  /** A new size, with the place under the same point. */
  const size = (to, place, x, y) => {
    zoom = to;
    pages.style.setProperty("--zoom", zoom);
    const r = place.img.getBoundingClientRect();
    pane.scrollBy({ left: r.left + place.x * r.width - x, top: r.top + place.y * r.height - y, behavior: "instant" });
  };

  pages.addEventListener("click", (e) => {
    const to = pressed(zoom, pages.offsetWidth / zoom, e.timeStamp - last);
    last = e.timeStamp;
    if (to === zoom) return;
    const was = [...pages.children].map((img) => img.getBoundingClientRect());
    size(to, grab(e.clientX, e.clientY), e.clientX, e.clientY);
    if (reduced.matches) return;
    // The pictures move and their box does not: a smaller box would end the scroll to this place.
    [...pages.children].forEach((img, i) => {
      const r = img.getBoundingClientRect();
      img.animate([{ transform: `translate(${was[i].left - r.left}px, ${was[i].top - r.top}px) scale(${was[i].width / r.width})` }, { transform: "none" }], { duration: 240, easing: "cubic-bezier(0.32, 0.72, 0, 1)" });
    });
  });

  const fingers = (e) => [...e.touches].map((t) => [t.clientX, t.clientY]);
  // Two fingers on the pages: without this the browser would make the full window larger, and
  // Close would go off the screen.
  pane.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 2) return void (pinch = null);
    e.preventDefault();
    const first = fingers(e);
    pinch = { first, zoom, place: grab(...middle(first)) };
  }, { passive: false });
  pane.addEventListener("touchmove", (e) => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    const now = fingers(e);
    size(pinched(pinch.zoom, pinch.first, now), pinch.place, ...middle(now));
  }, { passive: false });
  for (const ev of ["touchend", "touchcancel"]) pane.addEventListener(ev, () => { pinch = null; });

  const fit = () => { zoom = 1; pages.style.removeProperty("--zoom"); };
  sheet.addEventListener("close", fit);
  // The phone turned: the full width again, at the same place in the text.
  new ResizeObserver(() => {
    if (pane.clientWidth === wide) return;
    const at = pane.scrollTop / pane.scrollHeight;
    if (wide && pane.clientWidth) { fit(); pane.scrollTop = at * pane.scrollHeight; }
    wide = pane.clientWidth;
  }).observe(pane);
}
