// The still picture of each animal scene, for each layout and each season set. A cell is one
// pixel of the file. The page shows it until the canvas takes over, and with no script.
import { readFileSync } from "node:fs";
import { buildIndex, route } from "../../lib/router.js";
import { TONES } from "../../lib/animals/pixel.js";
import { png } from "../../lib/animals/png.js";
import { still } from "../../lib/animals/stills.js";
import { MODES, SEASONS, tones } from "../../lib/animals/tones.js";
import palettes from "../../content/palettes.json";
import data from "../../content/animals.json";

export function getStaticPaths() {
  const out = [];
  for (const id of ["kumodesu", "murmel", "saola"])
    for (const kind of ["wide", "narrow"])
      for (const season of SEASONS)
        for (const mode of MODES) out.push({ params: { still: `${id}-${kind}-${season}-${mode}` }, props: { id, kind, season, mode } });
  return out;
}
const ix = buildIndex(JSON.parse(readFileSync("public/work/skills.json", "utf8")));
const picks = route(ix, data.kumodesu.prompts[0]).sure.map((h: any) => h.index);
export function GET({ props }: any) {
  const t: any = tones((palettes as any)[props.season][props.mode], props.season, props.mode);
  return new Response(png(still(props.id, props.kind, picks), TONES.map((n) => t[n])), { headers: { "content-type": "image/png" } });
}
