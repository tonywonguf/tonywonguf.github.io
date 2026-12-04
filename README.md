# Personal site

This repository makes the personal website of Tony Wong. The site is one static page with a link to a resume in PDF format. The page has these parts: the first screen, the work, about, what I work on now, and contact. The build also writes `llms.txt`, a plain text copy of the page for AI assistants.

## The work section

The work section has two parts:

1. The featured projects come from `featured` in `content/site.json`. Kumodesu is first. Each project has a short text, a table of measured numbers, and a link to its source code when the repository is public. The first project also has the router demo.
2. The list of public repositories comes from the GitHub API.

The router demo is a small copy of the first step of Kumodesu. It uses BM25 to rank 16 skill descriptions while the visitor types. The build ranks one example prompt, so the page shows a result without the script.

## The dither effects

The page has four dithered canvases. A Bayer matrix gives each pixel a fixed threshold.

1. The first screen has a planet with a ring. The light on the planet follows the mouse pointer.
2. A ramp of dither pixels starts and ends the white work field.
3. A pixel-art turkey walks, turns, and pecks on the top ramp. A click scatters its pixels. A spring brings them back.

The planet and ramps use 4 CSS pixels per dither pixel. The turkey uses 2 CSS pixels per sprite pixel on phones and 3 on wider screens. `src/art.mjs` defines the turkey shapes and its fixed palette. `src/stage.js` makes and caches the poses in bands of four rows.

The effects start after load in idle jobs of up to 6 ms. Each loop pauses when its canvas leaves the screen or its tab is hidden. With reduced motion, the canvases show still frames and a click leaves the turkey still.

Run `node perf/turkey-compare.mjs` and open the printed file to compare the original ASCII frame with the new turkey. See [the design notes](DESIGN-turkey.md) for the options considered.

## How the site gets the list of repositories

The build script reads the list of repositories from the GitHub API. The endpoint `/users/tonywonguf/repos` gives only public repositories. The script also examines the `private` and `visibility` fields of each repository. If a repository is not public, the script does not list it and writes its name in a warning.

The script does not list forks, archived repositories, or the names in `projects.exclude`. If `projects.include` is set, the script lists only the repositories in it, and only while GitHub reports them as public.

## Files

| File | Content |
|---|---|
| `content/site.json` | All text of the page |
| `assets/Tony_Wong_Resume.pdf` | The public resume. It has no email address and no phone number. |
| `src/build.mjs` | Gets the repositories and writes `dist/` |
| `src/repos.mjs` | The filter for public repositories |
| `src/render.mjs` | Makes the HTML page and `llms.txt` |
| `src/router.mjs` | BM25 ranking and the 16 skills of the router demo |
| `src/demo.js` | The script of the router demo |
| `src/art.mjs` | The Bayer thresholds, turkey shapes, and palette |
| `src/stage.js` | The dither effects and the turkey stage |
| `src/style.css` | The styles. The build puts them inline in the page. |
| `assets/fonts/` | Schibsted Grotesk, cut to Latin characters (SIL Open Font License) |
| `perf/` | The speed gate, the end-to-end test and the screenshot tools. The site does not use them. |

## Build the site

You must have Node.js 20 or later. The build uses no packages.

1. Run `npm test` to do the tests of the repository filter, the page and the ranking.
2. Run `npm run build` to get the list of repositories from GitHub and write the site to `dist/`.
3. If you have no network connection, run `npm run build:offline`. This command uses `data/repos.json` from the last build.
4. To see the page on your computer, run `npm run preview` and open http://localhost:8000.

## Change the text

All text is in `content/site.json`. Change the text there and build again. Do not put work for an employer, private repositories, an email address, or a phone number in this file. Each fact on the page must come from the resume or from a public repository.

After changing the name or headline, run `node perf/og.mjs` with `rsvg-convert` installed to update `assets/og.png`.

## Change the resume

The resume comes from the LaTeX source of the current resume. Before you copy a new PDF to `assets/`, remove the email address and the phone number from the source, and remove each link to a private repository. Then build the PDF with tectonic. The privacy test checks the built HTML, `llms.txt`, and the resume text for email addresses and US phone numbers.

## Speed budget

Each change must stay in this budget on a simulated phone (Lighthouse, mobile):

- Performance, Accessibility, Best Practices and SEO: 98 or more each.
- Largest Contentful Paint: less than 1.2 s.
- Cumulative Layout Shift: less than 0.02.
- Total Blocking Time: 0 ms.
- First load: less than 100 KB.

`perf/README.md` tells how to measure the budget.

These rules keep the page in the budget:

- The page has one HTML file with the styles inline. Gzipped, it must stay under 14 KB, so that it fits in the first TCP window. A test makes sure of this.
- The build puts all scripts in one file, about 9 KB gzipped. The name of the file has a hash of its content (for example `app.b761d79417.js`), so a browser never uses an old cached script with a new page. The page loads it with `defer`, so the script does not stop the first paint.
- The effects use canvases, not images, so they cannot be the largest paint. CSS gives each canvas its size, so a late draw does not move the layout.
- The fonts use `font-display: optional`. If a font is late, the browser keeps the system font and the text does not move.
- The page has no images. The measured numbers are in HTML tables.

## Publish

The workflow `.github/workflows/pages.yml` does the tests, builds the site, and publishes `dist/` to GitHub Pages. It operates on each push to `main` and one time each day. The daily build adds new public repositories to the site.
