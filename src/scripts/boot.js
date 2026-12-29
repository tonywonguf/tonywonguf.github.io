// The only script before the first paint finishes. It wires the controls and starts the
// heavy parts (cards, koi) later. Keep it small.
import { decodeEmail } from "../lib/email.js";
import { loadCounter } from "../lib/analytics.js";
import { nextChoice, readChoice, seasonOf, pickLabel } from "../lib/seasonpick.js";

const root = document.documentElement;
root.classList.add("js");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

// One screen pixel, for art that must be sharp. The head script set it; a zoom changes it.
addEventListener("resize", () => root.style.setProperty("--dp", `${1 / devicePixelRatio}px`));

// Light and dark. The head script set the start mode. goal is the mode that the visitor wants: the
// page gets it in the middle of the change (src/scripts/daybreak.js).
let goal = root.dataset.mode;
const modeBtn = document.querySelector(".mode");
const label = () => modeBtn?.setAttribute("aria-label", `Switch to ${goal === "dark" ? "light" : "dark"} mode`);
const setMode = (m) => {
  root.dataset.mode = m;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", getComputedStyle(root).getPropertyValue("--surface").trim());
  dispatchEvent(new Event("palette"));
};
label();
// With the first frame: a read of a style before it does the first layout inside this script.
requestAnimationFrame(() => {
  setMode(goal);
  keepRows();
});
// The change loads when a visitor comes near the button. If it is late or absent, the mode changes at once.
let day;
const dawn = () => (day ??= import("./daybreak.js"));
for (const ev of ["pointerenter", "pointerdown", "focus"]) modeBtn?.addEventListener(ev, () => dawn().then((m) => m.ready(), () => {}));
const turn = (m, calm) => {
  goal = m;
  label();
  Promise.race([dawn(), new Promise((r) => setTimeout(r, 400))])
    .catch(() => {})
    .then((d) => (d ? d.turn(m, setMode, { calm, reduced: reduced.matches }) : setMode(m)));
};
modeBtn?.addEventListener("click", () => {
  turn(goal === "dark" ? "light" : "dark");
  try {
    localStorage.setItem("mode", goal);
  } catch {}
});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
  let stored = null;
  try {
    stored = localStorage.getItem("mode");
  } catch {}
  if (!stored) turn(e.matches ? "dark" : "light", true);
});

// The temporary season switcher (only when site.json has "seasonSwitcher": true). The head
// script already applied a stored choice; this sets the button and handles clicks.
const pick = document.querySelector("[data-season-pick]");
if (pick) {
  let stored = null;
  try {
    stored = localStorage.getItem("season");
  } catch {}
  const show = (c) => {
    pick.dataset.choice = c;
    pick.setAttribute("aria-label", pickLabel(c));
    pick.querySelector(".season-name").textContent = c;
  };
  // ?season= wins over the stored choice (as in the head script), so the button shows it.
  const url = new URL(location.href);
  const asked = url.searchParams.get("season");
  let choice = readChoice(asked) !== "auto" ? asked : readChoice(stored);
  show(choice);
  pick.addEventListener("click", () => {
    choice = nextChoice(choice);
    try {
      if (choice === "auto") localStorage.removeItem("season");
      else localStorage.setItem("season", choice);
    } catch {}
    // A click replaces ?season=, so a reload keeps the new choice.
    if (url.searchParams.has("season")) {
      url.searchParams.delete("season");
      history.replaceState(history.state, "", url);
    }
    root.dataset.season = seasonOf(choice, new Date());
    show(choice);
    setMode(root.dataset.mode); // new palette: theme colour, floor, cards
    dispatchEvent(new Event("season")); // the koi pond
  });
}

// The first screen. Its height comes from the height of the window. It stays the same when
// the address bar of a phone goes away, so the page below does not jump.
const keepRows = () => root.style.setProperty("--rows", getComputedStyle(root).getPropertyValue("--rows"));
let wide = innerWidth;
addEventListener("resize", () => {
  if (innerWidth === wide) return;
  wide = innerWidth;
  root.style.removeProperty("--rows");
  keepRows();
});
const floor = document.querySelector(".floor");
const first = root.classList.contains("dusk") && dawn();
if (floor && !matchMedia("(forced-colors: active)").matches)
  requestAnimationFrame(() =>
    import("./floor.js")
      .then((m) =>
        m.start(floor, {
          reduced: () => reduced.matches,
          button: document.querySelector("[data-feed]"),
          place: document.querySelector(".hero"),
          pulse: () => import("../lib/pulse.js"),
        }),
      )
      .then(() => first && first.then((m) => m.first(floor)))
      .catch(() => {}),
  );

// With a scrollbar that takes width, its gutter stays when a dive locks the scroll.
if (innerWidth > root.clientWidth) root.classList.add("bar");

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
// With scripts the link acts as a button (it opens a dialog), so Space opens it too.
const sheet = document.getElementById("resume");
for (const a of document.querySelectorAll("a[data-resume]")) {
  if (sheet) a.setAttribute("role", "button");
  a.addEventListener("keydown", (e) => {
    // Space opens the dialog, as on a button. Shift+Space still scrolls up.
    if (e.key === " " && sheet && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      a.click();
    }
  });
  a.addEventListener("click", (e) => {
    if (!sheet || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    const box = sheet.querySelector(".pdf");
    // The browser of an iPhone or an iPad says that it can show a PDF. In a frame it shows only a
    // cut first page that nobody can scroll or zoom, so a finger gets the pictures of the pages.
    const frame = navigator.pdfViewerEnabled !== false && !matchMedia("(pointer: coarse)").matches;
    if (!frame) import("./pages.js").then((m) => m.start(sheet)).catch(() => {});
    else if (!box.querySelector("iframe")) {
      const f = document.createElement("iframe");
      f.src = box.dataset.src;
      f.title = "Resume PDF";
      box.prepend(f);
    }
    sheet.showModal();
  });
}

// The first scroll, pointer move, touch or key (listened for from the start).
const firstInput = new Promise((res) => {
  const evs = ["scroll", "pointermove", "pointerdown", "keydown", "touchstart", "wheel"];
  const go = (ev) => {
    // After a layout, Chrome sends a pointer move for a mouse that did not move.
    if (ev.type === "pointermove" && !ev.movementX && !ev.movementY) return;
    for (const e of evs) removeEventListener(e, go, true);
    res();
  };
  for (const e of evs) addEventListener(e, go, { capture: true, passive: true });
});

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

// One cheap check, so a browser without WebGL never downloads three.js. A software
// rasterizer (SwiftShader, llvmpipe: no GPU, or the GPU is blocked) burns the CPU on every
// frame. There the cards keep their static dot pictures.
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

// The sign of the section that is at the upper part of the screen hangs lower and is lit.
after(() => {
  const signs = new Map([...document.querySelectorAll(".top nav a")].map((a) => [document.querySelector(a.hash), a]));
  const line = new IntersectionObserver(
    (es) => {
      for (const { target, isIntersecting } of es) {
        const a = signs.get(target);
        if (isIntersecting) a.setAttribute("aria-current", "location");
        else a.removeAttribute("aria-current");
      }
    },
    { rootMargin: "-40% 0px -60% 0px" },
  );
  for (const s of signs.keys()) if (s) line.observe(s);
});

// Page count: after the first paint, so it never adds to LCP or TBT.
after(() => loadCounter());

// The still pictures of the scenes in the season set of the visitor. They load late (lazy), so
// this runs before the first request.
for (const s of document.querySelectorAll("[data-still] > *")) {
  const at = s.srcset ? "srcset" : "src";
  const url = s.getAttribute(at).replace("winter-dark", `${root.dataset.season}-${root.dataset.mode}`);
  if (url !== s.getAttribute(at)) s.setAttribute(at, url);
}

// The animals and the river need only a 2D canvas, so they do not wait for the GPU check.
// Before the first input a scene loads only when a control is on the screen: the first load stays small.
for (const [scene, control, load] of [
  [document.querySelector(".wilds"), ".ctl", () => import("./animals.js")],
  [document.querySelector("[data-river]"), "[data-pool]", () => import("./river.js")],
]) {
  let awake;
  const wake = () => (awake ??= (scene.classList.add("awake"), load()).then((m) => m.start(scene, { reduced: reduced.matches })).catch(() => {}));
  after(() => {
    near(scene?.querySelector(control), wake, "0px");
    firstInput.then(() => near(scene, wake, "400px"));
  });
}
after(() => near(document.querySelector("[data-papers]"), () => {
  // A key that somebody presses while the script still loads works as soon as it is there.
  const host = document.querySelector("[data-papers]");
  let early;
  const keep = (e) => { early = e.target.closest("button"); };
  host.addEventListener("click", keep);
  import("./papers.js").then((m) => {
    host.removeEventListener("click", keep);
    m.start(host, { reduced: reduced.matches });
    early?.click();
  }).catch(() => {});
}, "400px"));

// The place behind the page moves without this. It adds the cursor, the lake and the step into
// a scene, so it waits for the first input.
firstInput.then(() => import("./motion.js").then((m) => m.start({ reduced: reduced.matches })).catch(() => {}));

after(() => {
  // Context creation is not free (more so in software), so it waits for idle time too.
  const gpu = detectGpu();
  root.dataset.gpu = gpu;
  if (gpu === "none") return koiLater();
  // Pass 9: on a software GPU the still worlds wait for the first input (a scroll, the
  // pointer, a key): compiling the world shader takes the software GPU about a second, and
  // a page that nobody uses yet must not pay for it. The dot pictures show until then.
  if (gpu === "soft")
    firstInput.then(() =>
      near(document.querySelector(".cards"), () => {
        import("./cards-still.js").then((m) => m.start(document.querySelectorAll(".card"))).catch(() => {});
      }),
    );
  if (gpu === "gpu") near(document.querySelector(".cards"), () => {
    import("./cards.js").then((m) => m.start(document.querySelectorAll(".card"), { reduced: reduced.matches })).catch(() => {});
  });
  koiLater();
});

function koiLater() {
  // The koi pond (repo koi-grain, files in public/pond). The loader waits until the slot is
  // within 300 px of the view, then imports the pond module. The pond uses the same dither
  // cell (3 px) and reads the five color tokens from CSS.
  const stage = document.querySelector("[data-koi-slot] .koi-stage");
  if (!stage) return;
  import(/* @vite-ignore */ "/pond/pond-loader.js")
    .then((m) =>
      m.lazyPond(stage, {
        base: "/pond/koi",
        palette: "css",
        mode: root.dataset.mode,
        // 3 px cells; 2 px on a phone, so the small pond keeps crisp stones.
        cell: innerWidth < 600 ? 2 : 3,
        rim: 0.075, // a thin stone rim (koi-grain default 0.15)
        season: root.dataset.season, // petals, a lily pad, leaves or an ice edge
        still: reduced.matches,
        label: "A koi swims in a small stone pond.",
      }),
    )
    .then((pond) => {
      stage.closest("figure")?.classList.add("has-pond");
      // The mode can change while the pond module loads.
      pond.set({ mode: root.dataset.mode, season: root.dataset.season });
      // The mode toggle sends "palette"; a season change sends "season".
      addEventListener("palette", () => pond.set({ mode: root.dataset.mode }));
      addEventListener("season", () => pond.set({ season: root.dataset.season }));
    })
    .catch(() => {});
}
