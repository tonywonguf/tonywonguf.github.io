// Make server/guest/words.json from a plain word list that is not in the repository.
// Use: node scripts/guest-words.mjs FILE [OUT]
// One word on each line, with its reach in front: "word", "*word", "+word" or "=word". The comment in
// server/guest/words.js says what a reach is. An empty line or a line that starts with "#" does
// not count. The new list replaces the old list.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { wordEntry } from "../server/guest/words.js";

const [file, out = fileURLToPath(new URL("../server/guest/words.json", import.meta.url))] = process.argv.slice(2);
if (!file) {
  console.error("Use: node scripts/guest-words.mjs FILE [OUT]");
  process.exit(2);
}
const lines = readFileSync(file, "utf8").split("\n").map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));
const wrong = lines.find((line) => !/^[*+=]?[\p{L}\p{M}\d]{2,}$/u.test(line));
if (wrong) {
  console.error(`Only letters and digits, no spaces. This line is wrong: "${wrong}"`);
  process.exit(1);
}
const entries = [...new Set(lines.map((line) => JSON.stringify(wordEntry(line))))].sort();
writeFileSync(out, `[\n${entries.join(",\n")}\n]\n`);
console.info(`${entries.length} words`);
