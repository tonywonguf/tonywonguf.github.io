// The parts of the page that the November 2026 feedback changed:
// no AI section, a hashed script name, and the dither canvases.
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

test("the dither parts are canvases that screen readers skip", () => {
  const html = renderPage(input);
  const hero = html.match(/<section class="hero[\s\S]*?<\/section>/)[0];
  assert.match(hero, /<canvas class="orb" aria-hidden="true"><\/canvas>/);
  // The turkey stage is between the hero and the work field, and its ramp touches the field.
  assert.match(
    html,
    /<\/section>\s*<div class="stage walk" id="walk" aria-hidden="true"><canvas class="turkey"><\/canvas><canvas class="ramp"><\/canvas><\/div>\s*<section class="work"/,
  );
  // The work field ends with a ramp back to the dark ground.
  assert.match(
    html,
    /<canvas class="ramp up" aria-hidden="true"><\/canvas>\s*<\/section>/,
  );
  // A late image would count as the largest paint.
  assert.doesNotMatch(html, /<img /);
});

test("the CSS gives each canvas a fixed size, so a late draw does not move the layout", async () => {
  const css = await readFile(
    new URL("../src/style.css", import.meta.url),
    "utf8",
  );
  assert.match(
    css,
    /\.walk \{[^}]*height: calc\(64px \* var\(--turkey-pixel\) \+ 5rem \+ 24px\)/,
  );
  assert.match(css, /\.orb \{[^}]*height: 100%/);
  assert.match(css, /\.turkey \{\s*image-rendering: pixelated/);
  assert.match(css, /\.walk \{[^}]*--turkey-pixel: 3/);
  assert.match(css, /@media \(max-width: 40rem\) \{\s*\.walk \{[^}]*--turkey-pixel: 2/);
  // The full-width canvases must not make the page scroll sideways.
  assert.match(css, /html \{\s*overflow-x: clip;/);
});
