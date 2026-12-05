// Spectre background: the page side. It measures the canvas and the calm box and reads
// the theme colours, and gives the canvas to a worker (worker.mjs), so shader compile and every frame
// run off the main thread. Without OffscreenCanvas the same frame loop runs on the main
// thread. Without WebGL2 a canvas 2D fallback draws one still frame in idle slices.
// The renderer and the frame loop are in gl.mjs. This file has no imports and no
// import.meta, so a build can also put it in a classic script: the page gives the
// worker URL (opt.workerURL, opt.workerType) and a loader of gl.mjs (opt.core).
//
// The canvas has one pixel per device pixel (capped at 2), and CSS sizes it, so nothing
// moves the layout.

const DEFAULTS = {
  cell: 0, // CSS px per dither cell; 0 = one device pixel (at most 2 per CSS px)
  edge: 0, // CSS px per tile edge; 0 = EDGE in gl.mjs
  cycle: 300, // seconds for one morph cycle through all variants
  fps: 10,
  gap: 1, // half width of the gap between tiles, in cells
  calm: null, // element (or list) whose box gets the calm field
  calmK: [0.6, 1.9, 0.6], // inner and outer ellipse size (half box units), density cut
  worker: true, // false: run the WebGL2 loop on the main thread
  workerURL: null, // URL of worker.mjs (or the built worker script)
  workerType: "module",
  core: null, // async () => the exports of gl.mjs, for the main-thread paths
};

const readColor = (el, name, fallback) => {
  const v = getComputedStyle(el).getPropertyValue(name).trim();
  const m = v.match(/^#([0-9a-f]{6})$/i);
  const n = parseInt(m ? m[1] : fallback.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

// Run fn in a later idle period (or a later task), so the 2D fallback has no long task.
const later = (fn) =>
  self.requestIdleCallback ? requestIdleCallback(fn, { timeout: 300 }) : setTimeout(fn, 0);

export function mount(canvas, opt = {}) {
  const o = { ...DEFAULTS, ...opt };
  const dpr = Math.min(2, Math.max(1, Math.round(devicePixelRatio || 1)));
  let cell = o.cell || 1 / dpr;
  const still = o.still ?? matchMedia("(prefers-reduced-motion: reduce)").matches;
  const box = canvas.parentElement;
  const state = { mode: "none", frames: 0, paused: false, still };
  let W = 0;
  let H = 0;
  let ntiles = 0;
  const colors = () => [
    readColor(canvas, "--spectre-bg", "#111110"),
    readColor(canvas, "--spectre-ink", "#2b2b29"),
  ];
  // Frame parameters (see gl.mjs) from the layout now.
  const measure = () => {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width / cell));
    H = Math.max(1, Math.round(r.height / cell));
    let calm = null;
    if (o.calm) {
      const bs = [].concat(o.calm).map((e) => e.getBoundingClientRect());
      // Cells, y down from the canvas top.
      calm = [
        (Math.min(...bs.map((b) => b.left)) - r.left) / cell,
        (Math.min(...bs.map((b) => b.top)) - r.top) / cell,
        (Math.max(...bs.map((b) => b.right)) - r.left) / cell,
        (Math.max(...bs.map((b) => b.bottom)) - r.top) / cell,
      ];
    }
    const P = { W, H, cell, edge: o.edge, cycle: o.cycle, gap: o.gap, calm, calmK: o.calmK };
    P.colors = colors();
    return { P, css: [r.width, r.height] };
  };

  // WebGL2 path: messages to the frame host, in a worker or on this thread.
  let send = () => {};
  let worker = null;
  let seq = 0;
  const replies = new Map();
  const ask = (type, extra) =>
    new Promise((res) => {
      seq++;
      replies.set(seq, res);
      send({ type, id: seq, ...extra });
    });
  const onMessage = (m) => {
    if (m.type === "frame") {
      state.frames = m.frames;
      state.paused = m.paused;
    } else if (m.type === "ready") {
      state.mode = "webgl";
      ntiles = m.tiles;
      canvas.classList.add("live");
    } else if (m.type === "nogl") fallback(true);
    else if (m.type === "reply") {
      replies.get(m.id)?.(m.value);
      replies.delete(m.id);
    }
  };

  // 2D path: one still frame, drawn again on resize and theme change.
  let flat = null;
  const draw2D = () => {
    const m = measure();
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    m.P.edge = m.P.edge || core.EDGE;
    m.P.tiles = core.cull(m.css[0], m.css[1], m.P.edge);
    ntiles = m.P.tiles.length;
    flat.draw(o.offset || 0, m.P, () => {
      state.frames++;
      canvas.classList.add("live");
    });
  };
  let core = null;
  async function fallback(used) {
    if (worker) worker.terminate();
    worker = null;
    send = () => {};
    // A canvas that held a WebGL context or went to a worker cannot give a 2D context.
    if (used) {
      const c = canvas.cloneNode();
      canvas.replaceWith(c);
      canvas = c;
    }
    // One cell per CSS px at most: the per-pixel pass stays small on dense screens.
    cell = Math.max(cell, 1);
    core = core || (await o.core());
    flat = core.create2D(canvas, later);
    if (!flat) return;
    state.mode = "canvas";
    draw2D();
  }

  const init = () => ({ type: "init", o: { still, offset: o.offset || 0, fps: o.fps }, ...measure(), hidden: document.hidden });
  const update = () => (flat ? draw2D() : send({ type: "size", ...measure() }));
  const theme = () => (flat ? draw2D() : send({ type: "theme", colors: colors() }));

  if (o.noWebGL) fallback(false);
  else if (o.worker && o.workerURL && canvas.transferControlToOffscreen && self.Worker) {
    const off = canvas.transferControlToOffscreen();
    worker = new Worker(o.workerURL, { type: o.workerType });
    worker.onmessage = (e) => onMessage(e.data);
    worker.onerror = () => fallback(true);
    send = (m, t) => worker.postMessage(m, t || []);
    send({ ...init(), canvas: off }, [off]);
  } else
    o.core().then((c) => {
      core = c;
      const host = core.createHost(onMessage, (f) => requestAnimationFrame(f));
      send = (m) => host(m);
      send({ ...init(), canvas });
    });

  // Pause off screen and on a hidden tab. Observe the parent: the canvas can be replaced.
  if (!still) {
    new IntersectionObserver((e) => send({ type: "vis", seen: e[e.length - 1].isIntersecting })).observe(box);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) state.paused = true;
      send({ type: "vis", hidden: document.hidden });
    });
  }
  let w0 = box.clientWidth;
  let h0 = box.clientHeight;
  new ResizeObserver(() => {
    if (box.clientWidth === w0 && box.clientHeight === h0) return;
    w0 = box.clientWidth;
    h0 = box.clientHeight;
    update();
  }).observe(box);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", theme);

  Object.assign(state, {
    redraw: theme,
    // Draw the frame at time s and count the ink cells: {ink, total, hash}.
    async read(s = o.offset || 0) {
      if (state.mode === "webgl") return ask("read", { s });
      const ctx = canvas.getContext("2d");
      const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const bg = colors()[0].map((c) => Math.round(c * 255));
      let ink = 0;
      let h = 2166136261;
      for (let i = 0; i < d.length; i += 4) {
        const on = Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 4;
        if (on) ink++;
        h = Math.imul(h ^ (on ? 1 : 0) ^ (i & 0xff), 16777619);
      }
      return { ink, total: canvas.width * canvas.height, hash: h >>> 0 };
    },
    // GPU time per frame in ms: {median, p95, max, n}, or null without the timer query.
    gpuTime: (n = 60) => (state.mode === "webgl" ? ask("gpu", { n }) : Promise.resolve(null)),
    tiles: () => ntiles,
    size: () => [W, H],
    canvas: () => canvas,
  });
  return state;
}
