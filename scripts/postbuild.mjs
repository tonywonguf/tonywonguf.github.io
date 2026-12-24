// After astro build: add the CSP to each page, then fail the build if the output leaks private data or a hidden path.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { files, sweep, sweepPdfText } from "./sweep.mjs";
import { withCsp } from "../src/lib/csp.js";

const site = JSON.parse(readFileSync("src/content/site.json", "utf8"));
const slugs = readdirSync("src/variants").map((f) => JSON.parse(readFileSync(`src/variants/${f}`, "utf8")).slug).filter(Boolean);
const reviewSlug = readdirSync("src/pages/p").map((f) => f.replace(/\.astro$/, ""))[0];
const pages = files("dist").filter((f) => f.endsWith(".html"));
for (const f of pages) writeFileSync(f, withCsp(readFileSync(f, "utf8"), site.analytics.goatcounter));
console.log(`CSP: added to ${pages.length} pages`);
const bad = [...sweep("dist", { email: `${site.email.user}@${site.email.domain}`, slugs, reviewSlug }), ...(await sweepPdfText("dist"))];
if (bad.length) {
  console.error("Leak sweep failed:\n  " + bad.join("\n  "));
  process.exit(1);
}
console.log(`Leak sweep: clean (${slugs.length} hidden variant paths, review page hidden)`);
