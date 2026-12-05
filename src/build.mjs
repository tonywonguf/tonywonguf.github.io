// Build the site into dist/.
// Usage: node src/build.mjs [--offline]
// --offline uses data/repos.json from the last build and does not call GitHub.
// --data FILE (with --offline) uses FILE instead of data/repos.json.
// --no-include ignores the include list of content/site.json. Only test builds use it.

import { readFile, writeFile, mkdir, cp, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { selectRepos } from "./repos.mjs";
import { renderPage, renderLlms } from "./render.mjs";

const root = new URL("..", import.meta.url);
const path = (p) => new URL(p, root);
const offline = process.argv.includes("--offline");

const site = JSON.parse(await readFile(path("content/site.json"), "utf8"));

async function fetchRepos(user) {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "personal-site-build",
  };
  if (process.env.GITHUB_TOKEN)
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  // This endpoint gives only public repositories. selectRepos examines the visibility again.
  const url = `https://api.github.com/users/${user}/repos?type=owner&per_page=100&sort=pushed`;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`GitHub API returned ${res.status} for ${url}`);
  return res.json();
}

let repos;
if (offline) {
  const at = process.argv.indexOf("--data");
  const file = at > 0 ? process.argv[at + 1] : path("data/repos.json");
  repos = JSON.parse(await readFile(file, "utf8"));
} else {
  repos = await fetchRepos(site.githubUser);
  await mkdir(path("data"), { recursive: true });
  const keep = [
    "name",
    "private",
    "visibility",
    "fork",
    "archived",
    "html_url",
    "homepage",
    "description",
    "language",
    "pushed_at",
  ];
  const slim = repos.map((r) => Object.fromEntries(keep.map((k) => [k, r[k]])));
  await writeFile(
    path("data/repos.json"),
    JSON.stringify(slim, null, 2) + "\n",
  );
}

const now = new Date();
const { recent, earlier, refused } = selectRepos(
  repos,
  process.argv.includes("--no-include") ? { ...site.projects, include: undefined } : site.projects,
  now,
);
if (refused.length)
  console.warn(
    `Not listed, because GitHub does not report them as public: ${refused.join(", ")}`,
  );

// Remove comments and extra white space from the CSS before it goes inline.
const minifyCss = (s) =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*([{}:;,>])\s*/g, "$1")
    .replace(/;}/g, "}")
    .trim();
// Remove the comment lines and the indent from the agent script.
const minifyJs = (s) =>
  s
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("//"))
    .join("\n");

const fonts = ["schibsted-grotesk-400.woff2", "schibsted-grotesk-700.woff2"];
// The Spectre background (src/spectre). The renderer and the worker loop go to their own
// script file: it runs as a classic worker, and as a page script only when the browser
// cannot run it in a worker. The page script gets the mount code and the file name.
const strip = (s) =>
  s.replace(/^import [\s\S]*?from "[^"]+";\n/gm, "").replace(/^export /gm, "");
const spectreFile = (f) => readFile(path(`src/spectre/${f}`), "utf8");
const spectreWorker = minifyJs(
  [
    "(() => {",
    strip(await spectreFile("spectre.mjs")),
    strip(await spectreFile("gl.mjs")),
    'if (typeof WorkerGlobalScope !== "undefined" && self instanceof WorkerGlobalScope) {',
    strip(await spectreFile("worker.mjs")),
    "} else self.SpectreCore = { create2D, createHost, cull, EDGE };",
    "})();",
  ].join("\n"),
);
const spectreName = `spectre.${createHash("sha256").update(spectreWorker).digest("hex").slice(0, 10)}.js`;
const input = {
  site,
  recent,
  earlier,
  now,
  css: minifyCss(await readFile(path("src/style.css"), "utf8")),
  // The art and the router (without "export"), the demo and the stage go to one script.
  // The page loads it with defer, so it does not block the first paint.
  script: minifyJs(
    [
      (await readFile(path("src/art.mjs"), "utf8")).replace(/^export /gm, ""),
      (await readFile(path("src/router.mjs"), "utf8")).replace(/^export /gm, ""),
      await readFile(path("src/demo.js"), "utf8"),
      await readFile(path("src/stage.js"), "utf8"),
      `const SPECTRE_WORKER = ${JSON.stringify(spectreName)};`,
      `const spectreMount = (() => {\n${strip(await spectreFile("bg.mjs"))}\nreturn mount;\n})();`,
      await spectreFile("start.js"),
    ].join("\n"),
  ),
  fonts,
};
// The name of the script has a hash of its content. A browser then never uses an old cached
// script with a new page (GitHub Pages lets browsers cache a file for 10 minutes).
input.app = `app.${createHash("sha256").update(input.script).digest("hex").slice(0, 10)}.js`;

await rm(path("dist"), { recursive: true, force: true });
await mkdir(path("dist/fonts"), { recursive: true });
await writeFile(path("dist/index.html"), renderPage(input));
await writeFile(path("dist/llms.txt"), renderLlms(input));
await writeFile(path(`dist/${input.app}`), input.script);
await writeFile(path(`dist/${spectreName}`), spectreWorker);
for (const f of [...fonts, "OFL.txt"])
  await cp(path(`assets/fonts/${f}`), path(`dist/fonts/${f}`));
await cp(path(`assets/${site.resume}`), path(`dist/${site.resume}`));
console.log(
  `Built dist/index.html: ${recent.length} recent, ${earlier.length} earlier, ${refused.length} not listed.`,
);
