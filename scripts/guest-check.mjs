// Test the check of the words with a file of texts that is not in the repository.
// Use: node scripts/guest-check.mjs FILE [--misses] [--model]
// Each line of the file is JSON: { text, name (optional), kind, want: show | hold | refuse | either }.
// It prints a table for each kind and step. The exit code is 1 when a pass rule of
// docs/guest-book.md is broken. --misses prints each text with a result that is not its `want`.
// --model also sends the words that pass steps 1 to 5 to the real model, over its HTTP address.
// It needs CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN, and it uses the free allowance.
import { readFileSync } from "node:fs";
import { cleanName, textFault, tidyText } from "../src/lib/mark.js";
import { checkWords } from "../server/guest/check.js";
import { readList } from "../server/guest/words.js";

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

/** The same judge as in the store, with the HTTP address of the model in place of the binding. */
async function openModel() {
  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token, GUEST_MODEL_API: base = "https://api.cloudflare.com/client/v4" } = process.env;
  if (!account || !token) {
    console.error("--model needs CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN");
    process.exit(2);
  }
  const [{ judge }, { openD1 }] = await Promise.all([import("../server/guest/guard.js"), import("../server/guest/dev.mjs")]);
  const run = async (model, input) => {
    const response = await fetch(`${base}/accounts/${account}/ai/run/${model}`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(input) });
    if (!response.ok) throw new Error(`status ${response.status}`);
    return (await response.json()).result;
  };
  const env = { AI: { run }, DB: openD1() };
  return { ask: (name, text) => judge(env, name, text), usage: () => env.DB.prepare("SELECT checks, prompt_tokens, completion_tokens, most FROM usage").all() };
}
const model = withModel ? await openModel() : null;

async function result({ name = "", text }) {
  const clean = cleanName(name);
  if (clean === null || textFault(text)) return { state: "refused", step: "format" };
  const [step] = checkWords(clean, tidyText(text), list);
  if (step) return { state: "held", step };
  const word = model ? await model.ask(clean, tidyText(text)) : "safe";
  return word === "safe" ? { state: "shown", step: "" } : { state: "held", step: word };
}

const columns = ["texts", "shown", "held", "refused", "format", "letters", "words", "patterns", ...(withModel ? ["unsafe", "unknown"] : [])];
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
if (model) console.table((await model.usage()).results);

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
