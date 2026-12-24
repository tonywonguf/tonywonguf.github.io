// Step 4 of the check: words from a list. The list holds hashes, so no bad word is in the
// repository. The name and the text are read together, because a word can be split between them.
//
// The owner writes each word with its reach, because the letters of normal words can contain or
// join to a listed word ("Assisi", "a bit challenging", "who're"):
//   word    only a full word, also in single letters ("w o r d")
//   *word   also inside a longer word, and in pieces that give exactly the word ("wo rd")
//   +word   also over all borders, with other letters around it ("xwo rdx")
//   =word   a normal word that contains a listed word: it never counts
//
// Doubled letters: "wooord" is "word". A double letter of the listed word must be there, so
// "as" is not a word with "ss".
//
// An entry is [sum, hash, reach, places of the double letters], for the word with single
// letters. A text has about 1,000 runs of letters, and a SHA-256 for each of them would use the
// CPU time that the free plan gives to a request. So the sum of 16 bits comes first.
import { shortHash } from "../../src/lib/pow.js";
import { fold, plain, wordsOf } from "./letters.js";

const LONGEST = 12;
// "f*n" and "f**": a word with stars in place of letters. "**bold**" is not one.
const MASKED = /\p{L}\*+\p{L}|(?<![\p{L}*])\p{L}{1,3}\*{2}/u;

const addToSum = (sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 65521;

const runsOf = (word) => word.match(/(.)\1*/gu);
const singleOf = (word) => runsOf(word).map((run) => run[0]);

/** The list entry of a line of the plain word list. */
export function wordEntry(line) {
  const [, reach, word] = /^([*+=]?)(.+)$/.exec(line);
  const folded = fold(plain(word));
  const single = singleOf(folded);
  return [single.reduce(addToSum, 0), shortHash(single.join("")), reach, runsOf(folded).flatMap((run, i) => (run.length > 1 ? [i] : []))];
}

export function readList(entries) {
  const list = new Map();
  for (const [sum, hash, reach, doubles] of entries) list.set(sum, [...(list.get(sum) ?? []), { hash, reach, doubles }]);
  return list;
}

function isNormal(word, list) {
  const single = singleOf(word);
  const near = list.get(single.reduce(addToSum, 0))?.filter((entry) => entry.reach === "=");
  return Boolean(near?.length) && near.some((entry) => entry.hash === shortHash(single.join("")));
}

/** True when the name and the text together have a word of the list. */
export function hasListedWord(name, text, list) {
  if (MASKED.test(`${name} ${text}`)) return true;
  const words = wordsOf(`${name} ${text}`).filter(({ word }) => !isNormal(word, list));
  const letters = words.flatMap(({ word, spelled }, at) =>
    [...word].map((c, i) => ({ c, at, spelled, first: i === 0, last: i === word.length - 1 })));
  for (let start = 0; start < letters.length; start++) {
    const from = letters[start];
    if (!from.first && letters[start - 1].c === from.c) continue;
    let single = "";
    let sum = 0;
    const counts = [];
    for (let i = start; i < letters.length; i++) {
      const to = letters[i];
      if (single.at(-1) === to.c) counts[counts.length - 1]++;
      else {
        if (single.length === LONGEST) break;
        single += to.c;
        sum = addToSum(sum, to.c);
        counts.push(1);
      }
      if (!to.last && letters[i + 1].c === to.c) continue;
      const near = list.get(sum);
      if (!near) continue;
      const oneWord = from.at === to.at;
      const full = from.first && to.last;
      const reaches = { "": oneWord && (full || from.spelled), "*": oneWord || full, "+": true };
      const hash = shortHash(single);
      if (near.some((entry) => entry.hash === hash && reaches[entry.reach] && entry.doubles.every((k) => counts[k] > 1))) return true;
    }
  }
  return false;
}
