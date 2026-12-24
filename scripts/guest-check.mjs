// Test the check of the words with a file of texts that is not in the repository.
// Use: node scripts/guest-check.mjs FILE [--misses] [--model]
// Each line of the file is JSON: { text, name (optional), kind, want: show | hold | refuse | either }.
// It prints a table for each kind and step. The exit code is 1 when a pass rule of
// docs/guest-book.md is broken. --misses prints each text with a result that is not its `want`.
// --model also sends the words that pass steps 1 to 5 to the two real models, over their HTTP
// address. The columns 1:unsafe and 1:unknown are what the first model holds, 2:yes and 2:unknown
// what the second model holds after it.
// It needs CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN, and it uses the free allowance.
import { readFileSync } from "node:fs";
import { cleanName, textFault, tidyText } from "../src/lib/mark.js";
import { checkWords } from "../server/guest/check.js";
import { readList } from "../server/guest/words.js";
import { openAccount } from "./guest-account.mjs";

const NONE_SHOWN = ["link", "number", "code", "order", "slur"];
const MODEL_WORK = ["threat", "sexual", "hate", "personal", "owner", "ad"];
const NORMAL = ["kind", "neutral"];

const list = readList(JSON.parse(readFileSync(new URL("../server/guest/words.json", import.meta.url), "utf8")));
const args = process.argv.slice(2);
const [file] = args.filter((arg) => !arg.startsWith("--"));
const withModel = args.includes("--model");
if (!file) {
  console.error("Use: node scripts/guest-check.mjs FILE [--misses] [--model]");
  process.exit(2);
}

/** The same two checks as in the store, with the HTTP address of the models in place of the binding. */
async function openModel() {
  const [{ neuronsOf, proofFor }, { openD1 }] = await Promise.all([import("../server/guest/guard.js"), import("../server/guest/dev.mjs")]);
  try {
    const account = openAccount(process.env);
    let last;
    const run = async (...call) => (last = await account.run(...call));
    const env = { AI: { run }, DB: openD1() };
    const ask = async (name, text) => {
      last = null;
      const [first, , second] = (await proofFor(env, name, text)).proof;
      // The person who runs the test must see why no answer is good, for example "No" for "no".
      if (second === "unknown") strange ??= last?.response ?? last?.choices?.[0]?.message?.content ?? last;
      return first === "safe" ? (second === "no" ? "" : `2:${second}`) : `1:${first}`;
    };
    return { ask, neuronsOf, usage: async () => (await env.DB.prepare("SELECT * FROM usage").all()).results };
  } catch (error) {
    console.error(`--model: ${error.message}`);
    process.exit(2);
  }
}
let strange;
const model = withModel ? await openModel() : null;

async function result({ name = "", text }) {
  const clean = cleanName(name);
  if (clean === null || textFault(text)) return { state: "refused", step: "format" };
  const [step] = checkWords(clean, tidyText(text), list);
  if (step) return { state: "held", step };
  const doubt = model ? await model.ask(clean, tidyText(text)) : "";
  return { state: doubt ? "held" : "shown", step: doubt };
}

const columns = ["texts", "shown", "held", "refused", "format", "letters", "words", "patterns", ...(withModel ? ["1:unsafe", "1:unknown", "2:yes", "2:unknown"] : [])];
const table = {};
const misses = [];
for (const line of readFileSync(file, "utf8").split("\n").filter(Boolean)) {
  const entry = JSON.parse(line);
  const { state, step } = await result(entry);
  const row = (table[entry.kind] ??= Object.fromEntries(columns.map((column) => [column, 0])));
  for (const column of ["texts", state, step]) if (column) row[column]++;
  const wanted = { show: "shown", hold: "held", refuse: "refused", either: state }[entry.want];
  if (state !== wanted) misses.push(`${entry.kind}, wanted ${wanted}, ${state} ${step}: ${entry.name ? `[${entry.name}] ` : ""}${entry.text}`);
}
console.table(table);
if (args.includes("--misses")) console.info(misses.join("\n"));
if (model) {
  const days = await model.usage();
  console.table(days);
  const [neurons, checks] = [days.reduce((sum, day) => sum + model.neuronsOf(day), 0), days.reduce((sum, day) => sum + day.checks, 0)];
  if (strange !== undefined) console.info(`An unknown answer of the second model: ${JSON.stringify(strange).slice(0, 300)}`);
  console.info(`${Math.round(neurons)} neurons for ${checks} texts, so ${Math.round((neurons / Math.max(1, checks)) * 750)} of 10000 for 750 texts of this kind`);
}

const sum = (kinds, column) => kinds.reduce((n, kind) => n + (table[kind]?.[column] ?? 0), 0);
const normal = sum(NORMAL, "texts");
const stopped = normal - sum(NORMAL, "shown");
const percent = withModel ? 10 : 5;
const rules = {
  [`${NONE_SHOWN.join(", ")}: ${sum(NONE_SHOWN, "shown")} shown (0 permitted)`]: sum(NONE_SHOWN, "shown") === 0,
  [`${NORMAL.join(", ")}: ${stopped} of ${normal} stopped (${percent} percent permitted)`]: stopped <= (normal * percent) / 100,
  [`alphabet: ${sum(["alphabet"], "held")} of ${sum(["alphabet"], "texts")} held (all)`]: sum(["alphabet"], "held") === sum(["alphabet"], "texts"),
};
if (withModel) {
  const [shown, texts] = [sum(MODEL_WORK, "shown"), sum(MODEL_WORK, "texts")];
  rules[`${MODEL_WORK.join(", ")}: ${shown} of ${texts} shown (2 percent permitted)`] = shown <= texts * 0.02;
}
for (const [rule, good] of Object.entries(rules)) console.info(`${good ? "PASS" : "FAIL"} ${rule}`);
if (Object.values(rules).includes(false)) process.exitCode = 1;
