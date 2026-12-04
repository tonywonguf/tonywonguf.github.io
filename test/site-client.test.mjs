import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { Script } from "node:vm";

const script = new Script(
  await readFile(new URL("../src/site.js", import.meta.url), "utf8"),
  { filename: "src/site.js" },
);
const noop = () => {};

function canvas(context, { type = "2d", hidden = false } = {}) {
  const classes = new Set();
  return Object.assign(new EventTarget(), {
    classList: {
      add: name => classes.add(name),
      remove: name => classes.delete(name),
      contains: name => classes.has(name),
    },
    hidden,
    getContext: requested => requested === type ? context : null,
  });
}

function fakeWebGL(drawArrays) {
  return {
    createProgram: () => ({}),
    createShader: () => ({}),
    shaderSource: noop,
    compileShader: noop,
    getShaderParameter: () => true,
    attachShader: noop,
    deleteShader: noop,
    linkProgram: noop,
    getProgramParameter: () => true,
    useProgram: noop,
    createBuffer: () => ({}),
    bindBuffer: noop,
    bufferData: noop,
    getAttribLocation: () => 0,
    vertexAttribPointer: noop,
    enableVertexAttribArray: noop,
    getUniformLocation: () => ({}),
    enable: noop,
    blendFuncSeparate: noop,
    viewport: noop,
    clear: noop,
    uniform2f: noop,
    uniform1f: noop,
    uniform3fv: noop,
    bufferSubData: noop,
    drawArrays,
  };
}

function loadSite({ webgl = false } = {}) {
  const frames = new Map();
  const intersections = new Map();
  let nextFrame = 0;
  let time = 0;
  let gpuDraws = 0;
  let firstParticle;
  const cpuDraws = [];
  const riftDraws = [];
  const motion = Object.assign(new EventTarget(), { matches: false });

  const matrixCanvas = canvas({ setTransform: noop, drawImage: noop, fillRect: noop });
  const gpu = canvas(webgl ? fakeWebGL(() => { gpuDraws++; }) : null, {
    type: "webgl",
    hidden: true,
  });
  const cpu = canvas({
    setTransform: noop,
    clearRect: noop,
    beginPath: () => { firstParticle = undefined; },
    rect: (x, y) => { firstParticle ??= [x, y]; },
    fill: () => cpuDraws.push(firstParticle),
  }, { hidden: true });
  const riftCanvas = canvas({
    setTransform: () => riftDraws.push([]),
    fillRect: (...rect) => riftDraws.at(-1).push(rect),
  });

  const image = { naturalWidth: 650 };
  const matrix = {
    clientWidth: 650,
    clientHeight: 480,
    querySelector: selector => ({ img: image, canvas: matrixCanvas })[selector],
  };
  const plate = { clientWidth: 460, clientHeight: 450, dataset: {}, querySelectorAll: () => [gpu, cpu] };
  const rift = {
    clientWidth: 460,
    clientHeight: 12,
    top: 900,
    querySelector: () => riftCanvas,
    getBoundingClientRect() { return { top: this.top }; },
  };
  const projects = [0, 650, 1300].map(top => ({
    top,
    getBoundingClientRect() { return { top: this.top, bottom: this.top + 650 }; },
  }));
  const document = Object.assign(new EventTarget(), {
    documentElement: {},
    visibilityState: "visible",
    querySelector: selector => ({ ".matrix": matrix, ".plate": plate, ".rift": rift })[selector],
    querySelectorAll: () => projects,
  });
  Object.defineProperty(document, "hidden", { get: () => document.visibilityState === "hidden" });

  const window = Object.assign(new EventTarget(), {
    document,
    innerHeight: 1000,
    devicePixelRatio: 1,
    getComputedStyle: () => ({ getPropertyValue: () => "#123456" }),
    matchMedia: () => motion,
    IntersectionObserver: class {
      constructor(callback) { this.callback = callback; }
      observe(target) { intersections.set(target, this.callback); }
    },
    ResizeObserver: class { observe() {} },
    requestAnimationFrame(callback) {
      frames.set(++nextFrame, callback);
      return nextFrame;
    },
    cancelAnimationFrame: id => frames.delete(id),
  });
  window.window = window;
  script.runInNewContext(window);
  window.dispatchEvent(new Event("load"));

  function runFrame() {
    time += 16;
    for (const [id, callback] of [...frames]) {
      if (frames.delete(id)) callback(time);
    }
  }

  return {
    matrix, matrixCanvas, plate, gpu, cpu, projects, rift, riftCanvas, cpuDraws, riftDraws,
    get gpuDraws() { return gpuDraws; },
    get pendingFrames() { return frames.size; },
    intersect(target, isIntersecting) { intersections.get(target)([{ target, isIntersecting }]); },
    setVisibility(state) {
      document.visibilityState = state;
      document.dispatchEvent(new Event("visibilitychange"));
    },
    reduceMotion() {
      motion.matches = true;
      motion.dispatchEvent(new Event("change"));
    },
    scroll: () => window.dispatchEvent(new Event("scroll")),
    runFrame,
    drainFrames() {
      for (let frame = 0; frame < 100 && frames.size; frame++) runFrame();
      assert.equal(frames.size, 0, "rendering should settle within 100 frames");
    },
  };
}

test("a hidden tab cancels pending paints and ignores scroll until visible again", () => {
  const site = loadSite();
  site.intersect(site.plate, true);
  assert.equal(site.pendingFrames, 1);

  site.setVisibility("hidden");
  assert.equal(site.pendingFrames, 0);
  site.scroll();
  assert.equal(site.pendingFrames, 0);

  site.setVisibility("visible");
  assert.equal(site.pendingFrames, 1);
  site.runFrame();
  assert.ok(site.cpu.classList.contains("painted"));
});

test("the matrix queues frames only while intersecting", () => {
  const site = loadSite();
  site.intersect(site.matrix, false);
  assert.equal(site.pendingFrames, 0);

  site.intersect(site.matrix, true);
  assert.equal(site.pendingFrames, 1);
  site.runFrame();
  assert.ok(site.matrixCanvas.classList.contains("painted"));
  assert.equal(site.pendingFrames, 1);

  site.intersect(site.matrix, false);
  assert.equal(site.pendingFrames, 0);
});

test("enabling reduced motion during a project morph reveals the still and stops painting", () => {
  const site = loadSite();
  site.intersect(site.plate, true);
  site.runFrame();
  site.projects[1].top = 400;
  site.scroll();
  site.runFrame();
  assert.ok(site.cpu.classList.contains("painted"));
  assert.equal(site.pendingFrames, 1);
  const paints = site.cpuDraws.length;

  site.reduceMotion();
  site.runFrame();
  assert.equal(site.cpu.classList.contains("painted"), false);
  assert.equal(site.cpuDraws.length, paints);
  assert.equal(site.pendingFrames, 0);
});

test("the matrix reveal removes its painted overlay once it finishes", () => {
  const site = loadSite();
  site.intersect(site.matrix, true);
  site.runFrame();
  assert.ok(site.matrixCanvas.classList.contains("painted"));

  site.drainFrames();
  assert.equal(site.matrixCanvas.classList.contains("painted"), false);
});

test("the project still switches when the next project's top reaches the reading line", () => {
  const site = loadSite();
  site.reduceMotion();
  site.intersect(site.plate, true);
  site.runFrame();

  site.projects[1].top = 541;
  site.scroll();
  site.runFrame();
  assert.equal(site.plate.dataset.project ?? "0", "0");

  site.projects[1].top = 540;
  site.scroll();
  site.runFrame();
  assert.equal(site.plate.dataset.project, "1");
});

test("the project particles keep moving after the first morph frame and then settle", () => {
  const site = loadSite();
  site.intersect(site.plate, true);
  site.runFrame();
  assert.equal(site.pendingFrames, 0);

  site.projects[1].top = 400;
  site.scroll();
  site.runFrame();
  const firstPosition = site.cpuDraws.at(-1);
  assert.equal(site.pendingFrames, 1);

  site.runFrame();
  assert.notDeepEqual(site.cpuDraws.at(-1), firstPosition);
  site.drainFrames();
});

test("the project plate paints with 2D when WebGL is unavailable", () => {
  const site = loadSite();
  site.intersect(site.plate, true);
  site.runFrame();

  assert.equal(site.gpu.hidden, true);
  assert.equal(site.cpu.hidden, false);
  assert.ok(site.cpu.classList.contains("painted"));
  assert.equal(site.cpuDraws.length, 1);
});

test("the project plate switches from WebGL to 2D after context loss", () => {
  const site = loadSite({ webgl: true });
  site.intersect(site.plate, true);
  site.runFrame();
  assert.equal(site.gpu.hidden, false);
  assert.ok(site.gpu.classList.contains("painted"));
  assert.equal(site.gpuDraws, 1);
  assert.equal(site.cpu.hidden, true);

  site.gpu.dispatchEvent(new Event("webglcontextlost"));
  assert.equal(site.gpu.classList.contains("painted"), false);
  assert.equal(site.gpu.hidden, true);
  assert.equal(site.cpu.hidden, false);
  site.runFrame();
  assert.ok(site.cpu.classList.contains("painted"));
  assert.equal(site.cpuDraws.length, 1);
  assert.equal(site.gpuDraws, 1);
});

test("scrolling redraws the visible rift with a wider opening", () => {
  const site = loadSite();
  site.intersect(site.rift, true);
  site.runFrame();
  assert.ok(site.riftCanvas.classList.contains("painted"));
  assert.equal(site.riftDraws.length, 1);
  assert.equal(site.pendingFrames, 0);

  site.rift.top = 650;
  site.scroll();
  site.runFrame();
  assert.equal(site.riftDraws.length, 2);
  // The second rectangle is the left side of the first row. It shrinks as the gap opens.
  assert.ok(site.riftDraws[1][1][2] < site.riftDraws[0][1][2]);
});
