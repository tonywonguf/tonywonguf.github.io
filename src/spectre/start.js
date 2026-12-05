// Start the Spectre background in the hero after the load, at idle. The build puts this
// file and bg.mjs (as spectreMount) in the page script, and the renderer (spectre.mjs and
// gl.mjs) with the worker loop in its own script file, named in SPECTRE_WORKER. That file
// runs as the worker, and on the page only when the browser has no OffscreenCanvas or no
// WebGL2 (then it gives SpectreCore).
(() => {
  const canvas = document.querySelector(".spectre");
  if (!canvas || typeof SPECTRE_WORKER === "undefined") return;
  const core = () =>
    new Promise((ok, fail) => {
      const s = document.createElement("script");
      s.src = SPECTRE_WORKER;
      s.onload = () => ok(self.SpectreCore);
      s.onerror = fail;
      document.head.append(s);
    });
  const go = () =>
    (window.spectre = spectreMount(canvas, { workerURL: SPECTRE_WORKER, workerType: "classic", core }));
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 50));
  if (document.readyState === "complete") idle(go);
  else addEventListener("load", () => idle(go));
})();
