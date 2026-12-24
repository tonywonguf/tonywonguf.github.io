// The pictures of the three animal scenes as checksums, at fixed moments of a fixed play. One
// number in a drawing rule moves one pixel, and then a checksum here is different.
// After a wanted change of a picture: look at the new picture on the page first, then write the
// new checksums with `npx vitest run test/unit/animals-pictures.test.js -u`.
import { crc32, inflateSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { TONES, grid } from "../../src/lib/animals/pixel.js";
import { ask, paintWeb, ripple, stepWeb } from "../../src/lib/animals/web.js";
import { paintHill, stepHill } from "../../src/lib/animals/hill.js";
import { createDesk, hear, hit, paintDesk, stepDesk } from "../../src/lib/animals/desk.js";
import { bark, grass, leaves } from "../../src/lib/animals/land.js";
import { first } from "../../src/lib/animals/first.js";
import { startBoard, startHill, startWeb, still } from "../../src/lib/animals/stills.js";
import { toneCss } from "../../src/lib/animals/tones.js";
import { png } from "../../src/lib/animals/png.js";
import { accept, addTask, answer, columnOf, tick } from "../../src/lib/board.js";

const palettes = JSON.parse(readFileSync("src/content/palettes.json", "utf8"));
const KINDS = ["wide", "narrow"];
const sum = (bytes) => crc32(bytes).toString(16).padStart(8, "0");
const rows = (list) => Array.from({ length: Math.ceil(list.length / 8) }, (_, i) => list.slice(i * 8, i * 8 + 8).join(" "));

/** Plays for some seconds at 30 frames a second, and takes a picture every `every` frames. */
function film(seconds, every, step, picture) {
  const out = [];
  for (let f = 0; f <= seconds * 30; f++) {
    if (f % every === 0) out.push(sum(picture().a));
    step(f);
  }
  return out;
}

describe.each(KINDS)("the pictures (%s)", (kind) => {
  it.each(["kumodesu", "murmel", "saola"])("the first picture of %s", (id) => {
    expect(sum(still(id, kind, first).a)).toMatchSnapshot();
  });

  it("the web: three picks, a ripple, then nothing fits", () => {
    const w = startWeb(kind, first.picks, first.score, first.chars);
    const picture = () => { const g = grid(w.L.w, w.L.h); paintWeb(w, g); return g; };
    const score = first.score.map((_, i) => ((i * 7) % 13) / 13);
    const pulls = film(6, 6, (f) => {
      if (f === 3) { ripple(w, w.L.w / 2, 60, 3); w.pulses.push({ t: w.t }); }
      if (f === 12) ask(w, score, [20, 91, 140], { chars: 12 });
      stepWeb(w, 1 / 30);
    }, picture);
    w.sp.look = [1, -1];
    const empties = film(3, 6, (f) => { if (f === 2) ask(w, score, []); stepWeb(w, 1 / 30); }, picture);
    expect(rows([...pulls, ...empties])).toMatchSnapshot();
  });

  it("the hill: a question, two tasks, a new task, and all of it accepted", () => {
    const b = startBoard();
    const h = startHill(kind, b);
    const frames = film(30, 9, (f) => {
      if (f === 60) addTask(b, { title: "speed up the search", parts: 3, ask: "Ship it?" });
      const asks = b.tasks.find((t) => columnOf(t) === "needs-you");
      if (asks && f % 90 === 80) answer(b, asks.id, "yes");
      const ready = b.tasks.find((t) => columnOf(t) === "review");
      if (ready && f % 100 === 95) accept(b, ready.id);
      tick(b, 1000 / 30);
      stepHill(h, b, 1 / 30);
    }, () => { const g = grid(h.L.w, h.L.h); paintHill(h, b, g); return g; });
    expect(b.tasks.every((t) => columnOf(t) === "done")).toBe(true);
    expect(rows(frames)).toMatchSnapshot();
  });

  it("the desk: it waits, hears, and types", () => {
    const d = createDesk(kind);
    const text = "Make me a PowerPoint, please.";
    const frames = film(8, 3, (f) => {
      if (f === 60) d.listen = 1;
      if (f > 60 && f < 100 && f % 7 === 0) hear(d);
      if (f === 100) d.listen = 0;
      if (f >= 110 && f < 110 + text.length) hit(d, text[f - 110], [d.L.screen[0] + 8 + f - 110, d.L.screen[1] + 30]);
      stepDesk(d, 1 / 30);
    }, () => { const g = grid(d.L.w, d.L.h); paintDesk(d, g); return g; });
    expect(rows(frames)).toMatchSnapshot();
  });
});

describe("the parts that all scenes use", () => {
  it("leaves, bark and grass", () => {
    const g = grid(160, 60);
    for (let i = 0; i < g.a.length; i++) if (i % 160 > 60 && i % 160 < 90) g.a[i] = 3;
    bark(g, 4);
    leaves(g, [[24, 20, 12], [130, 30, 16]], 9);
    grass(g, (x) => 50 + (x % 5), 0, 160, 3);
    expect(sum(g.a)).toMatchSnapshot();
  });
  it("the tones of each season and mode", () => {
    expect(sum(Buffer.from(toneCss(palettes)))).toMatchSnapshot();
  });
  it("the parts of a PNG file", () => {
    const g = grid(5, 3);
    g.a.set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    const file = png(g, TONES.map((_, i) => [i, 2 * i, 255 - i]));
    const parts = [];
    for (let i = 8; i < file.length; i += 12 + file.readUInt32BE(i)) {
      const data = file.subarray(i + 8, i + 8 + file.readUInt32BE(i));
      const type = file.toString("latin1", i + 4, i + 8);
      // Two versions of zlib can pack the same pixels in a different way, so unpack them first.
      parts.push(`${type} ${sum(type === "IDAT" ? inflateSync(data) : data)}`);
    }
    expect(parts).toMatchSnapshot();
  });
});
