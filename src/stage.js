// The dither effects and the two ASCII stages. The build puts this file after art.mjs in dist/app.js.
// Parts:
//   .orb    a dithered planet with a ring in the hero. The pointer moves its light.
//   .ramp   a dithered edge between the dark ground and the white work field.
//   #walk   the turkey walks and pecks on the top ramp of the work field.
//   #nap    the bearcat sleeps on a branch above the footer.
// All work starts after the load, in idle jobs of at most 6 ms, so the page has no long task.
// Every canvas is pixelated and has a size from CSS, so nothing moves the layout.
// The loops run only while their part is on the screen and the tab is visible.
// If the reader asks for reduced motion, each part draws one still frame and a click does nothing.
(() => {
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 50));
  const start = () => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Ordered dither: a Bayer matrix gives each pixel a fixed threshold, so the pattern does not flicker.
    const bayer = (n) => {
      let m = [0];
      for (let s = 1; s < n; s *= 2) {
        const next = new Array(s * s * 4);
        for (let y = 0; y < s; y++)
          for (let x = 0; x < s; x++) {
            const v = m[y * s + x] * 4;
            next[y * 2 * s + x] = v;
            next[y * 2 * s + x + s] = v + 2;
            next[(y + s) * 2 * s + x] = v + 3;
            next[(y + s) * 2 * s + x + s] = v + 1;
          }
        m = next;
      }
      return m.map((v) => (v + 0.5) / (n * n));
    };
    const B4 = bayer(4);
    const B8 = bayer(8);
    const SOOT = [17, 17, 16];
    const FIELD = [245, 245, 242];
    const GREY = [43, 43, 40];
    const STONE = [93, 93, 85];
    const LIME = [216, 245, 154];
    // One dither pixel is 4 CSS pixels.
    const PX = 4;
    const jobs = [];
    const pump = () => {
      const t = performance.now();
      while (jobs.length && performance.now() - t < 6) jobs.shift()();
      if (jobs.length) idle(pump);
    };
    const later = (f) => {
      jobs.push(f);
      if (jobs.length === 1) idle(pump);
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
              const lv = val * 3;
              let k = Math.floor(lv);
              if (lv - k > t) k++;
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

    // A stage of glyph figures. Each cell has an offset and a speed, so a click can throw the glyphs
    // and a spring brings them home.
    // Palette: codes 0 to 9 (the turkey and the branch), a to c (the bearcat), and the ink.
    const PAL = [
      "#a87a4f",
      "#c9915a",
      "#e07a45",
      "#f0b93a",
      "#ff5a5f",
      "#efe0bb",
      "#a9c4d4",
      "#ffa53a",
      "#ecebe6",
      "#7fbf5a",
      "#77736a",
      "#a9a497",
      "#ecebe6",
      "#f5f5f2",
    ];
    const hex = (s) => {
      const n = parseInt(s.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    };
    const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
    // Three tones for each color: shadow, base and light.
    const styles = [];
    for (const p of PAL) {
      const c = hex(p);
      for (const m of [
        mix(c, [0, 0, 0], 0.4),
        c,
        mix(c, [255, 255, 255], 0.35),
      ])
        styles.push(`rgb(${m})`);
    }
    const glyphs = (stage, figs, setup, tick) => {
      const cv = stage.querySelector(".glyphs");
      const ctx = cv.getContext("2d");
      const st = {
        w: 0,
        h: 0,
        cw: 8,
        lh: 12,
        dpr: 1,
        font: "",
      };
      const fig = (W, H) => ({
        W,
        H,
        x: 0,
        y: 0,
        f: null,
        ox: new Float32Array(W * H),
        oy: new Float32Array(W * H),
        vx: new Float32Array(W * H),
        vy: new Float32Array(W * H),
      });
      const list = figs.map(([W, H]) => fig(W, H));
      const place = () => {
        const box = stage.getBoundingClientRect();
        st.w = Math.max(1, Math.round(box.width));
        st.h = Math.max(1, Math.round(box.height));
        st.dpr = Math.min(2, window.devicePixelRatio || 1);
        cv.width = Math.round(st.w * st.dpr);
        cv.height = Math.round(st.h * st.dpr);
        const cs = getComputedStyle(stage);
        st.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        ctx.font = st.font;
        st.cw = ctx.measureText("M").width;
        st.lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.15;
        setup(st, list);
      };
      const buckets = styles.map(() => []);
      const draw = () => {
        ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
        ctx.clearRect(0, 0, st.w, st.h);
        ctx.font = st.font;
        ctx.textBaseline = "middle";
        for (const b of buckets) b.length = 0;
        if (st.extra) st.extra(buckets);
        for (const f of list) {
          if (!f.f) continue;
          const { W, H, ox, oy } = f;
          for (let r = 0; r < f.f.t.length; r++) {
            const line = f.f.t[r];
            const kl = f.f.k[r];
            for (let c = 0; c < line.length; c++) {
              const ch = line[c];
              if (ch === " ") continue;
              const k = kl[c] === "." ? 13 : parseInt(kl[c], 36);
              // The tone comes from a light at the top left, with ordered dither between tones.
              const l =
                0.62 - (0.32 * (c - W / 2)) / W - (0.46 * (r - H / 2)) / H;
              const qv = Math.min(1.999, Math.max(0, l * 2));
              let tone = Math.floor(qv);
              if (qv - tone > B4[(r & 3) * 4 + (c & 3)]) tone++;
              const i = r * W + c;
              buckets[k * 3 + tone].push(
                ch,
                f.x + c * st.cw + ox[i],
                f.y + (r + 0.5) * st.lh + oy[i],
              );
            }
          }
        }
        for (let b = 0; b < buckets.length; b++) {
          const l = buckets[b];
          if (!l.length) continue;
          ctx.fillStyle = styles[b];
          for (let j = 0; j < l.length; j += 3)
            ctx.fillText(l[j], l[j + 1], l[j + 2]);
        }
      };
      // A click throws the glyphs: a burst, a spin, steam, or a fall, in turn.
      let clock = 0;
      let hold = 0;
      let mode = -1;
      let hit = null;
      let energy = 0;
      const throwAt = (px, py) => {
        mode = (mode + 1) % 4;
        hit = [px, py];
        hold = clock + [0.6, 1.1, 0.9, 1.3][mode];
        for (const f of list)
          for (let i = 0; i < f.W * f.H; i++) {
            const dx = f.x + (i % f.W) * st.cw + f.ox[i] - px;
            const dy = f.y + Math.floor(i / f.W) * st.lh + f.oy[i] - py;
            const d = Math.hypot(dx, dy) || 1;
            const rnd = Math.random();
            if (mode === 0) {
              const s = 380 + rnd * 620;
              f.vx[i] += (dx / d) * s + (Math.random() - 0.5) * 120;
              f.vy[i] += (dy / d) * s + (Math.random() - 0.5) * 120;
            } else if (mode === 1) {
              const s = 260 + 380 * rnd;
              f.vx[i] += (-dy / d) * s;
              f.vy[i] += (dx / d) * s;
            } else if (mode === 2) {
              f.vx[i] += (Math.random() - 0.5) * 120;
              f.vy[i] -= 120 + rnd * 340;
            } else {
              f.vx[i] += (Math.random() - 0.5) * 160;
              f.vy[i] -= rnd * 260;
            }
          }
        energy = 1;
      };
      const physics = (dt) => {
        energy = 0;
        const free = clock < hold;
        const floor = st.floor || st.h * 0.9;
        for (const f of list) {
          const { W, ox, oy, vx, vy } = f;
          for (let i = 0; i < ox.length; i++) {
            let ax = 0;
            let ay = 0;
            const hy = f.y + Math.floor(i / W) * st.lh;
            let damp = 7;
            if (free) {
              damp = 1.4;
              if (mode === 1) {
                const dx = f.x + (i % W) * st.cw + ox[i] - hit[0];
                const dy = hy + oy[i] - hit[1];
                const d = Math.hypot(dx, dy) || 1;
                ax += (-dy / d) * 500 - (dx / d) * 160;
                ay += (dx / d) * 500 - (dy / d) * 160;
              } else if (mode === 2) ay -= 120;
              else if (mode === 3) ay += 1400;
            } else {
              ax -= 70 * ox[i];
              ay -= 70 * oy[i];
            }
            vx[i] = (vx[i] + ax * dt) * Math.exp(-damp * dt);
            vy[i] = (vy[i] + ay * dt) * Math.exp(-damp * dt);
            ox[i] += vx[i] * dt;
            oy[i] += vy[i] * dt;
            if (free && mode === 3 && hy + oy[i] > floor) {
              oy[i] = floor - hy;
              vy[i] *= -0.42;
            }
            energy +=
              Math.abs(ox[i]) +
              Math.abs(oy[i]) +
              (Math.abs(vx[i]) + Math.abs(vy[i])) * 0.05;
          }
        }
        // Snap home when the movement is too small to see.
        if (energy < 2 && !free) {
          energy = 0;
          for (const f of list) {
            f.ox.fill(0);
            f.oy.fill(0);
            f.vx.fill(0);
            f.vy.fill(0);
          }
        }
      };
      later(() => {
        place();
        tick(st, list, 0, 0);
        draw();
        stage.classList.add("live");
      });
      addEventListener(
        "resize",
        () =>
          later(() => {
            place();
            draw();
          }),
        { passive: true },
      );
      if (still) return;
      // The figures change 8 times per second. The physics runs at the frame rate after a click.
      let acc = 0;
      const frame = (s, dt) => {
        clock = s;
        acc += dt;
        let dirty = false;
        if (acc >= 0.125) {
          tick(st, list, s, acc);
          acc = 0;
          dirty = true;
        }
        if (energy > 0 || clock < hold) {
          physics(dt);
          dirty = true;
        }
        frame.fast = energy > 0 || clock < hold;
        if (dirty) draw();
      };
      const wake = loop(stage, 60, frame);
      stage.addEventListener("click", (e) => {
        const box = stage.getBoundingClientRect();
        throwAt(e.clientX - box.left, e.clientY - box.top);
        if (st.poke) st.poke(clock);
        frame.fast = true;
        wake();
      });
    };

    // The turkey: it walks, turns and pecks at the ground. Its feet stand at the top of the ramp,
    // and a dithered dark spot follows it on the ramp.
    const walk = document.getElementById("walk");
    if (walk) {
      const rcv = walk.querySelector(".ramp");
      let base = null;
      let dir = 1;
      let act = "walk";
      let until = 0;
      let pose = 0;
      const cache = {};
      const frames = (p, d) => (cache[p + "," + d] ||= turkey(p, d));
      const spot = (f, st) => {
        if (!base) return;
        const { ctx, img, w, h } = base;
        const out = ctx.createImageData(w, h);
        const d = out.data;
        d.set(img.data);
        const top = rcv.offsetTop;
        const fw = f.W * st.cw;
        const cx = (f.x + fw * 0.46) / PX;
        const cy = (f.y + f.H * st.lh - top) / PX;
        const rx = (fw * 0.36) / PX;
        const ry = Math.max(2, (st.lh * 1.2) / PX);
        for (
          let y = Math.max(0, Math.floor(cy - ry));
          y <= Math.min(h - 1, cy + ry);
          y++
        )
          for (
            let x = Math.max(0, Math.floor(cx - rx));
            x <= Math.min(w - 1, cx + rx);
            x++
          ) {
            const u = (x - cx) / rx;
            const v = (y - cy) / ry;
            const e = 1 - (u * u + v * v);
            const i = (y * w + x) * 4;
            // The spot darkens only the white pixels of the ramp.
            if (e > 0 && d[i] > 128 && e * 0.9 > B4[(y & 3) * 4 + (x & 3)])
              put(d, i, STONE);
          }
        ctx.putImageData(out, 0, 0);
      };
      glyphs(
        walk,
        [[46, 22]],
        (st, [f]) => {
          base = ramp(rcv, false);
          const fw = f.W * st.cw;
          // The feet are a little below the top edge of the ramp.
          f.y = rcv.offsetTop - f.H * st.lh + st.lh * 1.4;
          st.floor = rcv.offsetTop + st.lh;
          if (!f.f) f.x = Math.max(0, st.w * 0.5 - fw * 0.5 + st.w * 0.12);
          f.x = Math.min(Math.max(8, st.w - fw - 8), Math.max(8, f.x));
        },
        (st, [f], s, dt) => {
          const fw = f.W * st.cw;
          const max = Math.max(8, st.w - fw - 8);
          let x = f.x;
          if (s > until) {
            const r = Math.random();
            act = r < 0.65 ? "walk" : "peck";
            until = s + (act === "walk" ? 3 + Math.random() * 4 : 1.6);
            if (act === "walk" && Math.random() < 0.3) dir = -dir;
          }
          let p = 0;
          if (act === "walk" && s > 0) {
            x += dir * 34 * dt;
            if (x < 8 || x > max) {
              dir = x < 8 ? 1 : -1;
              x = Math.max(8, Math.min(max, x));
            }
            pose = (pose + 1) % 4;
            p = pose;
          } else if (act === "peck") p = Math.floor(s * 5) % 2 ? 5 : 4;
          f.x = x;
          f.f = frames(p, dir);
          spot(f, st);
        },
      );
    }

    // The bearcat sleeps. It breathes slowly, a "z" rises from it, and its tail swings a little.
    // A click wakes it for a moment: its eyes open.
    const nap = document.getElementById("nap");
    if (nap) {
      let awake = -9;
      const naps = {};
      glyphs(
        nap,
        [[BEARCAT_W, BEARCAT_H]],
        (st, [f]) => {
          const fw = f.W * st.cw;
          f.x = Math.max(0, st.w - fw);
          f.y = st.h - f.H * st.lh;
          st.floor = st.h - st.lh * 3;
          st.poke = (clock) => (awake = clock);
          // The branch goes on to the left edge of the stage.
          const n = Math.floor(f.x / st.cw);
          st.extra = (buckets) => {
            for (let c = 0; c < n; c++) {
              const x = f.x - (c + 1) * st.cw;
              const r = 15;
              buckets[0 * 3 + 1].push(
                c === n - 1 ? "(" : c % 9 === 4 ? "o" : "=",
                x,
                f.y + (r + 0.5) * st.lh,
              );
              buckets[0 * 3].push(
                c === n - 1 ? "(" : "~",
                x,
                f.y + (r + 1.5) * st.lh,
              );
            }
          };
        },
        (st, [f], s) => {
          const open = s - awake < 2.5;
          const breath = 0.5 + 0.5 * Math.sin(s * 1.3);
          const z = open ? -1 : (s * 0.25) % 1;
          const key = [
            Math.round(breath * 3) / 3,
            open ? 1 : 0,
            Math.round(Math.sin(s * 0.7) * 3) / 3,
            Math.round(z * 12) / 12,
          ];
          f.f = naps[key] ||= bearcat(...key);
        },
      );
    }
  };
  if (document.readyState === "complete") idle(start);
  else addEventListener("load", () => idle(start), { once: true });
})();
