// Write public/work/skills.json, the index of the router demo, from a checkout of the public
// repository tonywonguf/kumodesu: node scripts/skills-data.mjs PATH_TO_KUMODESU
// Term weights as in crates/skv-rs/src/db.rs: name 3, example prompts 1, terms 2.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tokens } from "../src/lib/router.js";

const dir = join(process.argv[2], "prototype/data/examples");
const all = Object.assign({}, ...readdirSync(dir).filter((f) => f.endsWith(".json")).sort().map((f) => JSON.parse(readFileSync(join(dir, f), "utf8"))));
const terms = new Map();
const id = (t) => terms.get(t) ?? (terms.set(t, terms.size), terms.size - 1);
const skills = Object.keys(all)
  .sort()
  .map((name) => {
    const tf = new Map();
    const add = (text, w) => tokens(text).forEach((t) => tf.set(id(t), (tf.get(id(t)) ?? 0) + w));
    add(name, 3);
    add((all[name].examples ?? []).join(" "), 1);
    add((all[name].terms ?? []).join(" "), 2);
    return [name, [...tf].flat()];
  });
writeFileSync("public/work/skills.json", JSON.stringify({ terms: [...terms.keys()], skills }));
console.log(`${skills.length} skills, ${terms.size} terms`);
