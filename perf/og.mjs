import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { esc } from "../src/render.mjs";

const site = JSON.parse(await readFile(new URL("../content/site.json", import.meta.url), "utf8"));
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#111"/>
  <rect x="96" y="202" width="56" height="8" fill="#d8f59a"/>
  <g font-family="sans-serif">
    <text x="90" y="336" font-size="110" font-weight="700" fill="#f5f5f2">${esc(site.name)}</text>
    <text x="96" y="410" font-size="38" fill="#d8f59a">${esc(site.headline)}</text>
  </g>
</svg>`;

const temp = await mkdtemp(join(tmpdir(), "site-og-"));
try {
  const source = join(temp, "og.svg");
  const png = fileURLToPath(new URL("../assets/og.png", import.meta.url));
  await writeFile(source, svg);
  execFileSync("rsvg-convert", [source, "-o", png], { stdio: "inherit" });
} finally {
  await rm(temp, { recursive: true, force: true });
}
