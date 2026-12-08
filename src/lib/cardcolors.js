// Card colors for one palette and mode, derived from Tony's tokens in OKLCH.
// The tokens do not change. Only the card colors move in OKLCH lightness (same hue), until
// each pair meets its gate. Measured in pass 6: in dark mode, the old card face was
// 1.00:1 to 1.01:1 against the page, so the card did not show.
import { contrast, distance, mix, oklch, oklchFit } from "./color.js";

/** The minimum WCAG contrast for each pair (pass 6 gates). */
export const CARD_GATES = {
  face: 1.25, // card face against the page
  subject: 3, // subject marks against the card face
  second: 3, // second color against the card face
  frame: 3, // frame against the page
  text: 4.5, // title and footer text against the band
};
// The values that the search aims at: a small margin above each gate.
const AIM = { face: 1.32, subject: 3.3, second: 3.3, frame: 3.1, text: 4.6 };
// The subject and the second color must be different enough to tell apart (as fieldSignal).
export const MIN_SUBJECT_GAP = 0.16;
// The highest OKLCH chroma of the card face.
export const FACE_MAX_C = 0.03;

const isDark = (hex) => oklch(hex)[0] < 0.5;

// Move hex in OKLCH lightness, first in direction dir, until contrast(result, against)
// reaches min. If dir runs out (L at 0 or 1), try the other direction. Returns the first
// color that passes, or the color with the highest contrast.
export function moveTo(hex, against, min, dir) {
  if (contrast(hex, against) >= min) return hex;
  const [L, C, h] = oklch(hex);
  let best = hex;
  for (const d of [dir, -dir]) {
    for (let k = 1; k <= 100; k++) {
      const l = L + d * 0.01 * k;
      if (l < 0 || l > 1) break;
      const c = oklchFit([l, C, h]);
      if (contrast(c, against) > contrast(best, against)) best = c;
      if (contrast(c, against) >= min) return c;
    }
  }
  return best;
}

/**
 * Card colors for one token set.
 * face: the art window. band: the title and footer bands. frame: the solid frame line.
 * subject and second: the picture marks. text and textMuted: the label text on the band.
 */
export function cardColors(t) {
  const dark = isDark(t.surface);
  // Away from the page: lighter in dark mode, darker in light mode (a light page has no
  // room above it). A small tint of the accent keeps the season in the face.
  const away = dark ? 1 : -1;
  // The chroma is capped, so a darker light face stays a calm tint and not a strong color.
  const [Lt, Ct, ht] = oklch(mix(t.raised, t.accent, 0.06));
  const face = moveTo(oklchFit([Lt, Math.min(Ct, FACE_MAX_C), ht]), t.surface, AIM.face, away);
  // The bands are one more step away from the page than the face.
  const band = moveTo(face, face, 1.12, away);
  // The marks move away from the face: darker on a light face, lighter on a dark face.
  const toward = isDark(face) ? 1 : -1;
  const subject = moveTo(t.accent, face, AIM.subject, toward);
  let second = moveTo(t.signal, face, AIM.second, toward);
  if (distance(subject, second) < MIN_SUBJECT_GAP) {
    // Too close to tell apart: move the second color the other way in lightness from the
    // subject, as far as its contrast on the face allows.
    const [Ls, ,] = oklch(subject);
    const [L, C, h] = oklch(second);
    const d = L >= Ls ? 1 : -1;
    for (const dir of [d, -d]) {
      let found = false;
      for (let k = 1; k <= 50; k++) {
        const l = L + dir * 0.01 * k;
        // Outside 0..1, oklchFit gives a fallback gray, not a lighter or darker color.
        if (l < 0 || l > 1) break;
        const c = oklchFit([l, C, h]);
        if (contrast(c, face) < AIM.second) break;
        second = c;
        if (distance(subject, c) >= MIN_SUBJECT_GAP) {
          found = true;
          break;
        }
      }
      if (found) break;
    }
  }
  // The frame: the accent hue with less chroma, at 3:1 or more against the page.
  const [La, Ca, ha] = oklch(t.accent);
  const frame = moveTo(
    oklchFit([La, Ca * 0.7, ha]),
    t.surface,
    AIM.frame,
    dark ? 1 : -1,
  );
  const text = moveTo(t.content, band, AIM.text, isDark(band) ? 1 : -1);
  const textMuted =
    contrast(t.muted, band) >= AIM.text
      ? t.muted
      : moveTo(
          mix(t.muted, t.content, 0.5),
          band,
          AIM.text,
          isDark(band) ? 1 : -1,
        );
  return { face, band, frame, subject, second, text, textMuted };
}

/** The measured pairs for one token set (or for given card colors c). */
export function cardReport(t, c = cardColors(t)) {
  return {
    colors: c,
    pairs: {
      face: contrast(c.face, t.surface),
      band: contrast(c.band, t.surface),
      subject: contrast(c.subject, c.face),
      second: contrast(c.second, c.face),
      frame: contrast(c.frame, t.surface),
      text: contrast(c.text, c.band),
      textMuted: contrast(c.textMuted, c.band),
      gap: distance(c.subject, c.second),
    },
  };
}

/** The gate failures for one token set (or for given card colors c): empty when all pass. */
export function cardFails(t, c) {
  const { pairs: p } = cardReport(t, c);
  const f = [];
  if (p.face < CARD_GATES.face) f.push(`face/page ${p.face.toFixed(2)}`);
  if (p.band < CARD_GATES.face) f.push(`band/page ${p.band.toFixed(2)}`);
  if (p.subject < CARD_GATES.subject)
    f.push(`subject/face ${p.subject.toFixed(2)}`);
  if (p.second < CARD_GATES.second)
    f.push(`second/face ${p.second.toFixed(2)}`);
  if (p.frame < CARD_GATES.frame) f.push(`frame/page ${p.frame.toFixed(2)}`);
  if (p.text < CARD_GATES.text) f.push(`text/band ${p.text.toFixed(2)}`);
  if (p.textMuted < CARD_GATES.text)
    f.push(`muted/band ${p.textMuted.toFixed(2)}`);
  if (p.gap < MIN_SUBJECT_GAP)
    f.push(`subject and second too close ${p.gap.toFixed(3)}`);
  return f;
}

/** CSS custom properties for the card colors of one token set. */
export function cardVars(t) {
  const c = cardColors(t);
  const name = (k) =>
    "--card-" + k.replace(/[A-Z]/g, (x) => "-" + x.toLowerCase());
  return Object.entries(c)
    .map(([k, v]) => `${name(k)}:${v}`)
    .join(";");
}
