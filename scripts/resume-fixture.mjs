// Serves the site with a made-up resume, for the browser tests of the resume window. The site can
// have no resume, and its window must still be right for the next one.
// The build runs in a scratch copy, so nothing of the sample gets into dist/ or into this folder.
// Usage: node scripts/resume-fixture.mjs [--port 4322]
import { execFileSync, spawn } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { scratchCopy } from "./mutate.mjs";

const { values } = parseArgs({ options: { port: { type: "string", default: "4322" } } });
const dir = mkdtempSync(join(tmpdir(), "resume-fixture-"));
process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(130));

scratchCopy(dir);
rmSync(join(dir, "public/resume"), { recursive: true });
cpSync("test/fixtures/resume", join(dir, "public/resume"), { recursive: true });
for (const f of readdirSync(join(dir, "src/variants"))) {
  const path = join(dir, "src/variants", f);
  writeFileSync(path, JSON.stringify({ ...JSON.parse(readFileSync(path, "utf8")), resume: "sample" }));
}

const astro = "node_modules/astro/bin/astro.mjs";
const run = { cwd: dir, stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, SITE_OFFLINE: "1" } };
execFileSync(process.execPath, ["scripts/floor-data.mjs"], run);
execFileSync(process.execPath, [astro, "build"], run);
// Without --ignore-lock the server can go to the background, and then its folder goes away.
const server = spawn(process.execPath, [astro, "preview", "--port", values.port, "--host", "127.0.0.1", "--ignore-lock"], run);
process.on("exit", () => server.kill());
server.on("exit", (code) => process.exit(code ?? 1));
