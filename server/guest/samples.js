// Example marks for the local server. The same seed gives the same marks.
import { CELLS, COLS, MIN_CELLS, ROWS, canPaint, encodeArt } from "../../src/lib/mark.js";
import { dayOf } from "./rates.js";

const LAST_DAY = Date.UTC(2026, 11, 24);
const DAY = 24 * 60 * 60 * 1000;
const NAMES = ["", "", "", "tony", "José", "Mei-Ling", "O'Neil", "Ana", "sam", "Zoë", "K", "Priya R", "Björn", "Maximilian W", "li", "Noor", "Chloé", "dev 42", "Abuela", "Kai"];
const TEXTS = ["", "", "", "", "nice snake", "Greetings from Lisbon", "I was here", "Hello!", "Très joli travail, bravo !", "My daughter drew this, she is 6", "The little fish is so cute", "Reading this on a train to Utrecht, it still runs well on my 10 year old phone.", "Bugün hava çok sıcak", "So calm", "Is the snake random or does it follow a path?", "First time I ever signed a guest book, so here is a longer line for the owner :)"];
// Drawings by hand: "." empty, 1 to 3 the inks.
const DRAWINGS = [
  [".22..22.", "22222222", "22222222", ".222222.", "..2222..", "...22..."],
  ["..1111..", ".1....1.", "1.1..1.1", "1......1", "1.3..3.1", "1..33..1", ".1....1.", "..1111.."],
  ["....3....", "...333...", "333333333", ".3333333.", "..33.33..", ".33...33."],
  ["1...22222..", "11.2222.22.", "11122222222", "11.2222222.", "1...22222.."],
  ["1.....1", "11...11", "1111111", "1.1.1.1", "1111111", "11.3.11", ".11111."],
  ["1..1.111", "1..1..1.", "1111..1.", "1..1..1.", "1..1.111"],
  ["....1....", "...1.1...", "..1...1..", ".1.....1.", ".1.222.1.", ".1.2.2.1.", ".1.2.2.1."],
  ["...22...", "..2332..", "..2332..", "...22...", "...1....", ".1.1.1..", "..111...", "...1...."],
  [".....3......", "....33......", "...333......", "..3333......", ".33333......", "111111111111", ".1111111111.", "..11111111.."],
  ["............", "..22....22..", ".2..2..2..2.", "2....22....2"],
  ["33", "33"],
  ["1.1.1.1.1.1.", ".2.2.2.2.2.2", "1.1.1.1.1.1.", ".2.2.2.2.2.2", "1.1.1.1.1.1.", ".2.2.2.2.2.2", "1.1.1.1.1.1.", ".2.2.2.2.2.2"],
];

/** Numbers from 0 to 1 that are the same for each run (mulberry32). */
function dice(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

function sample(roll) {
  const below = (n) => Math.floor(roll() * n);
  const cells = new Uint8Array(CELLS);
  const paint = (x, y, ink) => {
    const i = y * COLS + x;
    if (x >= 0 && x < COLS && y >= 0 && y < ROWS && canPaint(i)) cells[i] = ink;
  };
  const kind = roll();
  if (kind < 0.4) {
    const rows = DRAWINGS[below(DRAWINGS.length)];
    const left = below(COLS - rows[0].length + 1);
    const top = below(ROWS - rows.length + 1);
    const shift = below(3);
    rows.forEach((row, y) =>
      [...row].forEach((c, x) => c !== "." && paint(left + x, top + y, ((Number(c) - 1 + shift) % 3) + 1)));
  } else if (kind < 0.7) {
    // A small creature: the left half is random and the right half is its mirror.
    const main = 1 + below(3);
    const other = 1 + below(3);
    for (let y = 1; y < ROWS - 1; y++)
      for (let x = 2; x < COLS / 2; x++) {
        const ink = roll() < 0.55 ? main : roll() < 0.3 ? other : 0;
        paint(x, y, ink);
        paint(COLS - 1 - x, y, ink);
      }
  } else {
    // A line that a finger draws.
    let [x, y, ink] = [below(COLS), below(ROWS), 1 + below(3)];
    for (let step = 0; step < 8 + below(30); step++) {
      paint(x, y, ink);
      if (roll() < 0.08) ink = 1 + below(3);
      x = Math.min(COLS - 1, Math.max(0, x + below(3) - 1));
      y = Math.min(ROWS - 1, Math.max(0, y + below(3) - 1));
    }
  }
  return { art: encodeArt(cells), full: cells.filter(Boolean).length >= MIN_CELLS, name: NAMES[below(NAMES.length)], text: TEXTS[below(TEXTS.length)] };
}

/** `count` marks { art, name, text, day }, oldest first. The last day is always 2026-12-24. */
export function samples(count) {
  const roll = dice(20261224);
  const perDay = Math.max(7, Math.ceil(count / 365));
  return Array.from({ length: count }, (_, i) => {
    let mark = sample(roll);
    while (!mark.full) mark = sample(roll);
    return { art: mark.art, name: mark.name, text: mark.text, day: dayOf(LAST_DAY - Math.floor((count - 1 - i) / perDay) * DAY) };
  });
}
