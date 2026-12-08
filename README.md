# Personal site

This repository makes the personal website of Tony Wong. It is a static Astro site on GitHub Pages.

The page has these parts: the first screen, the selected work, more work from GitHub, about (with a slot for the koi pond), and contact. Behind the page, an engine plays snake on Spectre tiles (an aperiodic monotile). An 8x8 Bayer dither draws the tiles.

## Commands

| Command | What it does |
|---|---|
| `npm ci` | Installs the packages. |
| `npm run dev` | Starts the development server. |
| `npm test` | Runs the component tests (vitest, `test/unit/`). |
| `npm run build` | Writes `dist/`. The build gets the public repositories from the GitHub API, then runs the leak sweep. |
| `npm run build:offline` | Builds with the saved list of repositories (`data/repos.json`). Use it with no network. |
| `npm run preview` | Serves `dist/` at http://127.0.0.1:4321/. Stop it with `npx astro preview stop`. |
| `npm run e2e` | Runs the Playwright tests on the preview server. |
| `npm run resume -- --tex FILE --id ID --role ROLE --date YYYY-MM-DD` | Builds one resume PDF. See "Resumes". |

Add `?gl=1` to a page address to make the animated field start on a computer with no GPU. Without it, such a computer shows a still frame.

## Layers of the page

1. Back layer: the snake field (`src/scripts/field.js`). Raw WebGL2 draws the tiles into an id texture. A second pass applies the Bayer dither. The tile geometry is made in a worker (`src/scripts/field-worker.js`) from `public/field.json`. The script `scripts/field-data.mjs` writes this file before each build.
2. Middle layer: the work cards (`src/scripts/cards.js`). One three.js renderer draws each card. The card tilts and lifts toward the pointer. On a phone the cards stay flat.
3. Front layer: the text.

With reduced motion, or with software WebGL, the field is one still frame that the CPU makes (`src/lib/stillframe.js`). The cards then show a 2D dot picture (`src/scripts/cards-still.js`).

The snake engine is in `src/lib/snake.js`. The snake can never die: before each move, the engine makes sure that the head can still get to the tail. If eating would break this rule, the snake moves on and does not grow. At its maximum length, the snake gets shorter again.

## Add a work item

1. Add one file to `src/content/work/`, for example `src/content/work/NAME.json`. Copy the fields of an existing file: `id`, `title`, `summary`, `visual` (`bars`, `network` or `wave`), `visualData`, `proof` (`value`, `label`, `source`), `stack`, `case` (`problem`, `build`, `proof`) and `repo`.
2. Add the `id` to the `work` list of each variant that must show it.
3. Run `npm test`. The content tests check the fields.

## Add a role variant

A role variant is a copy of the page with its own hero line, About text, work order and resume. It is not secret, but it is not linked. Each variant page has `noindex`, and it is not in the sitemap or in `robots.txt`.

1. Copy `src/variants/backend.json` to `src/variants/NAME.json`.
2. Set `id` and `role`. Set `slug` to 6 to 16 random lower-case letters or digits. The page address is `/r/SLUG/`.
3. Set `resume` to an `id` from `public/resume/manifest.json`, and set `work`, `hero` and `about`.
4. Run `npm test`, then `npm run build`. The build fails if a variant is not correct or if a hidden address is in the sitemap, in `robots.txt` or on the main page.

Only one variant has the `id` "main". It has no slug, and it is the page at `/`.

## Resumes

`scripts/resume.mjs` builds a resume PDF from a LaTeX file with tectonic. It removes phone numbers from the source and stops if one is left. It sets the PDF title, author, subject and keywords. It writes `public/resume/TonyWong_Resume-ID.pdf` and adds the version to `public/resume/manifest.json`. The resume window on the page has "Open in new tab" and "Download". The download file name is `TonyWong_Resume.pdf`.

## Seasons and light or dark mode

`src/content/palettes.json` holds 8 color sets: 4 seasons, each in light and dark. The season comes from the local date of the visitor (December to February is winter). The mode comes from the system setting, and the button at the top right changes it. The choice is kept in `localStorage`. Add `?season=summer` to an address to see another season.

The tests check that each set meets WCAG AA. To pick new sets, open the hidden review page `/p/34hqcjwh7s/`. It shows the candidates of `src/content/palette-candidates.json` as small live heroes. Pick one per season and mode, use "Copy picks", and put the result in `palettes.json`.

## Daily build

`.github/workflows/pages.yml` builds and publishes the site after each push to `main`, and each day at 09:17 UTC. The daily build gets the list of public repositories again. "More on GitHub" shows the public repositories with the topic `portfolio`, newest first. It does not show forks, the names in `moreWork.exclude` of `src/content/site.json`, or the repositories that are already work cards. A repository that is not public is never listed.

## Koi pond slot

The About part has a `figure` with `data-koi-slot`. When the file `public/koi/pond.js` is present at build time, the page imports it when the figure comes near the screen. The module exports `mountPond(element, { palette, mode, season, reducedMotion })`. It can return an object with `update(options)`, which the page calls when the colors change. The pond draws into `.koi-stage`. If the file is not present, the frame stays empty with its caption.

## Analytics

Set `analytics.goatcounter` in `src/content/site.json` to a GoatCounter code to add the counter script. When the value is empty, the page loads no analytics.

## Privacy rules

The build output must not contain a phone number, a street address, EXIF data, a local file path or the plain email address. The page keeps the email address in two reversed parts, and a script joins them. `scripts/sweep.mjs` checks all of `dist/` after each build, PDF text included.
