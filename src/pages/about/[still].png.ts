// The still picture of the 600 papers, for each layout and each season set.
import { TONES, grid } from "../../lib/animals/pixel.js";
import { createPapers, paintPapers } from "../../lib/animals/papers.js";
import { png } from "../../lib/animals/png.js";
import { MODES, SEASONS, tones } from "../../lib/animals/tones.js";
import palettes from "../../content/palettes.json";

export function getStaticPaths() {
  return ["wide", "narrow"].flatMap((kind) => SEASONS.flatMap((season) => MODES.map((mode) => ({ params: { still: `papers-${kind}-${season}-${mode}` }, props: { kind, season, mode } }))));
}
export function GET({ props }: any) {
  const s = createPapers(props.kind);
  const g = grid(s.L.w, s.L.h);
  paintPapers(s, g);
  const t: any = tones((palettes as any)[props.season][props.mode], props.season, props.mode);
  return new Response(png(g, TONES.map((n) => t[n])), { headers: { "content-type": "image/png" } });
}
