// The name check. The list holds hashes, so no bad word is in the repository. An entry is the
// hash of a normalized word, or of "*" and the word: the first counts only when it is a full
// part of the name ("Cassandra" passes), the second also inside a longer part.
import { shortHash } from "../../src/lib/pow.js";

const LOOKS = { 0: "o", 1: "i", l: "i", 3: "e", 4: "a", 5: "s", 7: "t", 8: "b", ß: "ss", æ: "ae", ø: "o", ð: "d", þ: "th" };

/** Lower case, no accents, look-alike characters changed to one letter. */
export const normalize = (text) =>
  [...text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")].map((c) => LOOKS[c] ?? c).join("");

/** The list entry of a line of the plain word list. */
export const wordHash = (line) => shortHash(normalize(line));

/** True when the name has a word of the list. */
export function hasListedWord(name, list) {
  const parts = normalize(name).split(/[ '-]+/).filter(Boolean);
  const all = parts.join("");
  for (let i = 0; i < parts.length; i++)
    for (let j = i + 1; j <= parts.length; j++) if (list.has(shortHash(parts.slice(i, j).join("")))) return true;
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j <= all.length; j++) if (list.has(shortHash("*" + all.slice(i, j)))) return true;
  return false;
}
