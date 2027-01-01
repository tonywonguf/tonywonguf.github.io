import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { bayer8, threshold } from "../../src/lib/dither.js";
import { outline, CURVE } from "../../src/lib/template.js";
import { SPECTRE } from "../../src/lib/spectre.js";
import { visualPoints, PLATE_H, KINDS, WINDOW, isTone, TONE_LO, TONE_HI } from "../../src/lib/visuals.js";
import { HEAD_SCRIPT, headScript } from "../../src/lib/headscript.js";
import { CHOICES, nextChoice, readChoice, seasonOf, pickLabel } from "../../src/lib/seasonpick.js";
import { seasonFor, resolveMode } from "../../src/lib/season.js";
import site from "../../src/content/site.json";
import { stripPhone, PHONE, TEL } from "../../src/lib/privacy.js";

describe("Bayer 8x8", () => {
  it("is a permutation of 0..63 with the classic first rows", () => {
    const all = [];
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) all.push(bayer8(x, y));
    expect([...all].sort((a, b) => a - b)).toEqual([...Array(64).keys()]);
    expect(all.slice(0, 8)).toEqual([0, 32, 8, 40, 2, 34, 10, 42]);
    expect(all.slice(8, 16)).toEqual([48, 16, 56, 24, 50, 18, 58, 26]);
    expect(all.slice(16, 24)).toEqual([12, 44, 4, 36, 14, 46, 6, 38]);
  });
  it("repeats every 8 pixels and thresholds sit inside (0, 1)", () => {
    expect(bayer8(9, 10)).toBe(bayer8(1, 2));
    expect(threshold(0, 0)).toBeCloseTo(0.5 / 64);
    expect(threshold(7, 7)).toBeLessThan(1);
    expect(threshold(1, 0)).toBeCloseTo(32.5 / 64);
  });
});

describe("tile outline", () => {
  const polyArea = (P) => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  it("curved edges keep the area (point-symmetric curve) and start at the corners", () => {
    expect(Math.abs(polyArea(outline(CURVE)))).toBeCloseTo(3 + 3 * Math.sqrt(3), 6);
    const P = outline(CURVE, 6);
    expect(P.length).toBe(84);
    expect(P[0]).toEqual(SPECTRE[0]);
    expect(P[6][0]).toBeCloseTo(SPECTRE[1][0], 12);
    expect(P[3][1]).toBeCloseTo(SPECTRE[0][1], 12); // midpoint of a curved edge is on the chord
    expect(Math.abs(P[1][1] - 0)).toBeGreaterThan(0.03); // the curve leaves the chord
    expect(Math.abs(P[1][1] - 0)).toBeLessThan(0.06); // but only a little: the edges stay crisp
  });
});

describe("card visuals", () => {
  it.each(KINDS)("%s gives n points inside the art window, the same for the same seed", (k) => {
    for (const n of [30, 140, 500]) expect(visualPoints(k, n, 3)).toHaveLength(n);
    const a = visualPoints(k, 500, 3);
    expect(visualPoints(k, 500, 3)).toEqual(a);
    expect(visualPoints(k, 500, 4)).not.toEqual(a);
    for (const [x, y, z, w] of a) {
      // Pass 5: inside the window of the card (the frame and the bands stay clear).
      expect(Math.abs(x)).toBeLessThanOrEqual(WINDOW.hx);
      expect(Math.abs(y - WINDOW.cy)).toBeLessThanOrEqual(WINDOW.hy + 1e-9);
      expect(z).toBeGreaterThanOrEqual(0);
      expect(z).toBeLessThanOrEqual(0.2);
      expect(w).toBeGreaterThan(0);
      expect(w).toBeLessThanOrEqual(1);
    }
    // Each picture has lit points and quiet points.
    expect(a.some((p) => p[3] === 1)).toBe(true);
    expect(a.some((p) => p[3] < 0.6)).toBe(true);
  });
  it("the window is inside the plate, clear of the title band and the footer", () => {
    expect(WINDOW.hx).toBeLessThan(0.9);
    expect(WINDOW.cy + WINDOW.hy).toBeLessThan(PLATE_H - 0.05 - 0.17);
    expect(WINDOW.cy - WINDOW.hy).toBeGreaterThan(-PLATE_H + 0.05 + 0.13);
    expect(isTone(0.62)).toBe(true);
    expect(isTone(0.9)).toBe(true);
    expect(isTone(0.61)).toBe(false);
    expect(isTone(0.91)).toBe(false);
    expect(isTone(1)).toBe(false);
    expect([TONE_LO, TONE_HI]).toEqual([0.62, 0.9]);
  });
  it("the plate has the ratio of a credit card", () => {
    expect(1 / PLATE_H).toBeCloseTo(1.586, 6);
  });
  const clusters = (pts, d) => {
    const c = [];
    for (const p of pts) if (!c.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < d)) c.push(p);
    return c;
  };
  it("Kumodesu (skill routing): a prompt lights three sure modules right of the threshold; two possible ones in the gray zone", () => {
    const pts = visualPoints("network-graph", 1000, 1);
    const lit = pts.filter((p) => p[3] === 1 && p[2] >= 0.15);
    const prompt = lit.filter((p) => p[0] < -0.6);
    expect(prompt.length).toBeGreaterThan(50);
    const sure = clusters(lit.filter((p) => p[0] > -0.4), 0.1);
    expect(sure).toHaveLength(3);
    expect(sure.every((p) => p[0] > 0.46)).toBe(true); // right of the threshold
    const possible = clusters(pts.filter((p) => p[3] === 0.75 && p[2] >= 0.12), 0.1);
    expect(possible).toHaveLength(2);
    expect(possible.every((p) => p[0] > 0.1 && p[0] < 0.46)).toBe(true); // in the gray zone
    // The threshold: a vertical line of lit points at x = 0.46.
    expect(pts.filter((p) => p[3] === 1 && Math.abs(p[0] - 0.46) < 1e-9).length).toBeGreaterThan(30);
    // Most modules are quiet.
    expect(pts.filter((p) => p[3] < 0.3).length).toBeGreaterThan(pts.length * 0.25);
  });
  it("Murmel (task board): three columns, two claimed cards with agents, a queue to one human", () => {
    const pts = visualPoints("flow-columns", 1000, 1);
    const filled = pts.filter((p) => p[3] === 1 && Math.abs(p[0] + 0.16) < 0.16 && p[2] < 0.13);
    expect(clusters(filled, 0.09).length).toBeGreaterThanOrEqual(2); // the claimed cards
    const agents = clusters(pts.filter((p) => p[3] === 0.8 && p[2] >= 0.18), 0.06);
    expect(agents).toHaveLength(2);
    const queue = clusters(pts.filter((p) => p[3] === 0.75 && Math.abs(p[1] + 0.28) < 0.05), 0.1);
    expect(queue).toHaveLength(4);
    const human = pts.filter((p) => p[3] === 1 && Math.abs(Math.hypot(p[0] - 0.72, p[1] + 0.28) - 0.055) < 1e-6);
    expect(human.length).toBeGreaterThan(30);
    // The review cards use the second colour.
    expect(pts.filter((p) => isTone(p[3]) && p[0] > 0.1 && p[0] < 0.45 && p[1] > 0).length).toBeGreaterThan(40);
  });
  it("saola (dictation): waveform, two stages, keys with three lit, a text line with a caret", () => {
    const pts = visualPoints("waveform", 1000, 1);
    expect(pts.filter((p) => p[3] === 1 && p[0] < -0.38).length).toBeGreaterThan(200);
    const stages = pts.filter((p) => p[3] === 0.75 && p[0] > -0.32 && p[0] < 0.08);
    expect(stages.length).toBeGreaterThan(60);
    const keys = clusters(pts.filter((p) => p[3] === 1 && p[2] >= 0.14 && Math.abs(p[1] - 0.16) < 0.04), 0.07);
    expect(keys).toHaveLength(3);
    const words = pts.filter((p) => p[3] === 1 && p[0] > 0.16 && p[0] < 0.68 && Math.abs(p[1] + 0.12) < 0.05);
    expect(words.length).toBeGreaterThan(60);
    const caret = pts.filter((p) => p[3] === 1 && Math.abs(p[0] - 0.72) < 0.012);
    expect(caret.length).toBeGreaterThan(15);
  });
  it("the small static picture (140 points) keeps every part", () => {
    const sure = clusters(visualPoints("network-graph", 140, 1).filter((p) => p[3] === 1 && p[0] > 0.46 && p[2] >= 0.15), 0.1);
    expect(sure).toHaveLength(3);
    expect(visualPoints("network-graph", 140, 1).some((p) => p[3] === 0.75 && p[2] >= 0.12)).toBe(true);
    expect(visualPoints("network-graph", 140, 1).some((p) => p[3] === 0.18)).toBe(true); // quiet modules
    const board = visualPoints("flow-columns", 140, 1);
    expect(board.some((p) => p[3] === 1 && Math.abs(Math.hypot(p[0] - 0.72, p[1] + 0.28) - 0.055) < 1e-6)).toBe(true);
    const dict = visualPoints("waveform", 140, 1);
    expect(dict.some((p) => p[3] === 1 && Math.abs(p[0] - 0.72) < 0.012)).toBe(true); // the caret
    expect(dict.some((p) => p[3] === 0.3 && p[0] < -0.38)).toBe(true); // the echo
  });
  it("point-cloud: the query and its ten nearest points are lit, all others quiet", () => {
    const pts = visualPoints("point-cloud", 400, 2);
    expect(pts.filter((p) => p[3] === 1)).toHaveLength(11);
    expect(pts.filter((p) => p[3] !== 1).every((p) => p[3] < 0.3)).toBe(true);
  });
  it("loop-ring: four lit stations", () => {
    const ring = visualPoints("loop-ring", 600, 1).filter((p) => p[3] === 1 && p[2] >= 0.14);
    expect(ring.length).toBeGreaterThanOrEqual(4 * 36);
  });
  it("golden pictures: a change to a picture must be a deliberate update here", () => {
    // The points are the design. Look at the cards (test/e2e card shots) before you change a hash.
    const want = {
      "network-graph": "ce3ec01cb7f37c79",
      "flow-columns": "e2ce841effa3c599",
      waveform: "11de794c4e8b023c",
      "loop-ring": "095a0cd4ff72e030",
      "point-cloud": "ac94fe4fd14e2aba",
    };
    for (const k of KINDS) {
      const s = JSON.stringify(visualPoints(k, 300, 5).map((p) => p.map((v) => Math.round(v * 1e4))));
      expect([k, createHash("sha256").update(s).digest("hex").slice(0, 16)]).toEqual([k, want[k]]);
    }
  });
  it("an unknown kind throws", () => {
    expect(() => visualPoints("pie", 10)).toThrow(/unknown visual pie/);
  });
});

describe("head script", () => {
  const run = (date, search, stored, dark) => {
    const el = { dataset: {}, style: { setProperty: (name, v) => (el.dataset[name] = v) } };
    const RealDate = Date;
    const fn = new Function("document", "location", "localStorage", "matchMedia", "URLSearchParams", "Date", "devicePixelRatio", HEAD_SCRIPT);
    class FakeDate extends RealDate { constructor(...a) { super(...(a.length ? a : [date])); } }
    fn({ documentElement: el }, { search }, { getItem: () => stored }, () => ({ matches: dark }), URLSearchParams, FakeDate, 2.5);
    return el.dataset;
  };
  describe("the first page of a visit", () => {
    const visit = ({ hash = "", calm = false, store = {} } = {}) => {
      const list = new Set();
      const todo = { frames: [], timers: [] };
      const el = { dataset: {}, style: { setProperty() {} }, classList: { add: (c) => list.add(c), remove: (c) => list.delete(c) } };
      const names = ["document", "location", "localStorage", "sessionStorage", "matchMedia", "devicePixelRatio", "requestAnimationFrame", "setTimeout"];
      new Function(...names, HEAD_SCRIPT)({ documentElement: el }, { search: "", hash }, { getItem: () => null }, store, (q) => ({ matches: q.includes("reduced") && calm }), 1, (f) => todo.frames.push(f), (f, ms) => todo.timers.push([f, ms]));
      return { list, todo, store, el };
    };
    it("starts dim, and gets its light 900 ms after the first paint also with no other script", () => {
      const { list, todo, store } = visit();
      expect([...list]).toEqual(["dusk"]);
      expect(store.seen).toBe(1);
      // A hidden tab has no frame, so the time does not run.
      expect(todo.timers).toEqual([]);
      todo.frames[0]();
      expect([...list]).toEqual(["dusk"]);
      expect(todo.timers[0][1]).toBe(900);
      todo.timers[0][0]();
      expect([...list]).toEqual([]);
    });
    it("is not dim the second time, on a link to a section or with reduced motion", () => {
      for (const options of [{ store: { seen: "1" } }, { hash: "#work" }, { calm: true }]) {
        const { list, todo, store } = visit(options);
        expect([...list, ...todo.frames]).toEqual([]);
        expect(Number(store.seen)).toBe(1);
      }
    });
    it("a browser that blocks the store still gets its mode and no dim floor", () => {
      const store = new Proxy({}, { get: () => { throw new Error("blocked"); } });
      const { list, el } = visit({ store });
      expect([...list]).toEqual([]);
      expect(el.dataset.mode).toBe("light");
    });
  });
  it("sets one screen pixel before the page has an element", () => expect(run(new Date(), "", null, true)["--dp"]).toBe("0.4px"));
  it("agrees with seasonFor for every month and with resolveMode", () => {
    for (let m = 0; m < 12; m++) {
      const d = new Date(2026, m, 15, 12);
      expect(run(d, "", null, true).season).toBe(seasonFor(d));
    }
    for (const [stored, dark] of [[null, true], [null, false], ["light", true], ["dark", false], ["x", false]])
      expect(run(new Date(2026, 0, 1), "", stored, dark).mode).toBe(resolveMode(stored, dark));
  });
  it("?season= overrides only valid names", () => {
    expect(run(new Date(2026, 0, 1), "?season=summer", null, true).season).toBe("summer");
    expect(run(new Date(2026, 0, 1), "?season=monsoon", null, true).season).toBe("winter");
  });
});

describe("season switcher (temporary)", () => {
  const run = (script, date, search, store) => {
    const el = { dataset: {}, style: { setProperty: (name, v) => (el.dataset[name] = v) } };
    const RealDate = Date;
    const fn = new Function("document", "location", "localStorage", "matchMedia", "URLSearchParams", "Date", "devicePixelRatio", script);
    class FakeDate extends RealDate { constructor(...a) { super(...(a.length ? a : [date])); } }
    fn({ documentElement: el }, { search }, { getItem: (k) => store[k] ?? null }, () => ({ matches: true }), URLSearchParams, FakeDate, 1);
    return el.dataset;
  };
  const jan = new Date(2026, 0, 15, 12);
  it("cycles auto, spring, summer, autumn, winter, auto", () => {
    expect(CHOICES).toEqual(["auto", "spring", "summer", "autumn", "winter"]);
    const seen = ["auto"];
    for (let i = 0; i < 5; i++) seen.push(nextChoice(seen.at(-1)));
    expect(seen).toEqual([...CHOICES, "auto"]);
    expect(nextChoice("monsoon")).toBe("spring");
  });
  it("reads only known stored values; auto follows the date", () => {
    expect(readChoice("summer")).toBe("summer");
    expect(readChoice("auto")).toBe("auto");
    expect(readChoice(null)).toBe("auto");
    expect(readChoice("x")).toBe("auto");
    for (let m = 0; m < 12; m++) {
      const d = new Date(2026, m, 15, 12);
      expect(seasonOf("auto", d)).toBe(seasonFor(d));
      expect(seasonOf("nope", d)).toBe(seasonFor(d));
      expect(seasonOf("autumn", d)).toBe("autumn");
    }
  });
  it("labels say the choice and the next one", () => {
    expect(pickLabel("auto")).toBe("Season: auto (follows the date). Switch to spring");
    expect(pickLabel("winter")).toBe("Season: winter. Switch to auto");
  });
  it("head script: the stored season wins over the date only with the flag", () => {
    const on = headScript(true);
    const off = headScript(false);
    expect(off).toBe(HEAD_SCRIPT);
    expect(headScript()).toBe(HEAD_SCRIPT); // off unless the flag is passed
    expect(run(on, jan, "", { season: "summer" }).season).toBe("summer");
    expect(run(off, jan, "", { season: "summer" }).season).toBe("winter");
    expect(run(on, jan, "", { season: "auto" }).season).toBe("winter");
    expect(run(on, jan, "", { season: "monsoon" }).season).toBe("winter");
    expect(run(on, jan, "", {}).season).toBe("winter");
    // ?season= still wins (review and tests).
    expect(run(on, jan, "?season=autumn", { season: "summer" }).season).toBe("autumn");
    // The mode is not changed by the season.
    expect(run(on, jan, "", { season: "spring", mode: "light" }).mode).toBe("light");
  });
  it("the flag is off in site.json (pass 9: seasons are automatic), and the README documents it", () => {
    expect(site.seasonSwitcher).toBe(false);
    const readme = readFileSync(new URL("../../README.md", import.meta.url), "utf8");
    expect(readme).toContain('"seasonSwitcher"');
  });
});

describe("privacy", () => {
  it("strips phone numbers with the LaTeX separator", () => {
    expect(stripPhone(String.raw`\small (555) 123-4567 $\mid$ \href{x}`)).toBe(String.raw`\small \href{x}`);
    expect(stripPhone("call 555-123-4567 now")).toBe("call now");
    expect(stripPhone("year 2026, 3.92 GPA, 22 ms")).toBe("year 2026, 3.92 GPA, 22 ms");
    expect(PHONE.test("555.123.4567")).toBe(true);
    expect(PHONE.test("version 1.2.3")).toBe(false);
    expect(stripPhone("Example (352) 555--0100 $\\mid$ a@b.c")).toBe("Example a@b.c");
    expect(stripPhone("from 120--150 2400 tests")).toBe("from 120--150 2400 tests");
    expect(PHONE.test("352--555 0100")).toBe(true);
    expect(TEL.test(stripPhone(String.raw`\href{tel:+13525550100}{(352) 555-0100}`))).toBe(true);
    expect(TEL.test(stripPhone(String.raw`\href{tel:352-555-0100}{x} hotel: 12`))).toBe(false);
  });
});

