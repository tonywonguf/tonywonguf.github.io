// The background renderer in a worker: shader compile, upload and every frame run here,
// off the main thread. The page sends the canvas (an OffscreenCanvas) and the frame
// parameters; see createHost in gl.mjs for the messages.
import { createHost } from "./gl.mjs";

const raf = self.requestAnimationFrame
  ? (f) => self.requestAnimationFrame(f)
  : (f) => setTimeout(() => f(performance.now()), 16);
const host = createHost((m) => self.postMessage(m), raf);
self.onmessage = (e) => host(e.data);
