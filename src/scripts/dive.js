// Pass 9: a click on a card dives into its world. The card's art window grows into a full
// view of the same live world (cards.js draws it with the same uniforms and travel: no
// new scene, no new WebGL context), and a short case study sits over it. Escape, the back
// button, the close button and a click outside the panel return with the reverse move.
// With reduced motion the dive is a simple fade (CSS) over a still frame of the world.
// Without this script (no GPU, software GPU, no JS) the case study stays a plain sheet.
// Fix 2026-12-09: the page under the dive does not scroll (a scroll lock on the root, with
// a stable scrollbar gutter, so nothing shifts), the return tracks the card each frame, both
// ways use the iOS sheet curve, and a click during the return dives in again from where the
// window is (no jump).
import { GROW_MS, SHRINK_MS, motion, easeSheet } from "../lib/dive.js";

export function wireDive(api, { reduced = false } = {}) {
  const full = () => ({ x: 0, y: 0, w: innerWidth, h: innerHeight });
  let open = null; // { c, d, closing, timer }
  let ignorePop = false;
  const root = document.documentElement;
  const pushDive = (d) => history.pushState({ ...(history.state || {}), dive: d.id }, "");

  const finish = () => {
    if (!open) return;
    const o = open;
    open = null;
    clearTimeout(o.timer);
    o.d.classList.remove("leaving");
    api.dive.end();
    root.classList.remove("dive-open");
    // Closed another way (no reverse move): take our history entry back too.
    if (history.state?.dive === o.d.id) {
      ignorePop = true;
      history.back();
    }
  };

  const show = (c, d, cv) => {
    if (open) return;
    open = { c, d, closing: false, timer: 0 };
    const from = api.dive.from(c);
    root.classList.add("dive-open");
    api.dive.begin(c, cv);
    d.showModal();
    // The back button closes the dive: one history entry, same address.
    pushDive(d);
    if (reduced) api.dive.set(full());
    else api.dive.set(from, motion(from, full, GROW_MS, easeSheet, performance.now()));
  };

  // A click during the return: dive in again from the window as it is now.
  const reopen = () => {
    const o = open;
    if (!o || !o.closing || reduced) return;
    o.closing = false;
    clearTimeout(o.timer);
    o.d.classList.remove("leaving");
    // The back of the return may still be on its way: then the popstate puts the entry back.
    if (!ignorePop) pushDive(o.d);
    const now = api.dive.state.rect || full();
    api.dive.set(now, motion(now, full, GROW_MS, easeSheet, performance.now()));
  };

  const hide = ({ fromPop = false } = {}) => {
    if (!open || open.closing) return;
    const o = open;
    o.closing = true;
    if (!fromPop && history.state?.dive === o.d.id) {
      ignorePop = true;
      history.back();
    }
    if (reduced) return o.d.close(); // the CSS fade; the close event ends the dive
    o.d.classList.add("leaving");
    const now = api.dive.state.rect || full();
    // The target is the card as it is at each frame (measured again every frame).
    const m = motion(now, () => api.dive.from(o.c), SHRINK_MS, easeSheet, performance.now());
    // End the dive at once: on a busy page the close event can come seconds later, and
    // until then the world would still draw each frame.
    const land = () => {
      if (o.d.open) o.d.close();
      if (open === o) finish();
    };
    m.done = land;
    api.dive.set(now, m);
    // The move ends at its first frame after SHRINK_MS, on the card, also on a slow page.
    // A hidden tab draws no frames: there the timer lands on the card and closes.
    const check = () => {
      if (!o.d.open || !o.closing) return;
      if (!document.hidden) return (o.timer = setTimeout(check, 400));
      api.dive.set(api.dive.from(o.c));
      land();
    };
    o.timer = setTimeout(check, SHRINK_MS + 400);
  };

  addEventListener("popstate", () => {
    if (ignorePop) {
      ignorePop = false;
      // A click dived in again while the back of the return was on its way.
      if (open && !open.closing) pushDive(open.d);
      return;
    }
    if (open) hide({ fromPop: true });
  });

  const wire = (c, btn, d, cv) => {
    d.classList.add("dive");
    // The script opens and closes the dive itself (the invoker commands would skip the move).
    const x = d.querySelector(".sheet-bar .x");
    for (const b of [btn, x]) {
      b?.removeAttribute("commandfor");
      b?.removeAttribute("command");
    }
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      show(c, d, cv);
    });
    x?.addEventListener("click", (e) => {
      e.preventDefault();
      hide();
    });
    // Escape: the reverse move first, then the dialog closes.
    d.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      hide();
    });
    d.addEventListener("cancel", (e) => {
      e.preventDefault();
      hide();
    });
    // A click on the world (outside the case study panel) returns; a click during the
    // return dives in again.
    d.addEventListener("click", (e) => {
      if (e.target.closest?.(".case-panel")) return;
      if (open?.closing) reopen();
      else hide();
    });
    // The pointer steers the camera a little, as the tilt does on the card.
    d.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse" || reduced) return;
      c.tx = ((e.clientX / innerWidth) * 2 - 1) * 0.6;
      c.ty = -((e.clientY / innerHeight) * 2 - 1) * 0.4;
    });
    d.addEventListener("close", () => {
      if (open && open.d === d) finish();
    });
  };

  for (const c of api.cards) {
    const btn = c.el.querySelector(".card-hit");
    const d = document.getElementById(btn?.getAttribute("commandfor") || "");
    const cv = d?.querySelector(".dive-gl");
    if (!(d instanceof HTMLDialogElement) || !cv) continue;
    // A visitor can open the case study before this script is ready. That one stays a plain
    // sheet, with its own ways to close, and the dive starts with the next one.
    if (d.open) d.addEventListener("close", () => wire(c, btn, d, cv), { once: true });
    else wire(c, btn, d, cv);
  }
}
