// The only script before the first paint finishes. It wires the controls and starts the
// heavy parts (field, cards, koi) later. Keep it small.
import { decodeEmail } from "../lib/email.js";

const root = document.documentElement;
root.classList.add("js");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

// Light and dark. The head script set the start mode.
const modeBtn = document.querySelector(".mode");
const label = () => {
  if (modeBtn) modeBtn.setAttribute("aria-label", root.dataset.mode === "dark" ? "Switch to light mode" : "Switch to dark mode");
};
const setMode = (m, store) => {
  root.dataset.mode = m;
  if (store) {
    try {
      localStorage.setItem("mode", m);
    } catch {}
  }
  label();
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", getComputedStyle(root).getPropertyValue("--surface").trim());
  dispatchEvent(new Event("palette"));
};
label();
setMode(root.dataset.mode, false);
modeBtn?.addEventListener("click", () => setMode(root.dataset.mode === "dark" ? "light" : "dark", true));
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
  let stored = null;
  try {
    stored = localStorage.getItem("mode");
  } catch {}
  if (!stored) setMode(e.matches ? "dark" : "light", false);
});

// Email links: the address exists only after this script joins it.
for (const a of document.querySelectorAll("a[data-u]")) {
  a.href = "mailto:" + decodeEmail(a.dataset.u, a.dataset.d);
}

// Dialog commands (invoker commands) for browsers without them.
if (!("commandForElement" in HTMLButtonElement.prototype)) {
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("button[commandfor]");
    if (!b) return;
    const d = document.getElementById(b.getAttribute("commandfor"));
    const c = b.getAttribute("command");
    if (!(d instanceof HTMLDialogElement)) return;
    if (c === "show-modal" && !d.open) d.showModal();
    if (c === "close") d.close();
  });
}
// Click on the backdrop closes a sheet (closedby="any") in browsers without it.
if (!("closedBy" in HTMLDialogElement.prototype)) {
  for (const d of document.querySelectorAll("dialog.sheet")) {
    d.addEventListener("click", (e) => {
      if (e.target === d) d.close();
    });
  }
}

// Resume: the link opens the PDF when scripts are off. With scripts it opens the sheet.
const sheet = document.getElementById("resume");
for (const a of document.querySelectorAll("a[data-resume]")) {
  a.addEventListener("click", (e) => {
    if (!sheet || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    const box = sheet.querySelector(".pdf");
    if (box && !box.querySelector("iframe") && navigator.pdfViewerEnabled !== false) {
      const f = document.createElement("iframe");
      f.src = box.dataset.src;
      f.title = "Resume PDF";
      box.prepend(f);
    }
    sheet.showModal();
  });
}

// Heavy parts start after the first paint, in idle time.
const idle = (fn, t = 1200) => ("requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: t }) : setTimeout(fn, 200));
const after = (fn) => {
  const go = () => setTimeout(() => idle(fn), 300);
  if (document.readyState === "complete") go();
  else addEventListener("load", go, { once: true });
};
const near = (el, fn, margin = "300px") => {
  if (!el) return;
  const io = new IntersectionObserver(
    (es) => {
      if (es.some((x) => x.isIntersecting)) {
        io.disconnect();
        fn();
      }
    },
    { rootMargin: margin },
  );
  io.observe(el);
};

// One cheap check, so a browser without WebGL never downloads the field or three.js.
// A software rasterizer (SwiftShader, llvmpipe: no GPU, or the GPU is blocked) burns the
// CPU on every frame. There the field draws one still frame and the cards keep their
// static dot pictures.
const detectGpu = () => {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") || c.getContext("webgl");
    if (!gl) return "none";
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    const soft = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
    // ?gl=1 forces the full motion path (tests and review on machines without a GPU).
    return soft && !/[?&]gl=1/.test(location.search) ? "soft" : "gpu";
  } catch {
    return "none";
  }
};

after(() => {
  // Context creation is not free (more so in software), so it waits for idle time too.
  const gpu = detectGpu();
  root.dataset.gpu = gpu;
  if (gpu === "none") return koiLater();
  const canvas = document.getElementById("field");
  const still = reduced.matches || gpu === "soft";
  if (canvas) import("./field.js").then((m) => m.start(canvas, { reduced: still })).catch(() => {});
  if (gpu === "soft")
    near(document.querySelector(".cards"), () => {
      import("./cards-still.js").then((m) => m.start(document.querySelectorAll(".card"))).catch(() => {});
    });
  if (gpu === "gpu") near(document.querySelector(".cards"), () => {
    import("./cards.js").then((m) => m.start(document.querySelectorAll(".card"), { reduced: reduced.matches })).catch(() => {});
  });
  koiLater();
});

function koiLater() {
  // The koi pond is built in another task (add5a5dd, repo koi-grain). The slot imports
  // /koi/pond.js only if the file exists. Contract: mountPond(element, { palette, mode }).
  const koi = document.querySelector("[data-koi-slot]");
  near(koi, () => {
    const url = koi.dataset.koiSrc;
    if (!url) return;
    const tokens = () => {
      const cs = getComputedStyle(root);
      const p = {};
      for (const k of ["surface", "raised", "content", "muted", "line", "accent", "signal"]) p[k] = cs.getPropertyValue(`--${k}`).trim();
      return p;
    };
    import(/* @vite-ignore */ url)
      .then((m) => {
        const mount = m?.mountPond ?? m?.mount;
        if (!mount) return;
        const stage = koi.querySelector(".koi-stage");
        const opts = () => ({ palette: tokens(), mode: root.dataset.mode, season: root.dataset.season, reducedMotion: reduced.matches });
        const pond = mount(stage, opts());
        koi.classList.add("has-pond");
        addEventListener("palette", () => pond?.update?.(opts()));
      })
      .catch(() => {});
  });
}
