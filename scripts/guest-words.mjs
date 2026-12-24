// Make server/guest/words.json from a plain word list that is not in the repository.
// Use: node scripts/guest-words.mjs FILE [OUT]
// One word on each line. "word" counts as a full part of a name, "*word" also inside a longer
// part. An empty line or a line that starts with "#" does not count. The new list replaces the old.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { wordHash } from "../server/guest/names.js";

const [file, out = fileURLToPath(new URL("../server/guest/words.json", import.meta.url))] = process.argv.slice(2);
if (!file) {
  console.error("Use: node scripts/guest-words.mjs FILE [OUT]");
  process.exit(2);
}
const lines = readFileSync(file, "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
const bad = lines.filter((l) => !/^\*?[\p{L}\p{M}\d]+$/u.test(l));
if (bad.length) {
  console.error(`Only letters and digits, no spaces: ${bad.length} line(s) are wrong, the first is line "${bad[0]}"`);
  process.exit(1);
}
const hashes = [...new Set(lines.map(wordHash))].sort();
writeFileSync(out, JSON.stringify(hashes, null, 1) + "\n");
console.info(`${hashes.length} words`);
