// The still picture of each animal scene, for each layout and each season set. A cell is one
// pixel of the file. The page shows it until the canvas takes over, and with no script.
import { TONES } from "../../lib/animals/pixel.js";
import { first } from "../../lib/animals/first.js";
import { png } from "../../lib/animals/png.js";
import { still } from "../../lib/animals/stills.js";
import { riverStill } from "../../lib/river/paint.js";
import { MODES, SEASONS, tones } from "../../lib/animals/tones.js";
import palettes from "../../content/palettes.json";

export function getStaticPaths() {
  const out = [];
  for (const id of ["kumodesu", "murmel", "saola", "river"])
    for (const kind of ["wide", "narrow"])
      for (const season of SEASONS)
        for (const mode of MODES) out.push({ params: { still: `${id}-${kind}-${season}-${mode}` }, props: { id, kind, season, mode } });
  return out;
}
export function GET({ props }: any) {
  const t: any = tones((palettes as any)[props.season][props.mode], props.season, props.mode);
  return new Response(png(props.id === "river" ? riverStill(props.kind) : still(props.id, props.kind, first), TONES.map((n) => t[n])), { headers: { "content-type": "image/png" } });
}
