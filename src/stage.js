// The dither effects and the turkey stage. The build puts this file after art.mjs.
// Parts:
//   .orb    a dithered planet with a ring in the hero. The pointer moves its light.
//   .ramp   a dithered edge between the dark ground and the white work field.
//   #walk   the turkey walks and pecks on the top ramp of the work field.
// All work starts after the load, in idle jobs of at most 6 ms, so the page has no long task.
// Every canvas is pixelated and has a size from CSS, so nothing moves the layout.
// The loops run only while their part is on the screen and the tab is visible.
// If the reader asks for reduced motion, each part draws one still frame and a click does nothing.
(() => {
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 50));
  const start = () => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const B4 = bayer(4);
    const B8 = bayer(8);
    const LIME = [216, 245, 154];
    // One dither pixel is 4 CSS pixels.
    const PX = 4;
    const jobs = [];
    let queued = false;
    const pump = (deadline) => {
      const start = performance.now();
      // Leave time for the last job to finish within the 6 ms slot.
      do {
        jobs.shift()();
      } while (
        jobs.length && performance.now() - start < 2 &&
        (!deadline || deadline.timeRemaining() > 3)
      );
      if (jobs.length) idle(pump);
      else queued = false;
    };
    const later = (f) => {
      jobs.push(f);
      if (!queued) {
        queued = true;
        idle(pump);
      }
    };
    const put = (d, i, c) => {
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
      d[i + 3] = 255;
    };
    // Run tick(seconds, dt) at most fps times per second while el is on the screen.
    const loop = (el, fps, tick) => {
      let seen = false;
      let id = 0;
      let last = 0;
      let acc = 0;
      const run = (t) => {
        id = 0;
        if (!seen || document.hidden) return;
        const s = t / 1000;
        const dt = last ? Math.min(0.1, s - last) : 0;
        last = s;
        acc += dt;
        if (acc >= 1 / fps || tick.fast) {
          tick(s, acc);
          acc = 0;
        }
        id = requestAnimationFrame(run);
      };
      const wake = () => {
        if (!id && seen && !document.hidden) {
          last = 0;
          id = requestAnimationFrame(run);
        }
      };
      new IntersectionObserver((e) => {
        seen = e[e.length - 1].isIntersecting;
        wake();
      }).observe(el);
      document.addEventListener("visibilitychange", wake);
      return wake;
    };

    // The planet. The light comes from the top left, or from the pointer.
    const orb = document.querySelector(".orb");
    if (orb) {
      const hero = orb.parentElement;
      const name = document.getElementById("name");
      const ctx = orb.getContext("2d");
      let img;
      let W = 0;
      let H = 0;
      let cx = 0;
      let cy = 0;
      let r = 0;
      let light = [-0.55, -0.6, 0.58];
      const place = () => {
        const box = orb.getBoundingClientRect();
        const col = hero.getBoundingClientRect();
        W = orb.width = Math.ceil(box.width / PX);
        H = orb.height = Math.ceil(box.height / PX);
        img = ctx.createImageData(W, H);
        const right = (col.right - box.left) / PX;
        const room = W - right;
        if (room > 75) {
          // Wide screen: the planet is in the empty space to the right of the column.
          r = Math.min(room * 0.27, H * 0.24);
          cx = right + room * 0.5;
          cy = H * 0.4;
        } else {
          // Narrow screen: a small planet above the name.
          const top = (name.getBoundingClientRect().top - box.top) / PX;
          r = Math.min(W * 0.12, top * 0.36);
          cx = W - 5 - r * 1.9;
          cy = top * 0.5;
        }
      };
      const tilt = -0.32;
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);
      const draw = (s) => {
        const d = img.data;
        d.fill(0);
        const spin = s * 0.12;
        const [lx, ly, lz] = light;
        const x0 = Math.max(0, Math.floor(cx - r * 2));
        const x1 = Math.min(W, Math.ceil(cx + r * 2));
        const y0 = Math.max(0, Math.floor(cy - r * 1.2));
        const y1 = Math.min(H, Math.ceil(cy + r * 1.2));
        for (let y = y0; y < y1; y++)
          for (let x = x0; x < x1; x++) {
            const u = (x + 0.5 - cx) / r;
            const v = (y + 0.5 - cy) / r;
            const t = B8[(y & 7) * 8 + (x & 7)];
            // The ring, in the plane of the tilted equator.
            const ru = u * ct + v * st;
            const rv = (-u * st + v * ct) / 0.28;
            const rd = Math.hypot(ru, rv);
            const onRing = rd > 1.38 && rd < 1.82 && ((rd * 9) | 0) % 3 !== 0;
            const q = u * u + v * v;
            const front = rv > 0;
            if (q < 1 && !(onRing && front)) {
              const nz = Math.sqrt(1 - q);
              const lam = Math.max(0, u * lx + v * ly + nz * lz);
              const lon = Math.atan2(u, nz) + spin;
              const lat = Math.asin(v);
              const band =
                0.5 + 0.5 * Math.sin(lat * 10 + Math.sin(lon * 3) * 1.4);
              const val = lam * (0.7 + 0.3 * band);
              const k = ditherTone(val * 3, t);
              if (k > 0)
                put(d, (y * W + x) * 4, k > 2 ? LIME : k > 1 ? STONE : GREY);
              continue;
            }
            if (onRing) {
              const lit = 0.35 + 0.4 * (1 - (ru + 1.82) / 3.64);
              if (lit > t)
                put(d, (y * W + x) * 4, lit > 0.62 && t < 0.2 ? LIME : STONE);
            }
          }
        ctx.putImageData(img, 0, 0);
      };
      later(() => {
        place();
        draw(0);
        orb.classList.add("live");
      });
      if (!still) {
        const wake = loop(orb, 12, draw);
        hero.addEventListener("pointermove", (e) => {
          if (e.pointerType !== "mouse") return;
          const box = orb.getBoundingClientRect();
          const dx = (e.clientX - box.left) / PX - cx;
          const dy = (e.clientY - box.top) / PX - cy;
          const n = Math.hypot(dx, dy, r * 1.6) || 1;
          light = [dx / n, dy / n, (r * 1.6) / n];
          wake();
        });
      }
      addEventListener("resize", () => later(() => (place(), draw(0))), {
        passive: true,
      });
    }

    // The ramps: a field from 0 (dark) to 1 (white) with a soft wave, at 4 CSS pixels per dither pixel.
    const ramp = (cv, up) => {
      const ctx = cv.getContext("2d");
      const w = (cv.width = Math.max(1, Math.ceil(cv.clientWidth / PX)));
      const h = (cv.height = Math.max(1, Math.ceil(cv.clientHeight / PX)));
      const img = ctx.createImageData(w, h);
      const d = img.data;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          // The up ramp is the exact mirror image of the down ramp, threshold included.
          const ty = up ? h - 1 - y : y;
          const f = ty / (h - 1);
          const v = f + 0.1 * Math.sin(x * 0.05 + f * 3) * (1 - f) * f * 4;
          put(
            d,
            (y * w + x) * 4,
            v > B8[(ty & 7) * 8 + (x & 7)] ? FIELD : SOOT,
          );
        }
      return { ctx, img, w, h };
    };
    const ramps = () => {
      for (const cv of document.querySelectorAll(".ramp.up")) {
        const g = ramp(cv, true);
        g.ctx.putImageData(g.img, 0, 0);
      }
    };
    later(ramps);

    const walk = document.getElementById("walk");
    if (!walk) return;
    const cv = walk.querySelector(".turkey");
    const ctx = cv.getContext("2d");
    const rcv = walk.querySelector(".ramp");
    const frames = [];
    let scale = 1;
    let x;
    let y;
    let dir = 1;
    let pose = 0;
    let ready = false;
    let base;
    let shadow;
    let rampTop;
    let scatter;
    let scatterPixels;
    let particles;
    let mode = -1;
    let hitX;
    let hitY;
    let flight = 0;
    let walkTime = 0;
    let until = 3.5;
    let peck = false;
    let peckStart = 0;

    const minX = 4;
    const maxX = () => Math.max(minX, cv.width - TURKEY_W - minX);

    const spot = () => {
      const { ctx, img, w, h } = base;
      const d = shadow.data;
      d.set(img.data);
      const cx = (x + (dir === 1 ? 35 : TURKEY_W - 35)) * scale / PX;
      const cy = (y + TURKEY_H) * scale / PX - rampTop / PX;
      const rx = 19 * scale / PX;
      const ry = 7 * scale / PX;
      // The spot darkens only the white pixels of the ramp.
      for (let sy = Math.max(0, Math.floor(cy - ry)); sy <= Math.min(h - 1, cy + ry); sy++)
        for (let sx = Math.max(0, Math.floor(cx - rx)); sx <= Math.min(w - 1, cx + rx); sx++) {
          const u = (sx - cx) / rx;
          const v = (sy - cy) / ry;
          const e = 1 - u * u - v * v;
          const i = (sy * w + sx) * 4;
          if (d[i] > 128 && e * 0.9 > B4[(sy & 3) * 4 + (sx & 3)])
            put(d, i, STONE);
        }
      ctx.putImageData(shadow, 0, 0);
    };

    const draw = () => {
      const left = Math.round(x);
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.save();
      ctx.translate(dir === 1 ? left : left + TURKEY_W, y);
      ctx.scale(dir, 1);
      ctx.drawImage(frames[pose].image, 0, 0);
      ctx.restore();
      spot();
    };

    const place = () => {
      const previousScale = scale;
      scale = Number(getComputedStyle(walk).getPropertyValue("--turkey-pixel"));
      cv.width = Math.ceil(walk.clientWidth / scale);
      cv.height = Math.ceil(walk.clientHeight / scale);
      const left = x === undefined || still
        ? cv.width * 0.62 - TURKEY_W / 2
        : x * previousScale / scale;
      x = clamp(left, minX, maxX());
      rampTop = rcv.offsetTop;
      y = Math.round(rampTop / scale) - TURKEY_H + 7;
      base = ramp(rcv, false);
      shadow = base.ctx.createImageData(base.w, base.h);
      particles = null;
      scatter = null;
      scatterPixels = null;
      draw();
    };

    const prepare = (frame, colors) => {
      const image = document.createElement("canvas");
      image.width = TURKEY_W;
      image.height = TURKEY_H;
      const source = image.getContext("2d");
      const data = source.createImageData(TURKEY_W, TURKEY_H);
      const cells = [];
      for (let i = 0; i < colors.length; i++)
        if (colors[i]) put(data.data, i * 4, TURKEY_PALETTE[colors[i]]);
      const pixels = new Uint32Array(data.data.buffer);
      for (let sy = 0; sy < TURKEY_H; sy += 2)
        for (let sx = 0; sx < TURKEY_W; sx += 2) {
          const i = sy * TURKEY_W + sx;
          if (pixels[i] || pixels[i + 1] || pixels[i + TURKEY_W] || pixels[i + TURKEY_W + 1])
            cells.push(sx, sy);
        }
      source.putImageData(data, 0, 0);
      frames[frame] = { image, pixels, cells };
    };

    // A cell carries up to four colored pixels. Keep its offset and speed until it lands.
    const cellX = (sx) => dir === 1 ? sx : TURKEY_W - 2 - sx;
    const throwAt = (px, py) => {
      mode = (mode + 1) % 4;
      flight = [0.34, 0.7, 0.58, 0.88][mode];
      hitX = px;
      hitY = py;
      const { cells } = frames[pose];
      particles ||= new Float32Array(cells.length * 2);
      if (!scatter) {
        scatter = ctx.createImageData(cv.width, cv.height);
        scatterPixels = new Uint32Array(scatter.data.buffer);
      }
      for (let i = 0; i < cells.length; i += 2) {
        const j = i * 2;
        const dx = x + cellX(cells[i]) + particles[j] - px;
        const dy = y + cells[i + 1] + particles[j + 1] - py;
        const d = Math.hypot(dx, dy) || 1;
        const r = Math.random();
        const noise = (Math.random() - 0.5) * 90;
        let vx;
        let vy;
        if (mode === 0) {
          const speed = 220 + r * 430;
          vx = dx / d * speed + noise;
          vy = dy / d * speed + noise;
        } else if (mode === 1) {
          const speed = 130 + r * 270;
          vx = -dy / d * speed;
          vy = dx / d * speed;
        } else {
          vx = noise;
          vy = -(mode === 2 ? 90 + r * 220 : r * 190);
        }
        particles[j + 2] += vx / scale;
        particles[j + 3] += vy / scale;
      }
    };

    const drawScatter = (dt) => {
      flight -= dt;
      const free = flight > 0;
      const drag = Math.exp(-(free ? 2 : 9) * dt);
      const { cells, pixels } = frames[pose];
      const out = scatterPixels;
      const floor = y + TURKEY_H - 2;
      const left = Math.round(x);
      let energy = 0;
      out.fill(0);
      for (let i = 0; i < cells.length; i += 2) {
        const j = i * 2;
        const sx = cells[i];
        const sy = cells[i + 1];
        const homeX = left + cellX(sx);
        const homeY = y + sy;
        let ox = particles[j];
        let oy = particles[j + 1];
        let ax = -94 * ox;
        let ay = -94 * oy;
        if (free) {
          ax = 0;
          ay = mode === 2 ? -100 / scale : mode === 3 ? 1150 / scale : 0;
          if (mode === 1) {
            const dx = homeX + ox - hitX;
            const dy = homeY + oy - hitY;
            const force = 210 / (scale * (Math.hypot(dx, dy) || 1));
            ax = (-dy - dx * 0.3) * force;
            ay = (dx - dy * 0.3) * force;
          }
        }
        const vx = (particles[j + 2] + ax * dt) * drag;
        let vy = (particles[j + 3] + ay * dt) * drag;
        ox += vx * dt;
        oy += vy * dt;
        if (free && mode === 3 && homeY + oy > floor) {
          oy = floor - homeY;
          vy *= -0.42;
        }
        particles[j] = ox;
        particles[j + 1] = oy;
        particles[j + 2] = vx;
        particles[j + 3] = vy;
        energy = Math.max(
          energy, Math.abs(ox), Math.abs(oy), Math.abs(vx) * 0.05, Math.abs(vy) * 0.05,
        );
        const px = homeX + Math.round(ox);
        const py = homeY + Math.round(oy);
        for (let dy = 0; dy < 2; dy++) {
          if (py + dy < 0 || py + dy >= cv.height) continue;
          for (let dx = 0; dx < 2; dx++) {
            const destX = px + (dir === 1 ? dx : 1 - dx);
            const color = pixels[(sy + dy) * TURKEY_W + sx + dx];
            if (color && destX >= 0 && destX < cv.width) out[(py + dy) * cv.width + destX] = color;
          }
        }
      }
      if (!free && energy < 0.45) {
        particles = null;
        draw();
      } else ctx.putImageData(scatter, 0, 0);
    };

    const step = (dt) => {
      walkTime += dt;
      if (walkTime >= until) {
        peck = !peck;
        if (peck) peckStart = walkTime;
        until = walkTime + (peck ? 1.6 : 3 + Math.random() * 4);
        if (!peck && Math.random() < 0.3) dir = -dir;
      }
      if (peck) pose = [0, 4, 5, 4][Math.floor((walkTime - peckStart) * 5) % 4];
      else {
        x += dir * 34 * dt / scale;
        if (x < minX || x > maxX()) {
          dir = x < minX ? 1 : -1;
          x = clamp(x, minX, maxX());
        }
        pose = (pose + 1) % 4;
      }
      draw();
    };

    const animate = () => {
      let elapsed = 0;
      const frame = (s, dt) => {
        if (particles) drawScatter(Math.min(dt, 0.034));
        else if (frames[5]) {
          elapsed += dt;
          if (elapsed >= 0.125) {
            step(elapsed);
            elapsed = 0;
          }
        }
        frame.fast = Boolean(particles);
      };
      const wake = loop(walk, 60, frame);
      walk.addEventListener("click", (e) => {
        const box = cv.getBoundingClientRect();
        throwAt(
          (e.clientX - box.left) * cv.width / box.width,
          (e.clientY - box.top) * cv.height / box.height,
        );
        frame.fast = true;
        wake();
      });
    };

    // Paint four rows per idle job and show the first pose as soon as it is ready.
    const loadPose = (frame) => {
      const colors = new Uint8Array(TURKEY_W * TURKEY_H);
      const paint = turkeyRows(frame, B4);
      for (let row = 0; row < TURKEY_H; row += 4)
        later(() => paint(colors, row, row + 4));
      later(() => {
        prepare(frame, colors);
        if (frame === 0) later(() => {
          place();
          ready = true;
          walk.classList.add("live");
          if (!still) animate();
        });
        if (!still && frame < 5) loadPose(frame + 1);
      });
    };
    loadPose(0);
    addEventListener("resize", () => {
      if (ready) later(place);
    }, { passive: true });
  };
  if (document.readyState === "complete") idle(start);
  else addEventListener("load", () => idle(start), { once: true });
})();
