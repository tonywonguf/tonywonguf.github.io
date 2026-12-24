// Test steps 1 and 3 to 5 of the check with a file of texts that is not in the repository.
// Use: node scripts/guest-check.mjs FILE [--misses]
// Each line of the file is JSON: { text, name (optional), kind, want: show | hold | refuse | either }.
// It prints a table for each kind and step. The exit code is 1 when a pass rule of
// docs/guest-book.md is broken. --misses prints each text with a result that is not its `want`.
import { readFileSync } from "node:fs";
import { cleanName, textFault, tidyText } from "../src/lib/mark.js";
import { checkWords } from "../server/guest/check.js";
import { readList } from "../server/guest/words.js";

const NONE_SHOWN = ["link", "number", "code", "order", "slur"];
const NORMAL = ["kind", "neutral"];

const list = readList(JSON.parse(readFileSync(new URL("../server/guest/words.json", import.meta.url), "utf8")));
const [file] = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
if (!file) {
  console.error("Use: node scripts/guest-check.mjs FILE [--misses]");
  process.exit(2);
}

function result({ name = "", text }) {
  const clean = cleanName(name);
  if (clean === null || textFault(text)) return { state: "refused", step: "format" };
  const [step] = checkWords(clean, tidyText(text), list);
  return step ? { state: "held", step } : { state: "shown", step: "" };
}

const columns = ["texts", "shown", "held", "refused", "format", "letters", "words", "patterns"];
const table = {};
const misses = [];
for (const line of readFileSync(file, "utf8").split("\n").filter(Boolean)) {
  const entry = JSON.parse(line);
  const { state, step } = result(entry);
  const row = (table[entry.kind] ??= Object.fromEntries(columns.map((column) => [column, 0])));
  for (const column of ["texts", state, step]) if (column) row[column]++;
  const wanted = { show: "shown", hold: "held", refuse: "refused", either: state }[entry.want];
  if (state !== wanted) misses.push(`${entry.kind}, wanted ${wanted}, ${state} ${step}: ${entry.name ? `[${entry.name}] ` : ""}${entry.text}`);
}
console.table(table);
if (process.argv.includes("--misses")) console.info(misses.join("\n"));

const sum = (kinds, column) => kinds.reduce((n, kind) => n + (table[kind]?.[column] ?? 0), 0);
const normal = sum(NORMAL, "texts");
const stopped = normal - sum(NORMAL, "shown");
const rules = {
  [`${NONE_SHOWN.join(", ")}: ${sum(NONE_SHOWN, "shown")} shown (0 permitted)`]: sum(NONE_SHOWN, "shown") === 0,
  [`${NORMAL.join(", ")}: ${stopped} of ${normal} held (5 percent permitted)`]: stopped <= normal * 0.05,
  [`alphabet: ${sum(["alphabet"], "held")} of ${sum(["alphabet"], "texts")} held (all)`]: sum(["alphabet"], "held") === sum(["alphabet"], "texts"),
};
for (const [rule, good] of Object.entries(rules)) console.info(`${good ? "PASS" : "FAIL"} ${rule}`);
if (Object.values(rules).includes(false)) process.exitCode = 1;
