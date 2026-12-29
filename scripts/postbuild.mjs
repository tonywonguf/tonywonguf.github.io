// After astro build: fail the build if the output leaks private data or a hidden path.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { sweep, sweepPdfText } from "./sweep.mjs";

// The characters in the two files of Schibsted Grotesk. README.md says how to add one.
const GLYPHS = /[\n -~\u00a0–—‘’“”…·•×°©áéíóúñüöäç]/gu;

const site = JSON.parse(readFileSync("src/content/site.json", "utf8"));
const slugs = readdirSync("src/variants").map((f) => JSON.parse(readFileSync(`src/variants/${f}`, "utf8")).slug).filter(Boolean);
const reviewSlug = readdirSync("src/pages/p").map((f) => f.replace(/\.astro$/, ""))[0];
const bad = [...sweep("dist", { email: `${site.email.user}@${site.email.domain}`, slugs, reviewSlug }), ...(await sweepPdfText("dist"))];
for (const f of readdirSync("dist", { recursive: true }).filter((f) => f.endsWith(".html"))) {
  const text = readFileSync(join("dist", f), "utf8").replace(/<(style|script|svg)[^]*?<\/\1>|<[^>]*>/g, "").replace(/&nbsp;|&#160;/g, " ");
  const other = new Set(text.replace(GLYPHS, ""));
  if (other.size) bad.push(`${f}: the font has no glyph for ${[...other].join(" ")}`);
}
if (bad.length) {
  console.error("Leak sweep failed:\n  " + bad.join("\n  "));
  process.exit(1);
}
console.log(`Leak sweep: clean (${slugs.length} hidden variant paths, review page hidden)`);
