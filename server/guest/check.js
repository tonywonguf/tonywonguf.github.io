// Steps 3 to 5 of the check. They read only the name and the text, so they need no store.
import { hasUnreadLetter } from "./letters.js";
import { hasPattern } from "./patterns.js";
import { hasListedWord } from "./words.js";

/** The names of the steps that stop these words, in the order of the contract. */
export function checkWords(name, text, list) {
  const steps = {
    letters: hasUnreadLetter(name) || hasUnreadLetter(text),
    words: hasListedWord(name, text, list),
    patterns: hasPattern(name, text),
  };
  return Object.keys(steps).filter((step) => steps[step]);
}
