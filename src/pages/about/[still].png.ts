// The still pictures of the About section, for each season set: the 600 papers in two layouts, and the frog.
import { TONES, grid } from "../../lib/animals/pixel.js";
import { createPapers, paintPapers } from "../../lib/animals/papers.js";
import { FROG, REST, paintFrog } from "../../lib/animals/frog.js";
import { png } from "../../lib/animals/png.js";
import { MODES, SEASONS, tones } from "../../lib/animals/tones.js";
import palettes from "../../content/palettes.json";

export function getStaticPaths() {
  return ["papers-wide", "papers-narrow", "frog"].flatMap((kind) => SEASONS.flatMap((season) => MODES.map((mode) => ({ params: { still: `${kind}-${season}-${mode}` }, props: { kind, season, mode } }))));
}
export function GET({ props }: any) {
  let g = grid(FROG.w, FROG.h);
  if (props.kind === "frog") paintFrog(REST, g);
  else {
    const s = createPapers(props.kind.slice(7));
    s.light = props.mode === "light";
    g = grid(s.L.w, s.L.h);
    paintPapers(s, g);
  }
  const t: any = tones((palettes as any)[props.season][props.mode], props.season, props.mode);
  return new Response(png(g, TONES.map((n) => t[n])), { headers: { "content-type": "image/png" } });
}
