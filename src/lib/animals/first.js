// The first prompt and its result, for the HTML and the still pictures. Build only.
import { readFileSync } from "node:fs";
import data from "../../content/animals.json" with { type: "json" };
import { buildIndex, route } from "../router.js";
import { label, chosen } from "./picks.js";

const ix = buildIndex(JSON.parse(readFileSync("public/work/skills.json", "utf8")));
const r = route(ix, data.kumodesu.prompts[0]);
const hits = chosen(r);
export const names = ix.names;
export const known = data.kumodesu.known.map((n) => ix.names.indexOf(n));
export const first = { hits, picks: hits.map((h) => h.index), score: r.score, chars: Math.max(...hits.map((h) => label(h).length)) };
