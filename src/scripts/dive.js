// Pass 9: a click on a card dives into its world. The card's art window grows into a full
// view of the same live world (cards.js draws it with the same uniforms and travel: no
// new scene, no new WebGL context), and a short case study sits over it. Escape, the back
// button, the close button and a click outside the panel return with the reverse move.
// With reduced motion the dive is a simple fade (CSS) over a still frame of the world.
// Without this script (no GPU, software GPU, no JS) the case study stays a plain sheet.
import { GROW_MS, SHRINK_MS, motion, easeOut, easeInOut } from "../lib/dive.js";

export function wireDive(api, { reduced = false } = {}) {
  const full = () => ({ x: 0, y: 0, w: innerWidth, h: innerHeight });
  let open = null; // { c, d, closing }
  let ignorePop = false;

  const finish = () => {
    if (!open) return;
    const o = open;
    open = null;
    o.d.classList.remove("leaving");
    api.dive.end();
    // Closed another way (no reverse move): take our history entry back too.
    if (history.state?.dive === o.d.id) {
      ignorePop = true;
      history.back();
    }
  };

  const show = (c, d, cv) => {
    if (open) return;
    open = { c, d, closing: false };
    const from = api.dive.from(c);
    api.dive.begin(c, cv);
    d.showModal();
    // The back button closes the dive: one history entry, same address.
    history.pushState({ ...(history.state || {}), dive: d.id }, "");
    if (reduced) api.dive.set(full());
    else api.dive.set(from, motion(from, full(), GROW_MS, easeOut, performance.now()));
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
    const m = motion(now, api.dive.from(o.c), SHRINK_MS, easeInOut, performance.now());
    m.done = () => o.d.open && o.d.close();
    api.dive.set(now, m);
    // A hidden tab draws no frames: close anyway.
    setTimeout(() => o.d.open && o.d.close(), SHRINK_MS + 400);
  };

  addEventListener("popstate", () => {
    if (ignorePop) {
      ignorePop = false;
      return;
    }
    if (open) hide({ fromPop: true });
  });

  for (const c of api.cards) {
    const btn = c.el.querySelector(".card-hit");
    const d = document.getElementById(btn?.getAttribute("commandfor") || "");
    const cv = d?.querySelector(".dive-gl");
    if (!(d instanceof HTMLDialogElement) || !cv) continue;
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
    // A click on the world (outside the case study panel) returns.
    d.addEventListener("click", (e) => {
      if (!e.target.closest?.(".case-panel")) hide();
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
  }
}
