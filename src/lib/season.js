// Season, mode and token logic. Used by the build, the head script and the review page.

import { contrast, distance, fieldSignal, inkShine, luminance, mix, oklch, oklchFit } from "./color.js";
import { cardVars } from "./cardcolors.js";

export const SEASONS = ["winter", "spring", "summer", "autumn"];
export const MODES = ["light", "dark"];
export const TOKEN_KEYS = ["surface", "raised", "content", "muted", "line", "accent", "onAccent", "signal", "ray"];

/**
 * Season for a date in the Northern Hemisphere (meteorological seasons):
 * Dec-Feb winter, Mar-May spring, Jun-Aug summer, Sep-Nov autumn.
 */
export function seasonFor(date) {
  const m = date.getMonth(); // 0 = January
  if (m === 11 || m <= 1) return "winter";
  if (m <= 4) return "spring";
  if (m <= 7) return "summer";
  return "autumn";
}

/** Mode: a stored choice wins; else the system setting. */
export function resolveMode(stored, prefersDark) {
  if (stored === "light" || stored === "dark") return stored;
  return prefersDark ? "dark" : "light";
}

/** The opposite mode, for the toggle. */
export const flipMode = (mode) => (mode === "dark" ? "light" : "dark");

/** Contrast rules (WCAG AA). Returns a list of failures; empty means the set passes. */
export function checkTokens(t) {
  const fails = [];
  const need = (name, a, b, min) => {
    const r = contrast(a, b);
    if (r < min) fails.push(`${name} ${r.toFixed(2)} < ${min}`);
  };
  need("content/surface", t.content, t.surface, 4.5);
  need("muted/surface", t.muted, t.surface, 4.5);
  need("content/raised", t.content, t.raised, 4.5);
  need("muted/raised", t.muted, t.raised, 4.5);
  need("accent/surface", t.accent, t.surface, 3);
  need("onAccent/accent", t.onAccent, t.accent, 4.5);
  need("signal/surface", t.signal, t.surface, 3);
  if (distance(t.muted, t.content) < 0.04) fails.push("muted equals content");
  if (distance(t.signal, t.accent) < 0.1) fails.push("signal too close to accent");
  // The light of the season carries no text. A new set from the dataset does not have it yet.
  if (t.ray) {
    // It is equally strong in each season, so its contrast has an upper limit too.
    const [low, high] = luminance(t.surface) < 0.2 ? [4.5, 6] : [3.5, 5];
    need("ray/surface", t.ray, t.surface, low);
    if (contrast(t.ray, t.surface) > high) fails.push(`ray is louder than the other seasons: ${contrast(t.ray, t.surface).toFixed(2)} > ${high}`);
    if (distance(t.ray, t.accent) < 0.1) fails.push("ray too close to accent");
    if (distance(t.ray, t.signal) < 0.1) fails.push("ray too close to signal");
    if (oklch(t.ray)[1] < 0.18) fails.push("ray is pale");
  }
  return fails;
}

/** CSS custom properties for one token set. */
export function cssVars(t) {
  return TOKEN_KEYS.filter((k) => t[k]).map((k) => `--${k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())}:${t[k]}`).join(";");
}

/** The colours of the pixel floor that are not tokens of their own: food, ink and shine. */
export function floorVars(t) {
  const { ink, shine } = inkShine(t.surface, t.content);
  return `--food:${fieldSignal(t.accent, t.signal, t.surface)};--ink:${ink};--shine:${shine}`;
}

/** CSS for all sets: one rule per season and mode, keyed on html data attributes. */
export function paletteCss(palettes) {
  const out = [];
  for (const s of SEASONS)
    for (const m of MODES) {
      const t = palettes[s]?.[m];
      if (!t) throw new Error(`missing palette ${s}/${m}`);
      out.push(`html[data-season="${s}"][data-mode="${m}"]{${cssVars(t)};${cardVars(t)};${floorVars(t)};color-scheme:${m}}`);
    }
  return out.join("\n");
}

// Move a color in OKLCH lightness (keep hue) until it has min contrast on the surface.
function liftTo(hex, surface, min) {
  const [L, C, h] = oklch(hex);
  const dark = oklch(surface)[0] < 0.5;
  for (let i = 0; i <= 100; i++) {
    const l = dark ? Math.min(1, L + i * 0.01) : Math.max(0, L - i * 0.01);
    const c = oklchFit([l, C, h]);
    if (contrast(c, surface) >= min) return c;
  }
  return dark ? "#ffffff" : "#000000";
}

/**
 * Repair a candidate from the palette dataset (task 2cfbeb1d) and fill the extra tokens
 * (raised, line, onAccent). Input keys: surface, content, muted, accent, signal.
 * Returns { tokens, fixes } where fixes lists what changed.
 */
export function repairCandidate(c) {
  const fixes = [];
  const t = { ...c };
  const dark = oklch(t.surface)[0] < 0.5;
  t.raised = mix(t.surface, t.content, dark ? 0.06 : 0.04);
  t.line = mix(t.surface, t.content, dark ? 0.18 : 0.16);
  const onBoth = (x, min) => contrast(x, t.surface) >= min && contrast(x, t.raised) >= min;
  // Muted must read as a second tone: the color between content and surface that is
  // farthest from content while it keeps 4.6:1 on the surface and the raised surface.
  if (distance(t.muted, t.content) < 0.04 || !onBoth(t.muted, 4.5)) {
    let best = t.content;
    for (let k = 1; k <= 60; k++) {
      const m = mix(t.content, t.surface, k / 100);
      if (onBoth(m, 4.6)) best = m;
      else break;
    }
    if (distance(best, t.content) >= 0.04) {
      t.muted = best;
      fixes.push("muted moved toward the surface");
    } else if (!onBoth(t.muted, 4.5)) {
      t.muted = t.content;
    }
  }
  // Signal must differ from the accent, or the dither shows one color.
  if (distance(t.signal, t.accent) < 0.1) {
    const [, C, h] = oklch(t.accent);
    const [L] = oklch(t.signal);
    t.signal = liftTo(oklchFit([L, Math.max(C, 0.08), (h + 150) % 360]), t.surface, 3.1);
    fixes.push("signal hue turned 150 degrees from the accent");
  }
  // Text on the accent (the primary button): surface or content, else black or white.
  const better = (a, b) => (contrast(b, t.accent) > contrast(a, t.accent) ? b : a);
  t.onAccent = better(t.surface, t.content);
  if (contrast(t.onAccent, t.accent) < 4.5) t.onAccent = better("#000000", "#ffffff");
  if (contrast(t.onAccent, t.accent) < 4.5) {
    // Move the accent away from the text color until the button text passes.
    const towardLight = luminance(t.onAccent) < 0.5;
    const [L, C, h] = oklch(t.accent);
    for (let i = 1; i <= 40; i++) {
      const a = oklchFit([Math.max(0, Math.min(1, L + (towardLight ? i : -i) * 0.01)), C, h]);
      if (contrast(t.onAccent, a) >= 4.5 && contrast(a, t.surface) >= 3) {
        t.accent = a;
        break;
      }
    }
    fixes.push("accent lightness moved for the button text");
  } else if (t.onAccent !== t.surface && t.onAccent !== t.content) {
    fixes.push("button text is black or white");
  }
  return { tokens: t, fixes };
}
