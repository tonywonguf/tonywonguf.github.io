import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import palettes from "../../src/content/palettes.json";
import { seasonFor, resolveMode, flipMode, checkTokens, paletteCss, cssVars, repairCandidate, SEASONS, MODES, TOKEN_KEYS } from "../../src/lib/season.js";
import { contrast, distance, hexToRgb, rgbToHex, mix, oklch, oklchToHex, oklchFit, luminance } from "../../src/lib/color.js";

const d = (y, m, day) => new Date(y, m - 1, day, 12);

describe("seasonFor (Northern Hemisphere, meteorological)", () => {
  it.each([
    [1, 15, "winter"], [2, 28, "winter"], [3, 1, "spring"], [4, 10, "spring"], [5, 31, "spring"],
    [6, 1, "summer"], [7, 4, "summer"], [8, 31, "summer"], [9, 1, "autumn"], [10, 31, "autumn"],
    [11, 30, "autumn"], [12, 1, "winter"], [12, 31, "winter"],
  ])("month %i day %i is %s", (m, day, s) => {
    expect(seasonFor(d(2026, m, day))).toBe(s);
  });
});

describe("mode", () => {
  it("stored choice wins over the system", () => {
    expect(resolveMode("light", true)).toBe("light");
    expect(resolveMode("dark", false)).toBe("dark");
  });
  it("falls back to the system for missing or bad values", () => {
    expect(resolveMode(null, true)).toBe("dark");
    expect(resolveMode(undefined, false)).toBe("light");
    expect(resolveMode("blue", true)).toBe("dark");
  });
  it("flips", () => {
    expect(flipMode("dark")).toBe("light");
    expect(flipMode("light")).toBe("dark");
  });
});

describe("palettes.json", () => {
  it("has 4 seasons x 2 modes with every token", () => {
    for (const s of SEASONS) for (const m of MODES) for (const k of TOKEN_KEYS) expect(palettes[s][m][k]).toMatch(/^#[0-9a-f]{6}$/i);
  });
  it.each(SEASONS.flatMap((s) => MODES.map((m) => [s, m])))("%s %s passes WCAG AA and the distinctness rules", (s, m) => {
    expect(checkTokens(palettes[s][m])).toEqual([]);
  });
  it("paletteCss has one rule per set with color-scheme", () => {
    const css = paletteCss(palettes);
    expect(css.split("\n")).toHaveLength(8);
    expect(css).toContain('html[data-season="winter"][data-mode="dark"]{--surface:');
    expect(css).toContain("--on-accent:");
    expect(css).toContain("color-scheme:light");
    expect(() => paletteCss({ winter: {} })).toThrow(/missing palette/);
  });
  it("the light of the season has its own color in each season, and the same hue in both modes", () => {
    const hue = (s, m) => oklch(palettes[s][m].ray)[2];
    const gap = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
    for (const s of SEASONS) {
      expect(gap(hue(s, "dark"), hue(s, "light")), s).toBeLessThan(12);
      for (const m of MODES) for (const o of SEASONS) if (o !== s) expect(distance(palettes[s][m].ray, palettes[o][m].ray), `${s} and ${o}, ${m}`).toBeGreaterThan(0.12);
    }
  });
  it("the light of summer is not the light of an other season for an eye that does not see red and green", () => {
    // Machado, Oliveira and Fernandes 2009, the strongest form, on linear light.
    const kinds = {
      protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
      deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
    };
    const lin = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
    const gam = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
    const seen = (hex, m) => { const c = hexToRgb(hex).map(lin); return rgbToHex(m.map((r) => gam(Math.max(0, Math.min(1, r[0] * c[0] + r[1] * c[1] + r[2] * c[2]))))); };
    for (const [kind, matrix] of Object.entries(kinds))
      for (const m of MODES)
        for (const o of ["winter", "spring", "autumn"])
          expect(distance(seen(palettes.summer[m].ray, matrix), seen(palettes[o][m].ray, matrix)), `${kind}, ${o} ${m}`).toBeGreaterThan(0.11);
  });
  it("the page has the light of winter dark before a script sets the season", () => {
    const css = readFileSync("src/styles/site.css", "utf8");
    expect(css.match(/--ray: (#\w+);/)[1]).toBe(palettes.winter.dark.ray);
  });
  it("cssVars leaves out a color that a set does not have", () => {
    const { ray, ...rest } = palettes.winter.dark;
    expect(cssVars({ ...rest, ray })).toContain(`--ray:${ray}`);
    expect(cssVars(rest)).not.toContain("--ray");
    expect(checkTokens(rest)).toEqual([]);
  });
  it("cssVars converts camelCase keys", () => {
    expect(cssVars(palettes.spring.dark)).toMatch(/--on-accent:#/);
  });
});

describe("checkTokens catches each failure", () => {
  const good = palettes.spring.dark;
  it.each([
    ["content", "#333333", "content/surface"],
    ["muted", good.content, "muted equals content"],
    ["muted", "#3a3a3a", "muted/surface"],
    ["accent", "#202020", "accent/surface"],
    ["signal", good.accent, "signal too close to accent"],
    ["signal", "#222222", "signal/surface"],
    ["onAccent", good.accent, "onAccent/accent"],
    ["raised", "#e0e0e0", "content/raised"],
    ["ray", "#3a0a50", "ray/surface"],
    ["ray", good.accent, "ray too close to accent"],
    ["ray", good.signal, "ray too close to signal"],
    ["ray", "#9a9aa8", "ray is pale"],
  ])("bad %s", (k, v, msg) => {
    const f = checkTokens({ ...good, [k]: v });
    expect(f.some((x) => x.startsWith(msg))).toBe(true);
  });
  it("the light of the season needs 4.5:1 on a dark page and 3.5:1 on a light one", () => {
    const ray = (set, v) => checkTokens({ ...set, ray: v }).filter((f) => f.startsWith("ray/surface"));
    expect(contrast("#a82cf0", good.surface)).toBeGreaterThan(3.6);
    expect(ray(good, "#a82cf0")).toHaveLength(1); // 3.8:1 is not enough at night
    expect(ray(palettes.summer.light, "#dc0075")).toEqual([]); // 3.7:1
    expect(ray(palettes.summer.light, "#f00580")).toHaveLength(1); // 3.2:1
  });
  it("the light of one season is not louder than the light of the others", () => {
    const loud = (set, v) => checkTokens({ ...set, ray: v }).some((f) => f.startsWith("ray is louder"));
    expect(loud(palettes.summer.dark, "#b0f902")).toBe(true); // the lime of the first version, 14.7:1
    expect(loud(palettes.summer.dark, "#fd5a99")).toBe(true); // 6.3:1
    expect(loud(palettes.winter.dark, palettes.winter.dark.ray)).toBe(false); // 5.5:1
    expect(loud(palettes.autumn.light, "#033ffe")).toBe(true); // 5.5:1
    expect(loud(palettes.autumn.light, "#104dfd")).toBe(false); // 4.9:1
  });
  it("muted is checked on the raised surface too", () => {
    const raised = mix(good.surface, good.muted, 0.45);
    const f = checkTokens({ ...good, raised });
    expect(contrast(good.muted, good.surface)).toBeGreaterThanOrEqual(4.5);
    expect(f.some((x) => x.startsWith("muted/raised"))).toBe(true);
  });
  it("button text needs 4.5:1, not 3:1", () => {
    let on = good.onAccent;
    for (let t = 0; t <= 1; t += 0.01) {
      on = mix(good.onAccent, good.accent, t);
      if (contrast(on, good.accent) < 4.2) break;
    }
    expect(contrast(on, good.accent)).toBeGreaterThan(3);
    expect(checkTokens({ ...good, onAccent: on }).some((x) => x.startsWith("onAccent/accent"))).toBe(true);
  });
});

describe("color math", () => {
  it("contrast of black and white is 21, of a color with itself 1", () => {
    expect(contrast("#000", "#fff")).toBeCloseTo(21, 5);
    expect(contrast("#777777", "#777777")).toBe(1);
    expect(contrast("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
    expect(contrast("#fff", "#000")).toBeCloseTo(21, 5);
  });
  it("luminance edges and the linear segment", () => {
    expect(luminance("#000000")).toBe(0);
    expect(luminance("#ffffff")).toBeCloseTo(1, 9);
    expect(luminance("#0a0a0a")).toBeCloseTo(10 / 255 / 12.92, 9);
    expect(luminance("#0b0b0b")).toBeCloseTo(((11 / 255 + 0.055) / 1.055) ** 2.4, 9);
  });
  it("hex round trip and bad input", () => {
    expect(rgbToHex(hexToRgb("#1a2B3c"))).toBe("#1a2b3c");
    expect(hexToRgb("#abc")).toEqual([170, 187, 204]);
    expect(() => hexToRgb("#12345")).toThrow();
    expect(rgbToHex([300, -5, 127.6])).toBe("#ff0080");
  });
  it("mix ends and middle", () => {
    expect(mix("#000000", "#ffffff", 0)).toBe("#000000");
    expect(mix("#000000", "#ffffff", 1)).toBe("#ffffff");
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
  });
  it("oklch round trip and gamut fit", () => {
    for (const hex of ["#c2e697", "#0a6e88", "#ffcca1", "#11140e"]) expect(distance(oklchToHex(oklch(hex)), hex)).toBeLessThan(0.005);
    expect(oklchToHex([0.7, 0.4, 140])).toBeNull();
    const fit = oklchFit([0.7, 0.4, 140]);
    expect(fit).toMatch(/^#/);
    expect(oklch(fit)[1]).toBeLessThan(0.4);
    expect(oklch("#ff0000")[2]).toBeCloseTo(29.2, 0);
  });
  it("distance is 0 for the same color and large for black and white", () => {
    expect(distance("#123456", "#123456")).toBe(0);
    expect(distance("#000", "#fff")).toBeCloseTo(1, 2);
  });
});

describe("repairCandidate (task 2cfbeb1d)", () => {
  const cands = JSON.parse(readFileSync(new URL("../../src/content/palette-candidates.json", import.meta.url)));
  it("fixes muted equal to content", () => {
    const c = { surface: "#ffee4a", content: "#030312", muted: "#03030e", accent: "#c27100", signal: "#03001c" };
    const { tokens, fixes } = repairCandidate(c);
    expect(fixes).toContain("muted moved toward the surface");
    expect(distance(tokens.muted, tokens.content)).toBeGreaterThanOrEqual(0.04);
    expect(contrast(tokens.muted, tokens.surface)).toBeGreaterThanOrEqual(4.5);
  });
  it("fixes a signal too close to the accent", () => {
    const c = { surface: "#11140e", content: "#ebf1e4", muted: "#acb4a4", accent: "#c2e697", signal: "#c5e99a" };
    const { tokens, fixes } = repairCandidate(c);
    expect(fixes).toContain("signal hue turned 150 degrees from the accent");
    expect(distance(tokens.signal, tokens.accent)).toBeGreaterThanOrEqual(0.1);
    expect(contrast(tokens.signal, tokens.surface)).toBeGreaterThanOrEqual(3);
  });
  it("leaves a good set alone and fills extra tokens", () => {
    const { tokens, fixes } = repairCandidate(palettes.spring.dark);
    expect(fixes).toEqual([]);
    expect(tokens.raised).not.toBe(tokens.surface);
    expect(contrast(tokens.onAccent, tokens.accent)).toBeGreaterThan(4.5);
  });
  it("after repair, most dataset candidates pass every rule", () => {
    let pass = 0;
    let total = 0;
    for (const s of Object.values(cands)) for (const list of Object.values(s)) for (const c of list) {
      total++;
      if (checkTokens(repairCandidate(c.tokens).tokens).length === 0) pass++;
    }
    expect(total).toBe(628);
    expect(pass).toBeGreaterThanOrEqual(626);
  });
  const hueGap = (a, b) => { const d = Math.abs(oklch(a)[2] - oklch(b)[2]) % 360; return Math.min(d, 360 - d); };
  it("turns the signal hue about 150 degrees and keeps it readable on dark and light", () => {
    const dark = repairCandidate({ surface: "#11140e", content: "#ebf1e4", muted: "#acb4a4", accent: "#c2e697", signal: "#c5e99a" }).tokens;
    expect(hueGap(dark.signal, dark.accent)).toBeGreaterThan(140);
    expect(hueGap(dark.signal, dark.accent)).toBeLessThan(160);
    const light = repairCandidate({ surface: "#f4f1ea", content: "#1d1b18", muted: "#5c5850", accent: "#f0c8a0", signal: "#f1c9a1" }).tokens;
    expect(hueGap(light.signal, light.accent)).toBeGreaterThan(140);
    // The smallest lightness step that reaches 3.1:1: darker on light, lighter on dark.
    expect(contrast(light.signal, light.surface)).toBeGreaterThanOrEqual(3.1);
    expect(contrast(light.signal, light.surface)).toBeLessThan(3.6);
    const dim = repairCandidate({ surface: "#11140e", content: "#ebf1e4", muted: "#acb4a4", accent: "#2a3a2a", signal: "#2b3b2b" }).tokens;
    expect(contrast(dim.signal, dim.surface)).toBeGreaterThanOrEqual(3.1);
    expect(contrast(dim.signal, dim.surface)).toBeLessThan(3.6);
    expect(luminance(dim.signal)).toBeGreaterThan(luminance("#2b3b2b"));
  });
  it("muted keeps the hue line between content and surface and passes on both surfaces", () => {
    const t = repairCandidate({ surface: "#101418", content: "#e8eef2", muted: "#3a4048", accent: "#6cb4e4", signal: "#e46c8c" }).tokens;
    expect(contrast(t.muted, t.surface)).toBeGreaterThanOrEqual(4.6);
    expect(contrast(t.muted, t.raised)).toBeGreaterThanOrEqual(4.6);
    expect(distance(t.muted, t.content)).toBeGreaterThanOrEqual(0.04);
    // The farthest such step: one more step toward the surface fails.
    expect(contrast(mix(t.content, t.surface, 0.62), t.raised)).toBeLessThan(6);
  });
  it("moves the accent lightness when no text color passes on it", () => {
    // A mid-grey accent: neither black nor white reaches 4.5:1 with some hues; check both rules after repair.
    for (const accent of ["#7a7a7a", "#8a6a9a", "#5f8f5f", "#c05050"]) {
      for (const surface of ["#0d0f12", "#f6f4ef"]) {
        const content = surface === "#0d0f12" ? "#eef0f2" : "#16181b";
        const { tokens, fixes } = repairCandidate({ surface, content, muted: content, accent, signal: "#ffcc00" });
        expect(contrast(tokens.onAccent, tokens.accent)).toBeGreaterThanOrEqual(4.5);
        if (fixes.includes("accent lightness moved for the button text")) {
          expect(contrast(tokens.accent, tokens.surface)).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });
  it("reports black or white button text only when it is used", () => {
    const { tokens, fixes } = repairCandidate({ surface: "#777777", content: "#888888", muted: "#888888", accent: "#ffffff", signal: "#ff0000" });
    expect(tokens.onAccent).toBe("#000000");
    expect(fixes).toContain("button text is black or white");
  });
});
