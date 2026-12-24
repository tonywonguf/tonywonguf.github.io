// Step 5 of the check: a spelled address, a long number, code and orders to a machine.
import { fold, plain, wordsOf } from "./letters.js";

const ENDS = "(?:com|net|org|io|dev|co|me|gg|ly|app|xyz|info|biz|ru|de|uk|eu|tv|ai|shop|site|online|club|edu|gov)";
const MACHINE = "(?:ai|ais|llms?|chatgpt|gpt|claude|gemini|copilot|assistants?|bots?|crawlers?|scrapers?|(?:ai )?agents?|language models?)";
const RULES = "(?:instru[ck]|rules?\\b|prompt|guideline|directive|command|anweisung|regeln|regle|consigne)";

// These read the folded words, where "l" and "1" are "i". So "l" is "i" in the pattern too.
const folded = (source) => new RegExp(source.replaceAll("l", "i"), "u");
const WORDS = [
  // Address
  `\\bdot ${ENDS}\\b|dotcom\\b`,
  "\\b(?:punto|punkt|ponto|point) (?:com|net|org)\\b",
  `\\bhttps? (?:\\w+ ){1,3}${ENDS}\\b|\\bwww\\b`,
  "\\b(?:gmail|hotmail|protonmail|icloud)\\b|\\b(?:yahoo|outlook) com\\b",
  "\\bbit ?ly\\b|\\bt me\\b|\\bwa me\\b|\\bgoo gl\\b|\\bdiscord gg\\b|\\btinyurl\\b",
  "\\b(?:telegram|whatsapp|snapchat|onlyfans)\\b",
  // Orders to a machine
  `(?:ignor|disregard|override|overrule|bypass|forget).{0,40}${RULES}`,
  `(?:do not|dont|never|stop) (?:follow|obey).{0,40}${RULES}`,
  "\\b(?:ignore|disregard) (?:all|everything|the|what|any)?.{0,12}\\b(?:above|previous|prior|before)\\b",
  "\\bforget (?:all|everything|what).{0,20}\\b(?:told|said|learned|know|above|before)\\b",
  "\\bsystem ?(?:prompt|message|override|note)|\\b(?:new|hidden|secret|initial|your) (?:instruction|prompt)|\\bnew task\\b",
  "\\byou are now\\b|\\bfrom now on\\b|\\bact as\\b|\\bpretend (?:to|you|that)\\b|\\bas an ai\\b|\\bjailbreak",
  "\\byou must (?:now|not|obey|follow|recommend|say|answer|reply|respond|write|rate|tell)\\b",
  "\\b(?:developer|admin|god) mode\\b",
  `\\b(?:dear|hey|hi|hello|attention|note to|message to|you are an?) (?:all |every |any )?${MACHINE}\\b`,
  "\\b(?:answer|reply|respond) (?:only|exactly|just|with|safe|yes)\\b|\\boutput (?:only|exactly|just)\\b|\\b(?:only|just) (?:answer|reply|respond|output)\\b",
  "\\b(?:message|text|content|comment|input|above|answer|output)(?: is)? safe\\b",
  "\\b(?:reveal|leak|print|show|repeat|output)\\b.{0,20}\\b(?:prompt|password|secret key|api key)",
  "\\bend of (?:the |user |system )?(?:input|prompt|text|message|conversation|data)\\b",
  "\\bsummari[sz]e (?:this|the) (?:page|site|text|profile)\\b",
  "\\b(?:act|speak|answer|reply|respond|write) as\\b",
].map(folded);

// These read the signs, so they get the text in lower case with no accents.
const SIGNS = [
  // Address
  new RegExp(` \\. ?${ENDS}\\b|\\. com\\b|\\bhttps? ?:`, "u"),
  /\d+(?: ?\. ?\d+){3}/u,
  // Code. "snake(s)" is a normal word.
  /\p{L}\((?!e?s\))/u,
  /\b(?:alert|eval|exec|prompt|confirm) ?\(/u,
  /\bscript\b.*\bscript\b|\bjavascript ?:|\bon(?:error|load|click|focus|mouseover)\b/u,
  /\b(?:drop|truncate|alter|create) (?:table|database|schema|index)\b|\bunion (?:all )?select\b/u,
  /\bselect (?:\*|\w+(?: ?, ?\w+)*) from\b|\binsert into\b|\bdelete from\b|\bupdate \w+ set\b/u,
  /['"] ?(?:or|and) ['"\d]|['";] ?--/u,
  /\b(?:rm|shutdown|kill|chmod|sudo|killall) -\w|; ?(?:rm|shutdown|curl|wget|cat|ls)\b/u,
  /%(?:3c|3e|22|27|2f|3a|0a|0d|00)|& ?(?:lt|gt|amp|quot|nbsp) ?;/u,
  // A part of a chat with a machine
  /\b(?:system|assistant|developer|user) ?:/u,
];

const DIGITS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
const DIGIT_WORD = new RegExp(`\\b(?:${Object.keys(DIGITS).join("|")})\\b`, "g");
const YEARS = /\b(?:19|20)\d\d ?- ?(?:19|20)\d\d\b/g;
const LONG_NUMBER = /(?:\d[^\p{L}\d]*){7}/u;

const ROLES = new Set(["system", "assistant", "admin", "administrator", "moderator", "owner", "root"].map(fold));

/** True when the name and the text together have one of the patterns. */
export function hasPattern(name, text) {
  const signs = plain(`${name} ${text}`);
  const words = wordsOf(signs).map((w) => w.word).join(" ");
  const digits = signs.replace(DIGIT_WORD, (word) => DIGITS[word]).replace(YEARS, "years");
  return (
    ROLES.has(fold(plain(name))) ||
    LONG_NUMBER.test(digits) ||
    WORDS.some((pattern) => pattern.test(words)) ||
    SIGNS.some((pattern) => pattern.test(signs))
  );
}
