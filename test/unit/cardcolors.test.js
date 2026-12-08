// Pass 6: the card colors are measured, not guessed. Every palette and mode must pass the
// gates for the face against the page, the marks against the face, the frame against the
// page and the label text against the band.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  cardColors,
  cardFails,
  cardReport,
  cardVars,
  moveTo,
  CARD_GATES,
  MIN_SUBJECT_GAP,
  FACE_MAX_C,
} from "../../src/lib/cardcolors.js";
import { contrast, distance, mix, oklch, oklchFit } from "../../src/lib/color.js";
import { paletteCss, SEASONS, MODES } from "../../src/lib/season.js";

const palettes = JSON.parse(
  readFileSync(new URL("../../src/content/palettes.json", import.meta.url)),
);
const combos = SEASONS.flatMap((s) => MODES.map((m) => [s, m, palettes[s][m]]));

describe("card colors: the gates in all 8 palette and mode combinations", () => {
  it("has 8 combinations", () => expect(combos.length).toBe(8));
  for (const [s, m, t] of combos) {
    it(`${s} ${m}`, () => {
      expect(cardFails(t)).toEqual([]);
      const { colors: c, pairs: p } = cardReport(t);
      expect(p.face).toBeGreaterThanOrEqual(CARD_GATES.face);
      expect(p.band).toBeGreaterThanOrEqual(CARD_GATES.face);
      expect(contrast(c.band, c.face)).toBeGreaterThan(1.05); // the bands are a step from the face
      expect(p.subject).toBeGreaterThanOrEqual(CARD_GATES.subject);
      expect(p.second).toBeGreaterThanOrEqual(CARD_GATES.second);
      expect(p.frame).toBeGreaterThanOrEqual(CARD_GATES.frame);
      expect(p.text).toBeGreaterThanOrEqual(CARD_GATES.text);
      expect(p.textMuted).toBeGreaterThanOrEqual(CARD_GATES.text);
      expect(p.gap).toBeGreaterThanOrEqual(MIN_SUBJECT_GAP);
      // The face is a calm tint, and it moves away from the page in the right direction.
      expect(oklch(c.face)[1]).toBeLessThanOrEqual(FACE_MAX_C + 0.005);
      const dark = m === "dark";
      expect(oklch(c.face)[0] > oklch(t.surface)[0]).toBe(dark);
      // Tony's picks keep their hue: the subject is the accent, moved only in lightness.
      if (c.subject !== t.accent)
        expect(Math.abs(oklch(c.subject)[2] - oklch(t.accent)[2])).toBeLessThan(
          6,
        );
    });
  }
  it("the old pass-5 card colors fail the gates (the test catches the real bug)", () => {
    let fails = 0;
    for (const [, m, t] of combos) {
      const dark = m === "dark";
      const face = mix(
        t.raised,
        dark ? "#000000" : t.content,
        dark ? 0.4 : 0.05,
      );
      if (contrast(face, t.surface) < CARD_GATES.face) fails++;
    }
    expect(fails).toBe(8);
  });
});

describe("moveTo", () => {
  it("returns the color unchanged when it already passes", () => {
    expect(moveTo("#000000", "#ffffff", 4.5, 1)).toBe("#000000");
  });
  it("moves in lightness until the contrast passes, first in the given direction", () => {
    const c = moveTo("#808080", "#ffffff", 4.5, -1);
    expect(contrast(c, "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c, "#ffffff")).toBeLessThan(5.2); // the first step that passes, not black
    expect(oklch(c)[0]).toBeLessThan(oklch("#808080")[0]);
  });
  it("turns around when the first direction runs out", () => {
    // Lighter than white is not possible: it must go darker.
    const c = moveTo("#f0f0f0", "#ffffff", 1.3, 1);
    expect(contrast(c, "#ffffff")).toBeGreaterThanOrEqual(1.3);
    expect(oklch(c)[0]).toBeLessThan(oklch("#f0f0f0")[0]);
  });
  it("returns the best color when the gate cannot pass", () => {
    const c = moveTo("#777777", "#777777", 30, 1);
    expect(contrast(c, "#777777")).toBeGreaterThan(4);
  });
});

describe("subject and second", () => {
  it("are moved apart when the palette gives two close colors", () => {
    const t = {
      ...palettes.winter.light,
      signal: palettes.winter.light.accent,
    };
    const c = cardColors(t);
    expect(distance(c.subject, c.second)).toBeGreaterThanOrEqual(
      MIN_SUBJECT_GAP,
    );
    expect(contrast(c.second, c.face)).toBeGreaterThanOrEqual(
      CARD_GATES.second,
    );
    const d = { ...palettes.autumn.dark, signal: palettes.autumn.dark.accent };
    expect(cardFails(d)).toEqual([]);
  });
  it("cardFails names each failed pair (measured on bad card colors)", () => {
    const t = palettes.spring.light;
    const bad = { face: t.surface, band: t.surface, frame: t.surface, subject: t.surface, second: t.surface, text: t.surface, textMuted: t.surface };
    const f = cardFails(t, bad).join(" ");
    for (const k of ["face/page", "band/page", "subject/face", "second/face", "frame/page", "text/band", "muted/band", "too close"]) expect(f).toContain(k);
    expect(cardFails(t, cardColors(t))).toEqual([]);
  });
});

describe("CSS", () => {
  it("paletteCss gives the card vars for each combination", () => {
    const css = paletteCss(palettes);
    for (const [s, m, t] of combos) {
      const rule = css
        .split("\n")
        .find((l) =>
          l.startsWith(`html[data-season="${s}"][data-mode="${m}"]`),
        );
      expect(rule).toContain(cardVars(t));
      expect(rule).toContain(`--card-face:${cardColors(t).face}`);
      expect(rule).toContain(`--card-text-muted:${cardColors(t).textMuted}`);
    }
  });
  it("the fallback card vars in site.css are the winter dark values", () => {
    const css = readFileSync(
      new URL("../../src/styles/site.css", import.meta.url),
      "utf8",
    );
    for (const [k, v] of Object.entries(cardColors(palettes.winter.dark))) {
      const name =
        "--card-" + k.replace(/[A-Z]/g, (x) => "-" + x.toLowerCase());
      expect(css).toContain(`${name}: ${v};`);
    }
  });
});

// Mutation gaps (pass 6): exact steps and edges.
describe("moveTo: exact steps", () => {
  it("a color exactly at the gate stays the same", () => {
    const min = contrast("#808080", "#ffffff");
    expect(moveTo("#808080", "#ffffff", min, -1)).toBe("#808080");
  });
  it("the first step exactly at the gate is the result", () => {
    const one = moveTo("#808080", "#ffffff", contrast("#808080", "#ffffff") + 0.001, -1);
    expect(moveTo("#808080", "#ffffff", contrast(one, "#ffffff"), -1)).toBe(one);
  });
  it("can walk the full lightness range in 100 steps", () => {
    // From black to white is 100 steps of 0.01: the last step must count.
    expect(moveTo("#000000", "#000000", 21, 1)).toBe("#ffffff");
  });
});

describe("gate edges", () => {
  it("a pair exactly at its gate passes", () => {
    const t = palettes.summer.light;
    const c = cardColors(t);
    const { pairs: p } = cardReport(t, c);
    const keep = { ...CARD_GATES };
    try {
      for (const [gate, pair, name] of [["face", "face", "face/page"], ["face", "band", "band/page"], ["subject", "subject", "subject/face"], ["second", "second", "second/face"], ["frame", "frame", "frame/page"], ["text", "text", "text/band"], ["text", "textMuted", "muted/band"]]) {
        Object.assign(CARD_GATES, keep);
        CARD_GATES[gate] = p[pair];
        expect(cardFails(t, c).join(" ")).not.toContain(name);
        CARD_GATES[gate] = p[pair] + 1e-9;
        expect(cardFails(t, c).join(" ")).toContain(name);
      }
    } finally {
      Object.assign(CARD_GATES, keep);
    }
  });
});

describe("second color search direction", () => {
  it("never falls back to a gray when the search runs past white (bug found by mutation)", () => {
    for (const s of ["winter", "autumn"]) {
      const t = { ...palettes[s].dark, signal: palettes[s].dark.accent };
      const c = cardColors(t);
      expect(c.second).not.toBe("#808080");
      expect(oklch(c.second)[1]).toBeGreaterThan(0.02); // it keeps the hue and some chroma
      expect(distance(c.subject, c.second)).toBeLessThan(MIN_SUBJECT_GAP + 0.03);
    }
  });
  it("on a dark face, a second color equal to the subject first moves lighter, then stops", () => {
    const t = { ...palettes.summer.dark, signal: palettes.summer.dark.accent };
    const c = cardColors(t);
    expect(oklch(c.second)[0]).toBeGreaterThan(oklch(c.subject)[0]);
    expect(distance(c.subject, c.second)).toBeGreaterThanOrEqual(MIN_SUBJECT_GAP);
    // It stops at the first step that is far enough (not more than 0.03 past the gap).
    expect(distance(c.subject, c.second)).toBeLessThan(MIN_SUBJECT_GAP + 0.03);
  });
  it("a second color darker than the subject moves darker", () => {
    const a = palettes.autumn.dark.accent;
    const [L, C, h] = oklch(a);
    const t = { ...palettes.autumn.dark, signal: oklchFit([L - 0.02, C, h]) };
    const c = cardColors(t);
    expect(oklch(c.second)[0]).toBeLessThan(oklch(c.subject)[0]);
  });
});
