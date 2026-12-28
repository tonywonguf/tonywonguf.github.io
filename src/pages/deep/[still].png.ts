// The pieces of the place behind the page, for each layout and each season set.
import { TONES } from "../../lib/animals/pixel.js";
import { png } from "../../lib/animals/png.js";
import { MODES, SEASONS, tones } from "../../lib/animals/tones.js";
import { IDS, piece } from "../../lib/motion/deep.js";
import palettes from "../../content/palettes.json";

const drawn = new Map();
export function getStaticPaths() {
  return IDS.flatMap((id) => ["wide", "narrow"].flatMap((kind) => SEASONS.flatMap((season) => MODES.map((mode) => ({ params: { still: `${id}-${kind}-${season}-${mode}` }, props: { id, kind, season, mode } })))));
}
export function GET({ props: { id, kind, season, mode } }: any) {
  const key = `${id}-${kind}`;
  if (!drawn.has(key)) drawn.set(key, piece(id, kind));
  const t: any = tones((palettes as any)[season][mode], season, mode);
  return new Response(png(drawn.get(key), TONES.map((n) => t[n])), { headers: { "content-type": "image/png" } });
}
