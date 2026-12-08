// After astro build: fail the build if the output leaks private data or a hidden path.
import { readdirSync, readFileSync } from "node:fs";
import { sweep, sweepPdfText } from "./sweep.mjs";

const site = JSON.parse(readFileSync("src/content/site.json", "utf8"));
const slugs = readdirSync("src/variants").map((f) => JSON.parse(readFileSync(`src/variants/${f}`, "utf8")).slug).filter(Boolean);
const reviewSlug = readdirSync("src/pages/p").map((f) => f.replace(/\.astro$/, ""))[0];
const bad = [...sweep("dist", { email: `${site.email.user}@${site.email.domain}`, slugs, reviewSlug }), ...(await sweepPdfText("dist"))];
if (bad.length) {
  console.error("Leak sweep failed:\n  " + bad.join("\n  "));
  process.exit(1);
}
console.log(`Leak sweep: clean (${slugs.length} hidden variant paths, review page hidden)`);
