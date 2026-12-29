// The tones of the animal scenes for one season set, mixed from its tokens. The build writes
// them as --pw-* colors and into the still pictures, so both always agree.
import { TONES } from "./pixel.js";

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, part) => a.map((v, i) => Math.round(v * part + b[i] * (1 - part)));
const BLACK = [0, 0, 0], WHITE = [255, 255, 255];

export function tones(set, season, mode) {
  const c = Object.fromEntries(Object.entries(set).map(([k, v]) => [k, rgb(v)]));
  const dark = mode === "dark";
  const tint = mix(c.content, c.accent, 0.5);
  const land = (part) => mix(tint, c.surface, part);
  const [g1, g2, g3, g4, g5] = (dark ? [0.07, 0.13, 0.22, 0.36, 0.55] : [0.07, 0.14, 0.25, 0.42, 0.62]).map(land);
  const t = { g1, g2, g3, g4, g5, mark: c.signal, ray: c.ray };
  Object.assign(t, dark
    ? { ink: mix(c.surface, BLACK, 0.55), deep: mix(c.accent, c.surface, 0.32), shade: mix(c.accent, c.surface, 0.6), body: c.accent, light: c.content, paper: mix(c.content, c.surface, 0.86) }
    : { ink: c.content, deep: mix(c.accent, c.content, 0.62), shade: c.accent, body: mix(c.accent, c.surface, 0.58), light: mix(c.surface, WHITE, 0.35), paper: mix(c.surface, WHITE, 0.5) });
  // ray is the low light of the season on each thing (see shine() in pixel.js).
  // The holes in the hill, and the silk of a bundle with the ring around it.
  Object.assign(t, dark ? { hole: t.ink, ring: t.ink, silk: g5 } : { hole: mix(tint, c.surface, 0.84), ring: g5, silk: t.light });
  // Snow on each upper edge in winter, blossoms in spring, colored leaves in autumn.
  t.snow = season === "winter" ? t.light : g5;
  t.bloom = { winter: g4, spring: t.body, summer: g5, autumn: t.mark }[season];
  return t;
}

const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
export const SEASONS = ["winter", "spring", "summer", "autumn"];
export const MODES = ["dark", "light"];
export const toneCss = (palettes) =>
  SEASONS.flatMap((s) => MODES.map((m) => {
    const t = tones(palettes[s][m], s, m);
    return `[data-season="${s}"][data-mode="${m}"]{${TONES.map((n) => `--pw-${n}:${hex(t[n])}`).join(";")}}`;
  })).join("");
