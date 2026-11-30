// The page and llms.txt must match the reviewed copies in test/fixtures.
// After a change that you reviewed in the browser, write new copies with:
//   UPDATE_SNAPSHOT=1 npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { selectRepos } from "../src/repos.mjs";
import { renderPage, renderLlms } from "../src/render.mjs";

const site = JSON.parse(
  await readFile(new URL("../content/site.json", import.meta.url), "utf8"),
);
const now = new Date("2026-11-29T00:00:00Z");
const repo = (name, pushed, extra = {}) => ({
  name,
  private: false,
  visibility: "public",
  fork: false,
  archived: false,
  html_url: `https://github.com/tonywonguf/${name}`,
  homepage: null,
  description: `About ${name}`,
  language: "Rust",
  pushed_at: pushed,
  ...extra,
});
// saola and saola-mac are recent; homebrew-saola is older than projects.recentDays.
const repos = [
  repo("saola", "2026-11-23T04:40:42Z"),
  repo("saola-mac", "2026-11-23T05:25:10Z"),
  repo("homebrew-saola", "2010-01-02T00:00:00Z", { language: "Ruby" }),
];
const { recent, earlier } = selectRepos(repos, site.projects, now);
const input = {
  site,
  recent,
  earlier,
  now,
  css: "/* css */",
  fonts: ["schibsted-grotesk-400.woff2", "schibsted-grotesk-700.woff2"],
};

for (const [name, out] of [
  ["page.html", renderPage(input)],
  ["llms.txt", renderLlms(input)],
]) {
  test(`${name} matches the reviewed copy`, async () => {
    const file = new URL(`fixtures/${name}`, import.meta.url);
    if (process.env.UPDATE_SNAPSHOT) await writeFile(file, out);
    assert.equal(out, await readFile(file, "utf8"));
  });
}

test("the snapshot input has one older repo, so the ledger shows recent and earlier repos", () => {
  assert.deepEqual(
    recent.map((r) => r.name),
    ["saola-mac", "saola"],
  );
  assert.deepEqual(
    earlier.map((r) => r.name),
    ["homebrew-saola"],
  );
  const html = renderPage(input);
  assert.match(
    html,
    /tonywonguf\/homebrew-saola">homebrew-saola<\/a><span class="what">About homebrew-saola<\/span><span class="year">2010<\/span>/,
  );
  assert.match(
    renderLlms(input),
    /- \[homebrew-saola\]\(https:\/\/github.com\/tonywonguf\/homebrew-saola\): About homebrew-saola \(Ruby\)/,
  );
});
