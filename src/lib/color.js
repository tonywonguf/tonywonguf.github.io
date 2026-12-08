// Color math for tokens: hex parsing, WCAG contrast, OKLab distance.

/** "#rrggbb" or "#rgb" to [r, g, b] in 0..255. */
export function hexToRgb(hex) {
  let h = String(hex).trim().replace(/^#/, "");
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  if (!/^[0-9a-fA-F]{6}$/.test(h)) throw new Error(`bad color: ${hex}`);
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

const lin = (v) => {
  const s = v / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

/** WCAG relative luminance. */
export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio, 1 to 21. */
export function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** OKLab [L, a, b] of a hex color. */
export function oklab(hex) {
  const [r, g, b] = hexToRgb(hex).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Perceptual distance (Euclidean in OKLab). About 0.02 is a just visible step. */
export function distance(a, b) {
  const p = oklab(a);
  const q = oklab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/** Mix two colors in sRGB; t = 0 gives a, t = 1 gives b. */
export function mix(a, b, t) {
  const p = hexToRgb(a);
  const q = hexToRgb(b);
  return rgbToHex(p.map((v, i) => v + (q[i] - v) * t));
}

const gam = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/** OKLCH [L, C, h in degrees] to hex, or null when outside sRGB. */
export function oklchToHex([L, C, h]) {
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  if (rgb.some((v) => v < -1e-4 || v > 1 + 1e-4)) return null;
  return rgbToHex(rgb.map((v) => gam(Math.max(0, Math.min(1, v))) * 255));
}

/** Hex to OKLCH [L, C, h in degrees]. */
export function oklch(hex) {
  const [L, a, b] = oklab(hex);
  const h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  return [L, Math.hypot(a, b), h];
}

/** OKLCH to hex with the chroma reduced until the color fits sRGB. */
export function oklchFit([L, C, h]) {
  for (let c = C; c >= 0; c -= 0.005) {
    const hex = oklchToHex([L, c, h]);
    if (hex) return hex;
  }
  return oklchToHex([L, 0, h]) ?? "#808080";
}

/**
 * The signal colour for the field: Tony's signal, moved in OKLCH lightness (same hue and
 * chroma) away from the accent when the two are too close to tell apart in a few dither
 * pixels. It keeps 3:1 against the surface. Returns the signal unchanged when it is far
 * enough.
 */
export function fieldSignal(accent, signal, surface, minD = 0.16) {
  if (distance(accent, signal) >= minD) return signal;
  const [L, C, h] = oklch(signal);
  const La = oklab(accent)[0];
  // First away from the accent lightness (or away from the surface on a tie), then the
  // other way if the first way runs out of contrast before it is far enough.
  const first = L === La ? (oklab(surface)[0] < 0.5 ? 1 : -1) : Math.sign(L - La);
  let best = signal;
  for (const dir of [first, -first]) {
    for (let k = 1; k <= 40; k++) {
      const hex = oklchFit([L + dir * 0.01 * k, C, h]);
      if (contrast(hex, surface) < 3) break;
      if (distance(accent, hex) > distance(accent, best)) best = hex;
      if (distance(accent, hex) >= minD) return hex;
    }
  }
  return best;
}

/** Ink and shine for small marks: the darker and the lighter of surface and content. */
export function inkShine(surface, content) {
  return luminance(surface) < luminance(content)
    ? { ink: surface, shine: content }
    : { ink: content, shine: surface };
}
