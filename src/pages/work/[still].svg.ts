// The still picture of each animal scene, one file for each layout. The page shows it with
// <use>, so it takes the season tokens of the page.
import { readFileSync } from "node:fs";
import { buildIndex, route } from "../../lib/router.js";
import { stillSvg } from "../../lib/animals/stills.js";
import data from "../../content/animals.json";

export function getStaticPaths() {
  return ["kumodesu", "murmel", "saola"].flatMap((id) => ["wide", "narrow"].map((kind) => ({ params: { still: `${id}-${kind}` }, props: { id, kind } })));
}
export function GET({ props }: any) {
  const ix = buildIndex(JSON.parse(readFileSync("public/work/skills.json", "utf8")));
  const picks = route(ix, data.kumodesu.prompts[0]).sure.map((h: any) => h.index);
  return new Response(stillSvg(props.id, props.kind, picks), { headers: { "content-type": "image/svg+xml" } });
}
