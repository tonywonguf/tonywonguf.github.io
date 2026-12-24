// Step 3 of the check, and the simple form of a text that steps 4 and 5 read.

// Letters and digits that look like a different letter. "1" and "l" both look like "i", so all
// three become "i". Accents go away before this list.
const LOOKS = {
  0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", 8: "b", l: "i", ł: "i", ı: "i",
  ß: "ss", æ: "ae", œ: "oe", ø: "o", ð: "d", đ: "d", þ: "th", ħ: "h", ŧ: "t",
};
// A number with a unit is a number: "45s" is not a word.
const NUMBER = /^\d+(?:s|ms|min|h|m|d|k|x|c|f|th|st|nd|rd|am|pm|kb|mb|gb|px|fps)?$/;

/** Lower case with no accents. */
export const plain = (text) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

/** One word with one letter for all letters that look like it. */
export const fold = (word) =>
  [...word.replace(/(?<=[a-z\d])9+(?=9*[a-z])/g, (nines) => "g".repeat(nines.length))].map((c) => LOOKS[c] ?? c).join("");

/** True when the text has a letter or a digit that steps 4 and 5 cannot read. */
export const hasUnreadLetter = (text) =>
  /\p{M}/u.test(text) || [...plain(text)].some((c) => c > "~" && /[\p{L}\p{N}]/u.test(c) && !(c in LOOKS));

/** The folded words of a text. Letters that stand alone in a row ("f u n") are one word. */
export function wordsOf(text) {
  const parts = plain(text)
    // "who're" must not become one word, and "it's" must not leave an "s" for the next word.
    .replace(/(?<=[a-z])'re\b/g, "")
    .replace(/(?<=[a-z])'(?=(?:s|t|d|m|ve|ll)\b)/g, "")
    .replace(/(?<=[a-z])!(?=[a-z])/g, "i")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  const words = [];
  for (let i = 0; i < parts.length; ) {
    let end = i;
    while (end < parts.length && parts[end].length === 1) end++;
    const spelled = end - i >= 3 && /[a-z]/.test(parts.slice(i, end).join(""));
    const word = spelled ? parts.slice(i, end).join("") : parts[i];
    words.push({ word: NUMBER.test(word) ? word : fold(word), spelled });
    i = spelled ? end : i + 1;
  }
  return words;
}
