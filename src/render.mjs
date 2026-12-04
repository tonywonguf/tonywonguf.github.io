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

const paragraphs = (items) => items.map((text) => `<p>${esc(text)}</p>`).join("\n");

const hero = (site, profileLinks) => `
    <section class="hero" aria-labelledby="name">
      <div class="wrap hero-inner">
        <div class="identity">
          <h1 id="name">${esc(site.name)}</h1>
          <p class="role">${esc(site.role)}</p>
        </div>
        <div class="hero-copy">
          <p class="lead">${esc(site.headline)}</p>
          <p class="intro">${esc(site.intro)}</p>
          <div class="actions">
            <a class="primary" href="${esc(site.resume)}">Résumé <span>(PDF)</span></a>
            ${profileLinks}
          </div>
        </div>
        <div class="matrix artwork">
          <img src="assets/matrix.png" alt="" width="650" height="480">
          <canvas aria-hidden="true" width="650" height="480"></canvas>
        </div>
      </div>
    </section>`;

const facts = (project) => `
              <table class="facts" aria-label="${esc(project.name)} facts">
                <tbody>${[["Stack", project.stack], ...project.facts].map(([label, value]) => `
                  <tr><th scope="row">${esc(label)}</th><td>${esc(value)}</td></tr>`).join("")}
                </tbody>
              </table>`;

const projectSource = (project, repos) => {
  const repo = project.repo ? repos.find((r) => r.name === project.repo) : null;
  const source = repo
    ? `<a href="${esc(repo.url)}">Source code on GitHub</a>`
    : project.source
      ? `<p>${esc(project.source)}</p>`
      : "";
  const install = project.code
    ? `<p>${esc(project.codeNote)}</p><pre><code>${esc(project.code)}</code></pre>`
    : "";
  return source || install ? `<div class="source">${source}${install}</div>` : "";
};

const project = (project, repos) => {
  const id = slug(project.name);
  return `
          <article class="project" id="${id}" aria-labelledby="${id}-t">
            <h3 id="${id}-t">${esc(project.name)}</h3>
            <p class="description">${esc(project.what)}</p>
            <div class="project-details">
              <div class="project-prose">${paragraphs(project.body)}</div>
              <div class="project-facts">${facts(project)}
                ${projectSource(project, repos)}
              </div>
            </div>
          </article>`;
};

const plate = () => `
        <figure class="plate artwork" aria-hidden="true">
          <div class="plate-stills">${["bars", "graph", "wave"].map((image) => `
            <img src="assets/${image}.png" alt="" width="460" height="450" loading="lazy">`).join("")}
          </div>
          <canvas class="gpu" aria-hidden="true" width="460" height="450" hidden></canvas>
          <canvas class="cpu" aria-hidden="true" width="460" height="450" hidden></canvas>
        </figure>`;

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
  <meta name="theme-color" content="#141914">
  <link rel="icon" href="data:,">
  <link rel="alternate" type="text/plain" href="llms.txt" title="Text for AI assistants">
  ${preload}
  <style>${css}</style>
  <script type="application/ld+json">${ld}</script>
  <script src="${esc(app)}" defer></script>
</head>
<body>
  <a class="skip" href="#main">Skip to content</a>
  <header class="mast">
    <nav class="wrap" aria-label="Main">
      <a href="#work">Work</a>
      <a href="#about">About</a>
      <a href="#contact">Contact</a>
    </nav>
  </header>
  <main id="main" tabindex="-1">${hero(site, profileLinks)}

    <section class="work wrap" id="work" aria-labelledby="work-title">
      <header><h2 id="work-title">Work</h2></header>
      <div class="signal-work">${plate()}
        <div class="signal-articles">${site.featured.map((item) => project(item, repos)).join("")}
        </div>
      </div>${repos.length ? `
      <section class="repos" id="repos" aria-labelledby="repos-title">
        <h3 id="repos-title">Public repositories</h3>
        <ul class="ledger">${repoRows(repos)}
        </ul>
      </section>` : ""}
    </section>

    <div class="rift" aria-hidden="true"><canvas aria-hidden="true" width="1200" height="116"></canvas></div>
    <section class="section about" id="about" aria-labelledby="about-title">
      <div class="wrap section-inner">
        <h2 id="about-title">About</h2>
        <div class="reading">${paragraphs(site.about)}</div>
      </div>
    </section>

    <section class="section now" id="now" aria-labelledby="now-title">
      <div class="wrap section-inner">
        <h2 id="now-title">What I work on now</h2>
        <dl>${site.now.map(([term, detail]) => `
          <div><dt>${esc(term)}</dt><dd>${esc(detail)}</dd></div>`).join("")}
        </dl>
      </div>
    </section>
  </main>
  <footer class="section contact" id="contact" aria-labelledby="contact-title">
    <div class="wrap section-inner">
      <h2 id="contact-title">Contact</h2>
      <div class="actions">${profileLinks}</div>
    </div>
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
