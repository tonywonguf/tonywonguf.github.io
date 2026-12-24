// The format of a guest book mark, version 1. See docs/guest-book.md. The page, the store and
// the daily build use this file, so the format has one source.

export const VERSION = 1;
export const COLS = 12;
export const ROWS = 8;
export const CELLS = COLS * ROWS;
export const INKS = 4; // 0 empty, 1 content, 2 accent, 3 signal
export const NAME_MAX = 12;
export const TEXT_MAX = 80;
export const MIN_CELLS = 3;

/** The file of the site that holds a mark: /guest/all/000.json has the ids 1 to 1,000. */
export const PER_FILE = 1000;
export const fileOf = (id) => Math.floor((id - 1) / PER_FILE);
export const fileName = (index) => `${String(index).padStart(3, "0")}.json`;

// Cells that a visitor can paint: "#" yes, "." no. A cell out of the mask stays empty.
export const MASK = Array(ROWS).fill("#".repeat(COLS));

const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const ART = /^[A-Za-z0-9_-]{32}$/;
const NAME = /^[A-Za-zÀ-ÖØ-öø-ÿ0-9 '-]*$/;

/** 96 ink numbers to the 32 character text. One character holds three cells. */
export function encodeArt(cells) {
  if (cells.length !== CELLS) throw new RangeError("a mark has 96 cells");
  let s = "";
  for (let i = 0; i < CELLS; i += 3) s += ABC[(cells[i] << 4) | (cells[i + 1] << 2) | cells[i + 2]];
  return s;
}

/** The text to 96 ink numbers, or null when the text is not a drawing. */
export function decodeArt(text) {
  if (typeof text !== "string" || !ART.test(text)) return null;
  const cells = new Uint8Array(CELLS);
  for (let i = 0; i < text.length; i++) {
    const n = ABC.indexOf(text[i]);
    cells.set([n >> 4, (n >> 2) & 3, n & 3], i * 3);
  }
  return cells;
}

export const canPaint = (i) => MASK[Math.floor(i / COLS)][i % COLS] === "#";

/** The name as the store keeps it, or null when it has a sign that is not permitted. */
export function cleanName(raw) {
  if (typeof raw !== "string") return null;
  const name = raw.normalize("NFC").replace(/\s+/g, " ").trim();
  return [...name].length <= NAME_MAX && NAME.test(name) ? name : null;
}

const PLAIN = { "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"', "\u2013": "-", "\u2014": "-" };
const TEXT = /^[\p{L}\p{M}\p{N} .,!?¡¿'"():;&+%*-]*$/u;
// Hindi, Thai and others need their own vowel signs (\p{M}). Not permitted: the free accents that
// fit on each letter (Inherited), a pile of signs, and letters that show nothing.
const STRANGE = /\p{Script=Inherited}|\p{M}{4}|\p{Default_Ignorable_Code_Point}/u;
const LINK = /[\p{L}\p{N}]\.\p{L}{2,}|\bwww\b/iu;
const NUMBER = /(?:\p{N}[ ().-]*){9,}/u;

/** The text as the store keeps it. It can still have a fault. */
export const tidyText = (raw) =>
  String(raw).normalize("NFKC").replace(/[\u2018\u2019\u201c\u201d\u2013\u2014]/g, (c) => PLAIN[c]).replace(/ +/g, " ").trim();

/** Why a text is not permitted: "LONG", "SIGN", "LINK" or "NUMBER"; null when it is good. */
export function textFault(raw) {
  const text = tidyText(raw);
  if (!TEXT.test(text) || STRANGE.test(text)) return "SIGN";
  if ([...text].length > TEXT_MAX) return "LONG";
  if (LINK.test(text)) return "LINK";
  return NUMBER.test(text) ? "NUMBER" : null;
}

/** A checked mark { v, art, name, text }, or null. */
export function readMark(m) {
  if (m?.v !== VERSION) return null;
  const cells = decodeArt(m.art);
  const name = cleanName(m.name ?? "");
  const text = m.text ?? "";
  if (!cells || name === null || typeof text !== "string" || textFault(text)) return null;
  if (cells.some((c, i) => c && !canPaint(i)) || cells.filter(Boolean).length < MIN_CELLS) return null;
  return { v: VERSION, art: m.art, name, text: tidyText(text) };
}
