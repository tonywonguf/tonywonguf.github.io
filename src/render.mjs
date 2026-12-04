import { rank } from "./router.mjs";

// Make the HTML page and llms.txt from the site text and the selected repositories.
// This module does not read files or use the network, so the tests can call it directly.

export const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

const day = (d) =>
  d.toLocaleDateString("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
const slug = (name) => "p-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const linkName = (name) =>
  name === "github" ? "GitHub" : name === "linkedin" ? "LinkedIn" : name;

// The example prompt in the router demo. The build ranks it, so the page shows a result without the script.
export const EXAMPLE = "my tests pass but I am not sure they catch bugs";

const hitRows = (hits) => {
  const top = hits.length ? hits[0].score : 1;
  return hits
    .map(
      (h) =>
        `<li><span>${esc(h.name)}</span><span class="bar" style="--w:${(h.score / top).toFixed(3)}"></span><span class="val">${h.score.toFixed(2)}</span></li>`,
    )
    .join("");
};

const demo = () => `
          <form class="demo" id="router" data-ui role="search" aria-label="Router demo">
            <label for="q">Type a task. The box ranks 16 skills while you type.</label>
            <input id="q" name="q" type="text" value="${esc(EXAMPLE)}" autocomplete="off" spellcheck="false">
            <ol class="hits" id="router-out" aria-live="polite">${hitRows(rank(EXAMPLE))}</ol>
            <p class="small">This is BM25 over 16 skill descriptions, in your browser. The real router adds vector search, a calibrated confidence and 162 skills.</p>
          </form>`;

const facts = (rows) =>
  rows.length
    ? `
          <table class="facts" data-ui>
            <tbody>${rows.map(([k, v]) => `\n              <tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}
            </tbody>
          </table>`
    : "";

const project = (p, repos, i) => {
  const repo = p.repo ? repos.find((r) => r.name === p.repo) : null;
  const link = repo
    ? `<p class="go"><a href="${esc(repo.url)}">Source on GitHub</a></p>`
    : p.source
      ? `<p class="small">${esc(p.source)}</p>`
      : "";
  return `
        <article class="project" id="${slug(p.name)}" aria-labelledby="${slug(p.name)}-t">
          <h3 id="${slug(p.name)}-t">${esc(p.name)}<span>${esc(p.what)}</span></h3>
          <p class="stack">${esc(p.stack)}</p>${p.body.map((t) => `\n          <p>${esc(t)}</p>`).join("")}${facts(p.facts)}${i === 0 ? demo() : ""}${
            p.code
              ? `
          <p class="small">${esc(p.codeNote)}</p>
          <pre><code>${esc(p.code)}</code></pre>`
              : ""
          }
          ${link}
        </article>`;
};

const repoRows = (repos) =>
  repos
    .map(
      (r) => `
            <li><a href="${esc(r.url)}">${esc(r.name)}</a><span class="what">${esc(r.description)}</span><span class="year">${r.pushed.getUTCFullYear()}</span></li>`,
    )
    .join("");

export function renderPage({
  site,
  recent,
  earlier,
  now,
  css,
  fonts,
  app = "app.js",
}) {
  const repos = [...recent, ...earlier];
  const links = Object.entries(site.links).filter(([, url]) => url);
  const title = `${site.name}, ${site.role.toLowerCase()}`;
  const description = `${site.headline} ${site.intro}`;
  const shareImage = new URL("assets/og.png", site.siteUrl).href;
  const shareAlt = `${site.name}. ${site.headline}`;
  const preload = fonts
    .map(
      (f) =>
        `<link rel="preload" href="fonts/${f}" as="font" type="font/woff2" crossorigin>`,
    )
    .join("\n  ");
  const ld = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Person",
    name: site.name,
    url: site.siteUrl,
    jobTitle: site.role,
    alumniOf: { "@type": "CollegeOrUniversity", name: site.university },
    sameAs: [site.links.github, site.links.linkedin].filter(Boolean),
    knowsAbout: site.languages,
  }).replace(/</g, "\\u003c");
  const profileLinks = links
    .map(([n, url]) => `<a href="${esc(url)}" rel="me">${esc(linkName(n))}</a>`)
    .join("\n          ");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${esc(site.siteUrl)}">
  <meta property="og:type" content="profile">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${esc(site.siteUrl)}">
  <meta property="og:image" content="${esc(shareImage)}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${esc(shareAlt)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="theme-color" content="#111110">
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Crect width='16' height='16' fill='%23111110'/%3E%3Crect x='4' y='4' width='8' height='8' fill='%23d8f59a'/%3E%3C/svg%3E">
  <link rel="alternate" type="text/plain" href="llms.txt" title="Text for AI assistants">
  ${preload}
  <style>${css}</style>
  <script type="application/ld+json">${ld}</script>
  <script src="${esc(app)}" defer></script>
</head>
<body>
  <a class="skip" href="#work">Skip to projects</a>
  <header class="bar">
    <a class="home" href="#top">${esc(site.name)}</a>
    <nav aria-label="Sections">
      <a href="#work">Work</a>
      <a href="#about">About</a>
      <a href="${esc(site.resume)}">Resume</a>
    </nav>
  </header>
  <main id="top">
    <section class="hero col" aria-labelledby="name">
      <h1 id="name">${esc(site.name)}<span>${esc(site.headline)}</span></h1>
      <p class="lead">${esc(site.intro)}</p>
      <p class="acts">
        <a class="btn" href="${esc(site.resume)}">Resume (PDF)</a>
        ${profileLinks}
      </p>
      <dl class="proof" data-ui>${(site.proof || []).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
      <canvas class="orb" aria-hidden="true"></canvas>
    </section>

    <div class="stage walk" id="walk" aria-hidden="true"><canvas class="turkey"></canvas><canvas class="ramp"></canvas></div>

    <section class="work" id="work" aria-labelledby="t-work">
      <div class="col">
        <h2 id="t-work">Work</h2>${site.featured.map((p, i) => project(p, repos, i)).join("")}${
          repos.length
            ? `
        <div class="repos">
          <h3>Public repositories</h3>
          <ul class="ledger">${repoRows(repos)}
          </ul>
        </div>`
            : ""
        }
      </div>
      <canvas class="ramp up" aria-hidden="true"></canvas>
    </section>

    <section class="col about" id="about" aria-labelledby="t-about">
      <h2 id="t-about">About</h2>${site.about.map((t) => `\n      <p>${esc(t)}</p>`).join("")}
    </section>

    <section class="col now" id="now" aria-labelledby="t-now">
      <h2 id="t-now">What I work on now</h2>
      <dl>${site.now.map(([k, v]) => `\n        <div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}
      </dl>
    </section>


    <section class="col contact" id="contact" aria-labelledby="t-contact">
      <h2 id="t-contact">Contact</h2>
      <p>The best way to reach me is a message on LinkedIn. My resume has the details of my work.</p>
      <p class="acts">
        <a class="btn" href="${esc(site.links.linkedin)}">Message on LinkedIn</a>
        <a href="${esc(site.resume)}">Resume (PDF)</a>
      </p>
    </section>

  </main>
  <footer class="foot">
    <p>${esc(site.name)}, ${esc(site.role.toLowerCase())}</p>
    <p><a href="${esc(site.links.github)}/${esc(site.githubUser)}.github.io">Source of this page</a> <a href="llms.txt">Plain text version</a></p>
    <p>Built ${day(now)}</p>
  </footer>
</body>
</html>
`;
}

export function renderLlms({ site, recent, earlier, now }) {
  const repos = [...recent, ...earlier];
  const item = (r) =>
    `- [${r.name}](${r.url})${r.description ? `: ${r.description}` : ""}${r.language ? ` (${r.language})` : ""}`;
  const feat = (p) =>
    `### ${p.name}: ${p.what}\n\n${p.stack}\n\n${p.body.join("\n\n")}\n${p.facts.map(([k, v]) => `\n- ${k}: ${v}`).join("")}${p.facts.length ? "\n" : ""}`;
  return `# ${site.name}

> ${site.headline} ${site.intro}

Resume: ${site.siteUrl}${site.resume}

## Profiles

${Object.entries(site.links)
  .filter(([, url]) => url)
  .map(([n, url]) => `- [${linkName(n)}](${url})`)
  .join("\n")}

## Work

${site.featured.map(feat).join("\n")}
${repos.length ? `\n## Public repositories\n\n${repos.map(item).join("\n")}\n` : ""}
## About

${site.about.join("\n\n")}

## What I work on now

${site.now.map(([k, v]) => `- ${k}: ${v}`).join("\n")}

Last build: ${day(now)}. The repository list contains only public GitHub repositories.
`;
}
