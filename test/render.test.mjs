import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { selectRepos } from "../src/repos.mjs";
import { renderPage, renderLlms } from "../src/render.mjs";

const now = new Date("2026-11-22T00:00:00Z");
const site = JSON.parse(
  await readFile(new URL("../content/site.json", import.meta.url), "utf8"),
);
// These tests check the page, not the include list (repos.test.mjs checks it),
// so they use the real settings without the include list.
const { include: _include, ...render } = site.projects;
const repo = (name, extra = {}) => ({
  name,
  private: false,
  visibility: "public",
  fork: false,
  archived: false,
  html_url: `https://github.com/tonywonguf/${name}`,
  homepage: null,
  description: "d",
  language: "Rust",
  pushed_at: "2026-11-20T00:00:00Z",
  ...extra,
});
const fonts = ["schibsted-grotesk-400.woff2", "schibsted-grotesk-700.woff2"];

function build(repos) {
  const { recent, earlier } = selectRepos(repos, render, now);
  const input = { site, recent, earlier, now, css: "", script: "", fonts };
  return { html: renderPage(input), llms: renderLlms(input) };
}

test("the page and llms.txt do not contain a private or internal repo", () => {
  const { html, llms } = build([
    repo("open-tool"),
    repo("secret-tool", { private: true, visibility: "private" }),
    repo("inner-tool", { visibility: "internal" }),
  ]);
  for (const out of [html, llms]) {
    assert.match(out, /open-tool/);
    assert.doesNotMatch(out, /secret-tool/);
    assert.doesNotMatch(out, /inner-tool/);
  }
});

test("repository text is escaped", () => {
  const { html } = build([
    repo("x", { description: '<img src=x onerror="alert(1)">' }),
  ]);
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /&lt;img src=x/);
  assert.match(build([repo("x", { description: "a > b" })]).html, /a &gt; b/);
});

test("text in the JSON-LD block cannot close the script tag", () => {
  const html = renderPage({
    site: { ...site, name: "</script><b>x" },
    recent: [],
    earlier: [],
    now,
    css: "",
    fonts,
  });
  const ld = html.match(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
  )[1];
  assert.doesNotMatch(ld, /</);
  assert.equal(JSON.parse(ld).name, "</script><b>x");
});

test("the page has the parts that the speed budget and search engines need", () => {
  const { html } = build([repo("a")]);
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<meta name="description" content="[^"]+">/);
  assert.match(
    html,
    /<link rel="canonical" href="https:\/\/tonywonguf.github.io\/">/,
  );
  assert.equal((html.match(/rel="preload"/g) || []).length, fonts.length);
  // One small deferred script, and no stylesheet request: the styles are inline.
  assert.equal((html.match(/<script src=/g) || []).length, 1);
  assert.match(html, /<script src="app.js" defer><\/script>/);
  assert.doesNotMatch(html, /<link rel="stylesheet"/);
});

test("the hero shows the name, role, headline and profile links", () => {
  const { html, llms } = build([repo("a")]);
  const hero = html.match(/<section class="hero"[\s\S]*?<\/section>/)[0];
  assert.ok(hero.includes(`<h1 id="name">${site.name}</h1>`));
  assert.ok(hero.includes(`<p class="role">${site.role}</p>`));
  assert.ok(hero.includes(`<p class="lead">${site.headline}</p>`));
  assert.ok(hero.includes(`<p class="intro">${site.intro}</p>`));
  assert.ok(hero.includes(`<a class="primary" href="${site.resume}">Résumé <span>(PDF)</span></a>`));
  assert.ok(hero.includes(`<a href="${site.links.github}" rel="me">GitHub</a>`));
  assert.ok(hero.includes(`<a href="${site.links.linkedin}" rel="me">LinkedIn</a>`));
  assert.match(llms, /Resume: https:\/\/tonywonguf.github.io\/Tony_Wong_Resume.pdf/);
});

test("Kumodesu is the first project, then Miltoast, then saola", () => {
  const { html, llms } = build([repo("saola")]);
  const order = [
    ...html.matchAll(/<article class="project" id="(p-[a-z]+)"/g),
  ].map((m) => m[1]);
  assert.deepEqual(order, ["p-kumodesu", "p-miltoast", "p-saola"]);
  assert.match(llms, /### Kumodesu: A skill router for Claude Code/);
  assert.match(llms, /- Same test with Claude Opus: 98%/);
});

test("a featured project links its repo only when GitHub lists it as public", () => {
  const withRepo = build([repo("saola")]).html;
  assert.match(
    withRepo,
    /href="https:\/\/github.com\/tonywonguf\/saola">Source code on GitHub/,
  );
  const without = build([repo("other")]).html;
  assert.doesNotMatch(without, /Source code on GitHub/);
  // Private projects never get a repo link.
  assert.doesNotMatch(withRepo, /github.com\/tonywonguf\/(kumodesu|miltoast)/i);
  assert.equal(
    (withRepo.match(/Source code not public yet\./g) || []).length,
    2,
  );
});

test("every featured project has a named table with its stack and facts", () => {
  const { html } = build([repo("saola")]);
  const articles = [...html.matchAll(/<article class="project"[\s\S]*?<\/article>/g)];
  assert.equal(articles.length, site.featured.length);
  for (const [index, [article]] of articles.entries()) {
    const project = site.featured[index];
    const table = article.match(/<table class="facts"[^>]*>[\s\S]*?<\/table>/)?.[0];
    assert.ok(table, project.name);
    assert.ok(table.includes(`aria-label="${project.name} facts"`));
    const rows = [...table.matchAll(/<tr><th scope="row">([^<]+)<\/th><td>([^<]+)<\/td><\/tr>/g)];
    assert.deepEqual(rows.map(([, label, value]) => [label, value]), [
      ["Stack", project.stack],
      ...project.facts,
    ]);
  }
  assert.match(html, /<pre><code>brew install tonywonguf\/saola\/saola<\/code><\/pre>/);
});

test("the HTML has readable content and links before any script runs", () => {
  const { html } = build([repo("saola")]);
  const body = html.split("<body>")[1].replace(/<script\b[\s\S]*?<\/script>/g, "");
  for (const project of site.featured) {
    assert.ok(body.includes(project.what));
    for (const paragraph of project.body) assert.ok(body.includes(paragraph));
  }
  for (const paragraph of site.about) assert.ok(body.includes(paragraph));
  for (const [term, detail] of site.now) {
    assert.ok(body.includes(`<dt>${term}</dt><dd>${detail}</dd>`));
  }
  assert.match(body, /id="repos"[\s\S]*?<h3[^>]*>Public repositories<\/h3>[\s\S]*?<ul class="ledger">/);
  assert.match(body, /id="contact"[\s\S]*?<h2[^>]*>Contact<\/h2>[\s\S]*?>GitHub<\/a>[\s\S]*?>LinkedIn<\/a>/);
});

test("the page has none of the slop patterns that the redesign removed", () => {
  const { html } = build([repo("a"), repo("b"), repo("c")]);
  const text = html.replace(/<style>[\s\S]*?<\/style>/, "");
  assert.doesNotMatch(text, /—/, "em-dash");
  assert.doesNotMatch(text, /whoami|class="shell"/, "fake terminal");
  assert.doesNotMatch(text, /N&#186;|\b0\d \/ 0\d\b/, "index numbering");
  assert.doesNotMatch(text, /<em>/, "accent word");
  assert.doesNotMatch(text, /[\u{1F300}-\u{1FAFF}]/u, "emoji");
  assert.doesNotMatch(
    text,
    /seamless|leverag|cutting-edge|passionate|innovative|robust/i,
    "buzzwords",
  );
});

test("the page has no email address and no phone number", () => {
  const { html, llms } = build([repo("a")]);
  for (const out of [html, llms]) {
    assert.doesNotMatch(out, /[a-z0-9._-]+@[a-z0-9-]+\.[a-z]{2,}/i);
    assert.doesNotMatch(out, /\(?\d{3}\)?[ .-]\d{3}-\d{4}/);
    assert.doesNotMatch(out, /mailto:|tel:/);
  }
});

test("the built page is under the first-load budget", async (t) => {
  const dist = new URL("../dist/", import.meta.url);
  let html;
  try {
    html = await readFile(new URL("index.html", dist));
  } catch {
    t.skip("dist/ is not built");
    return;
  }
  let bytes = gzipSync(html).length;
  // The page must fit in the first TCP window, so the first paint needs one round trip.
  assert.ok(bytes < 14 * 1024, `the gzipped page is ${bytes} bytes`);
  // The script name has a hash of its content, so a browser never runs an old cached script.
  const app = String(html).match(
    /<script src="(app\.[0-9a-f]{10}\.js)" defer>/,
  );
  assert.ok(app, "the built page loads a script with a hashed name");
  const script = await readFile(new URL(app[1], dist));
  const hash = createHash("sha256").update(script).digest("hex").slice(0, 10);
  assert.equal(app[1], `app.${hash}.js`);
  bytes += gzipSync(script).length;
  for (const f of fonts)
    bytes += (await stat(new URL(`fonts/${f}`, dist))).size;
  for (const f of ["matrix.png", "bars.png", "graph.png", "wave.png"])
    bytes += (await stat(new URL(`assets/${f}`, dist))).size;
  assert.ok(bytes < 100 * 1024, `first load is ${bytes} bytes`);
});

test("with the real settings, the site lists only the public saola repos", () => {
  const names = [
    "saola",
    "miltoast",
    "saola-mac",
    "homebrew-saola",
    "kumodesu",
    "handy-type",
    "NextAnime",
    "griffin_game",
    "meetily",
  ];
  const { recent, earlier } = selectRepos(
    names.map((n) => repo(n)),
    site.projects,
    now,
  );
  assert.deepEqual([...recent, ...earlier].map((r) => r.name).sort(), [
    "homebrew-saola",
    "saola",
    "saola-mac",
  ]);
});

test("the ledger has one row for each listed repo, and none when there is no repo", () => {
  const three = build([repo("a"), repo("b"), repo("c")]).html;
  assert.equal(
    (
      three.match(/<li><a href="https:\/\/github.com\/tonywonguf\/[abc]">/g) ||
      []
    ).length,
    3,
  );
  assert.match(three, /<span class="year">2026<\/span>/);
  assert.doesNotMatch(build([]).html, /class="ledger"/);
});
