import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { renderPage, renderLlms } from "../src/render.mjs";

const site = JSON.parse(
  await readFile(new URL("../content/site.json", import.meta.url), "utf8"),
);
const now = new Date("2026-11-29T00:00:00Z");
const fonts = ["schibsted-grotesk-400.woff2"];
const input = { site, recent: [], earlier: [], now, css: "", fonts };

test("the head has an absolute canonical URL and large social card metadata", () => {
  const head = renderPage(input).split("</head>")[0];
  assert.ok(head.includes('<link rel="canonical" href="https://tonywonguf.github.io/">'));
  for (const [property, content] of Object.entries({
    "og:url": "https://tonywonguf.github.io/",
    "og:image": "https://tonywonguf.github.io/assets/og.png",
    "og:image:width": "1200",
    "og:image:height": "630",
    "og:image:alt": `${site.name}. ${site.headline}`,
  })) assert.ok(head.includes(`<meta property="${property}" content="${content}">`), property);
  for (const [name, content] of Object.entries({
    "twitter:card": "summary_large_image",
    "twitter:title": `${site.name}, ${site.role.toLowerCase()}`,
    "twitter:description": `${site.headline} ${site.intro}`,
  })) assert.ok(head.includes(`<meta name="${name}" content="${content}">`), name);
});

test("the head has one Person JSON-LD record with public profile details", () => {
  const records = [...renderPage(input).matchAll(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
  )];
  assert.equal(records.length, 1);
  const person = JSON.parse(records[0][1]);
  assert.deepEqual(person, {
    "@context": "https://schema.org",
    "@type": "Person",
    name: site.name,
    url: site.siteUrl,
    jobTitle: site.role,
    alumniOf: { "@type": "CollegeOrUniversity", name: "University of Florida" },
    sameAs: [site.links.github, site.links.linkedin],
    knowsAbout: ["Go", "C", "C++", "Rust", "Python"],
  });
  assert.doesNotMatch(JSON.stringify(person), /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i);
});

test("the page loads the script by the name that the build gives", () => {
  const html = renderPage({ ...input, app: "app.0123abcdef.js" });
  assert.match(html, /<script src="app.0123abcdef.js" defer><\/script>/);
  assert.doesNotMatch(html, /src="app.js"/);
  // Without a name, the page uses app.js (the tests and the preview use it).
  assert.match(renderPage(input), /<script src="app.js" defer><\/script>/);
});

test("the page has no section about AI", () => {
  assert.doesNotMatch(renderPage(input), /id="ai"|How I use AI/);
  assert.doesNotMatch(renderLlms(input), /How I use AI/);
  assert.equal(site.ai, undefined);
});

test("Signal supplies decorative stills and reserves space for the artwork", () => {
  const html = renderPage(input);
  assert.match(html, /<img src="assets\/matrix.png" alt="" width="650" height="480">/);
  for (const image of ["bars", "graph", "wave"]) {
    assert.ok(html.includes(`<img src="assets/${image}.png" alt="" width="460" height="450" loading="lazy">`));
  }
  const canvases = html.match(/<canvas[^>]*>/g);
  assert.equal(canvases.length, 4);
  assert.ok(canvases.every((canvas) => canvas.includes('aria-hidden="true"')));
});

test("the shipped CSS starts with the Hallmark stamp and honors reduced motion", async () => {
  const css = await readFile(new URL("../src/style.css", import.meta.url), "utf8");
  const html = await readFile(new URL("../dist/index.html", import.meta.url), "utf8");
  assert.match(css, /^\/\* hallmark: direction signal /);
  assert.match(css, /html, body \{ overflow-x: clip; \}/);
  assert.match(css, /\.matrix \{[^}]*aspect-ratio:/);
  assert.match(css, /\.plate \{[^}]*aspect-ratio:/);
  const inline = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  assert.equal(inline.split("\n")[0], css.split("\n")[0]);
  const reduced = inline.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[^}]*\{([^}]+)\}/)?.[1];
  assert.match(reduced, /animation:\s*none\s*!important/);
  assert.match(reduced, /transition:\s*none\s*!important/);
});
