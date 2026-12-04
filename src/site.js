'use strict';

const motion = matchMedia('(prefers-reduced-motion: reduce)');
const rootStyle = getComputedStyle(document.documentElement);
const color = (token, style = rootStyle) => style.getPropertyValue(token).trim();
const channels = hex => hex.slice(1).match(/../g).map(value => parseInt(value, 16));
const clamp = value => Math.max(0, Math.min(1, value));

// Adapted from the technique demos. Only visible, dirty surfaces request frames.
function observeFrames(element, paint) {
  let visible = false;
  let pending = 0;
  let previous;

  function request() {
    if (visible && !document.hidden && !pending) pending = requestAnimationFrame(frame);
  }

  function stop() {
    cancelAnimationFrame(pending);
    pending = 0;
    previous = undefined;
  }

  function frame(time) {
    pending = 0;
    if (!visible || document.hidden) return;
    const delta = previous === undefined ? 16.67 : Math.min(32, time - previous);
    previous = time;
    if (paint(delta, motion.matches) && !motion.matches) request();
    else previous = undefined;
  }

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) request();
    else stop();
  }).observe(element);
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : request());
  motion.addEventListener('change', request);
  new ResizeObserver(request).observe(element);
  return request;
}

function fit(canvas, element) {
  const { clientWidth: width, clientHeight: height } = element;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const pixelsWide = Math.max(1, Math.round(width * ratio));
  const pixelsHigh = Math.max(1, Math.round(height * ratio));
  if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
    canvas.width = pixelsWide;
    canvas.height = pixelsHigh;
  }
  return { width, height, ratio };
}

function programFor(gl, vertex, fragment) {
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    const compiled = gl.getShaderParameter(shader, gl.COMPILE_STATUS);
    if (compiled) gl.attachShader(program, shader);
    gl.deleteShader(shader);
    if (!compiled) {
      gl.deleteProgram(program);
      return null;
    }
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  return program;
}

function randomSequence(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function matrixReveal() {
  const matrix = document.querySelector('.matrix');
  const image = matrix.querySelector('img');
  const canvas = matrix.querySelector('canvas');
  const context = canvas.getContext('2d');
  if (!context || !image.naturalWidth || motion.matches) return;

  // The dot-matrix text mask is baked into the still. These flat pixels open across it.
  const random = randomSequence(7927);
  const dots = [];
  for (let y = 16; y < 465; y += 8) {
    for (let x = 16; x < 635; x += 8) {
      dots.push({ x, y, delay: .48 * x / 650 + random() * .49, flare: random() > .88 });
    }
  }
  const dim = color('--dot');
  const ink = color('--spark');
  const background = color('--matrix');
  let elapsed = 0;

  observeFrames(matrix, (delta, reduced) => {
    elapsed = reduced ? 920 : Math.min(920, elapsed + delta);
    if (elapsed === 920) {
      canvas.classList.remove('painted');
      return false;
    }
    const progress = elapsed / 920;
    fit(canvas, matrix);
    context.setTransform(canvas.width / 650, 0, 0, canvas.height / 480, 0, 0);
    context.drawImage(image, 0, 0);
    for (const { x, y, delay, flare } of dots) {
      if (delay <= progress) continue;
      context.fillStyle = background;
      context.fillRect(x, y, 6, 6);
      context.fillStyle = flare ? ink : dim;
      context.fillRect(x, y, flare ? 3 : 2, flare ? 3 : 2);
    }
    canvas.classList.add('painted');
    return true;
  });
}

function particleShapes(count) {
  // Ranked bars, an illustrative node graph and an audio-like wave, from the morph demo.
  const nodes = [[-.82,.1],[-.63,-.53],[-.52,.57],[-.27,-.06],[-.13,.74],
    [.07,-.59],[.23,.25],[.58,.66],[.68,-.27],[.83,.12]];
  const edges = [[0,1],[0,2],[0,3],[1,3],[1,5],[2,3],[2,4],[3,4],[3,5],[3,6],
    [4,6],[4,7],[5,6],[5,8],[6,7],[6,8],[6,9],[7,9],[8,9]];
  const [bars, graph, wave, burst] = Array.from({ length: 4 }, () => new Float32Array(count * 2));
  const random = randomSequence(3181);

  for (let i = 0; i < count; i++) {
    const index = i * 2;
    const bar = i % 7;
    bars[index] = -.84 + bar * .25 + random() * .155;
    bars[index + 1] = .71 - random() * (1.48 - bar * .182);
    if (i % 5 < 3) {
      const [x, y] = nodes[i % nodes.length];
      const angle = random() * Math.PI * 2;
      const radius = Math.sqrt(random()) * .09;
      graph[index] = x + Math.cos(angle) * radius;
      graph[index + 1] = y + Math.sin(angle) * radius;
    } else {
      const [a, b] = edges[Math.floor(i / 5) % edges.length].map(node => nodes[node]);
      const along = random();
      graph[index] = a[0] + (b[0] - a[0]) * along + (random() - .5) * .018;
      graph[index + 1] = a[1] + (b[1] - a[1]) * along + (random() - .5) * .018;
    }
    const x = random() * 1.9 - .95;
    const envelope = (1 - Math.abs(x)) * (.55 + .45 * Math.cos(x * 7) ** 2);
    wave[index] = x;
    wave[index + 1] = Math.sin(x * 34) * envelope * (.5 + random() * .45) + (random() - .5) * .06;
    const angle = random() * Math.PI * 2;
    const distance = .34 + random() * .58;
    burst[index] = Math.cos(angle) * distance;
    burst[index + 1] = Math.sin(angle) * distance;
  }
  return { shapes: [bars, graph, wave], burst };
}

function webglParticles(canvas, count) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false });
  if (!gl) return null;
  const program = programFor(gl, `
    attribute vec2 point;
    uniform vec2 scale;
    uniform float size;
    void main() {
      gl_Position = vec4(point.x * scale.x, -point.y * scale.y, 0.0, 1.0);
      gl_PointSize = size;
    }`, `
    precision mediump float;
    uniform vec3 ink;
    void main() {
      if (length(gl_PointCoord - 0.5) > 0.49) discard;
      gl_FragColor = vec4(ink, 0.83);
    }`);
  if (!program) return null;

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, count * 2 * Float32Array.BYTES_PER_ELEMENT, gl.DYNAMIC_DRAW);
  const position = gl.getAttribLocation(program, 'point');
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(position);
  const scale = gl.getUniformLocation(program, 'scale');
  const size = gl.getUniformLocation(program, 'size');
  const ink = gl.getUniformLocation(program, 'ink');
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  return ({ width, height, ratio }, span, points, rgb) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(scale, span * 2 / width, span * 2 / height);
    gl.uniform1f(size, Math.max(2, 2.1 * ratio));
    gl.uniform3fv(ink, rgb);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, points);
    gl.drawArrays(gl.POINTS, 0, count);
  };
}

function workMorph() {
  const plate = document.querySelector('.plate');
  const [gpu, cpu] = plate.querySelectorAll('canvas');
  const count = 3900;
  const inks = ['--bar', '--graph', '--wave'].map(key => channels(color(key)).map(value => value / 255));
  const { shapes, burst } = particleShapes(count);
  const steps = [...document.querySelectorAll('.project')].slice(0, shapes.length);
  const displayed = new Float32Array(shapes[0]);
  const from = new Float32Array(displayed);
  const fromInk = [...inks[0]];
  const ink = [...inks[0]];
  let active = 0;
  let elapsed = 760;
  let renderGPU;
  let context;
  let rendererInitialized = false;

  function chooseRenderer(useGPU) {
    gpu.hidden = !useGPU;
    cpu.hidden = useGPU;
    if (!useGPU) context = cpu.getContext('2d');
  }

  const schedule = observeFrames(plate, (delta, reduced) => {
    const readingLine = innerHeight * .54;
    const next = steps.reduce((selected, section, index) =>
      section.getBoundingClientRect().top <= readingLine ? index : selected, 0);
    if (next !== active) {
      from.set(displayed);
      fromInk.splice(0, fromInk.length, ...ink);
      active = next;
      elapsed = 0;
      plate.dataset.project = String(active);
    }
    if (reduced) {
      elapsed = 760;
      displayed.set(shapes[active]);
      ink.splice(0, ink.length, ...inks[active]);
      gpu.classList.remove('painted');
      cpu.classList.remove('painted');
      return false;
    }
    if (!rendererInitialized) {
      rendererInitialized = true;
      renderGPU = webglParticles(gpu, count);
      chooseRenderer(Boolean(renderGPU));
    }
    if (!renderGPU && !context) return false;

    elapsed = Math.min(760, elapsed + delta);
    const progress = elapsed / 760;
    const eased = progress * progress * (3 - 2 * progress);
    const spread = Math.sin(progress * Math.PI) ** 2;
    for (let i = 0; i < displayed.length; i++) {
      displayed[i] = from[i] + (shapes[active][i] - from[i]) * eased + burst[i] * spread;
    }
    for (let i = 0; i < ink.length; i++) ink[i] = fromInk[i] + (inks[active][i] - fromInk[i]) * eased;

    const canvas = renderGPU ? gpu : cpu;
    const view = fit(canvas, plate);
    const { width, height, ratio } = view;
    const span = Math.min(width * .45, height * .44);
    if (renderGPU) renderGPU(view, span, displayed, ink);
    else {
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      context.fillStyle = 'rgb(' + ink.map(value => Math.round(value * 255)).join(' ') + ')';
      context.beginPath();
      for (let i = 0; i < displayed.length; i += 2) {
        context.rect(width / 2 + displayed[i] * span, height / 2 + displayed[i + 1] * span, 1.4, 1.4);
      }
      context.fill();
    }
    canvas.classList.add('painted');
    return progress < 1;
  });

  window.addEventListener('scroll', schedule, { passive: true });
  gpu.addEventListener('webglcontextlost', () => {
    renderGPU = null;
    gpu.classList.remove('painted');
    chooseRenderer(false);
    schedule();
  });
}

function riftTransition() {
  const strip = document.querySelector('.rift');
  const canvas = strip.querySelector('canvas');
  const context = canvas.getContext('2d');
  if (!context) return;

  const upper = color('--paper');
  const lower = color('--about-paper');
  const edge = color('--ridge');
  const live = color('--spark');

  // Split individual raster rows along a jagged seam as the Work surface opens.
  const schedule = observeFrames(strip, (_, reduced) => {
    const { width, height, ratio } = fit(canvas, strip);
    const progress = reduced ? .55 : clamp((innerHeight * .92 - strip.getBoundingClientRect().top) / (innerHeight * .55));
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.fillStyle = lower;
    context.fillRect(0, 0, width, height);
    for (let y = 0, row = 0; y < height; y += 3, row++) {
      const noise = Math.sin(row * 13.3) * .5 + .5;
      const split = width * (.43 + .12 * noise + .065 * Math.sin(row * .21));
      const local = clamp((progress - noise * .13) / .87);
      const distance = (local * local + local * .29) * width;
      const edgeHeight = Math.min(3, height - y);
      context.fillStyle = upper;
      context.fillRect(0, y, Math.max(0, split - distance), edgeHeight);
      context.fillRect(split + distance, y, Math.max(0, width - split - distance), edgeHeight);
      if (split > distance && width > split + distance) {
        context.fillStyle = row % 4 === 0 ? live : edge;
        context.fillRect(split - distance - 1, y, 2, edgeHeight);
        context.fillRect(split + distance, y, 2, edgeHeight);
      }
    }
    canvas.classList.add('painted');
    return false;
  });
  window.addEventListener('scroll', schedule, { passive: true });
}

window.addEventListener('load', () => {
  if (!window.IntersectionObserver || !window.ResizeObserver) return;
  matrixReveal();
  workMorph();
  riftTransition();
}, { once: true });
