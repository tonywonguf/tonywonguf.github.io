# Personal site

This repository makes the personal website of Tony Wong. It is a static Astro site on GitHub Pages.

The page has these parts: the first screen, the selected work, more work from GitHub, about (with the koi pond), and contact. Behind the page, an engine plays snake on Spectre tiles (an aperiodic monotile). An 8x8 Bayer dither draws the tiles.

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
| `node scripts/resume-preview.mjs` | Checks the text of each resume PDF and writes the page pictures. See "Resumes". |

Add `?gl=1` to a page address to make the animated field start on a computer with no GPU. Without it, such a computer shows a still frame.

## Layers of the page

1. Back layer: the snake field (`src/scripts/field.js`). Raw WebGL2 draws the tiles into an id texture. A second pass applies the Bayer dither. The tile geometry is made in a worker (`src/scripts/field-worker.js`) from `public/field.json`. The script `scripts/field-data.mjs` writes this file before each build.
2. Middle layer: the work. The three main projects are animal scenes (see "The animals that do the work"). The other projects on the role pages are cards (`src/scripts/cards.js`). One three.js renderer draws each card. A card has the proportions of a credit card (1.586 to 1). It tilts and lifts toward the pointer. Each card is a pixel-art foil card (one art pixel is 2 CSS px), in layers: a frame with a solid outer and inner line, a light dithered holo fill and a gem in each corner; a title band (the title and the first item of the stack) and a footer band (the short commit of the proof and the card number), drawn from a canvas texture as pixel text; an art window (the card face) with a faint dithered moon and a quiet cosmos foil (two sheets of small pixel shapes that move 0 and 2.5 px with the tilt; the tilt angle picks one season color for each shape); a soft holo sheen band that moves with the tilt; and sparkles that light up at their own tilt angle. The particle picture floats above the window: 1400 large, solid marks, so each picture reads in one glance. Points with a weight from 0.62 to 0.9 use the second card color for a second state (`isTone` in `src/lib/visuals.js`). The card colors come from `src/lib/cardcolors.js`. They are measured, not guessed: from the palette tokens, each card color moves only in OKLCH lightness (same hue) until it meets its gate. The gates are: the face against the page 1.25:1, the subject and the second color against the face 3:1, the frame against the page 3:1, and the label text against the band 4.5:1. A unit test checks all 8 palette and mode combinations, and an end-to-end test measures the drawn pixels and keeps a screenshot of each combination. The pictures show what each project does: Kumodesu routes a prompt to two or three sure skill modules right of a threshold, with possible modules in a gray zone; Murmel shows a task board, agents on the cards they claimed and one question queue to the human; saola shows speech that passes phrase rules and a cleanup model, then virtual keys and a line of text. On a touch screen, the scroll position tilts the cards a little. With reduced motion, the card is still.
3. Seasonal layer: a 2D canvas over the field (`src/lib/fx.js`). Spring has petals, summer fireflies, autumn leaves, winter snow. The particles are few, use the season colors and the same 3 px pixels, and show only where the field is strong, so never on the text. Each frame is a function of the time and a fixed seed (no `Math.random`). Light mode uses solid, darker marks. The layer is off with reduced motion.
4. Front layer: the text.

How the field looks (`src/lib/fieldlayout.js`, mirrored in the shader of `field.js`):

- Each tile has a crisp outline, one dither pixel (3 CSS px) wide. The tile edges are only a little curved, so the Spectre shape is easy to see.
- Empty tiles get one of four quiet fill levels. Each level is a regular Bayer pattern.
- The tiles are small (11 to 16 px per edge on a desktop, 8 px on a phone), so many tiles are in view.
- The snake body is a chain of tiles with dark gaps between them. Each body tile fills its whole Spectre tile. Toward the tail the dither is a little less dense, but the shape stays the same: there are no round shapes in the snake. The head fills its own tile, solid, in the same accent color as the body. It has a face of pixels inside the tile: two eyes that look at the food and blink, and a tongue that flicks out now and then. The snake moves about 4 tiles per second, one tile per step, and stops for a short time after it eats. A unit test fails if a head or body tile is drawn as a round dot.
- The food is a small seasonal pixel fruit (strawberry, watermelon, persimmon, snowflake) in a tile with a signal outline. A sparkle shows when the snake eats it. On small tiles the fruit is 5 x 5 pixels, else 9 x 9 (`fruitRows`). The fruit is clipped to its own tile. Food goes only to tiles where the whole fruit is in the strong part of the field (`foodWeight`). A property test checks, over many seeds and three screen sizes, that each food is inside its tile, visible, and on a tile that the snake can get to. The food goes far from the head: the engine picks among the 30 % of the reachable tiles that are farthest from the head by path distance (the `far` option of `Snake`), with the weight of each tile. If no reachable tile has weight, it falls back to any tile with weight. A unit test checks, over 40 seeds, that the median spawn is beyond 60 % of the farthest reachable distance.
- The planned route is visible, tile by tile: each tile on the shortest free path from the head to the food (`Snake.path()`) gets a bright outline and a small diamond at its center. After each meal, the route shows one tile at a time from the head.
- Zones keep the text calm. On a desktop, the field is strong only right of the hero text. Below the hero, it shows only in the right margin, at half strength. On a phone, it shows only in a band below the hero buttons. Nothing is drawn behind the top bar. At the edge of a zone, the outlines dissolve in Bayer order over 60 to 180 px, so there is no straight seam. The end-to-end tests read the canvas and check that no pixel is drawn behind the text. A screenshot test checks that the field is visible on the screen in dark and light mode.

With reduced motion, or with software WebGL, the field is one still frame that the CPU makes (`src/lib/stillframe.js`). The cards then show a 2D dot picture (`src/scripts/cards-still.js`).

## The animals that do the work

The work section of the main page has three scenes (`src/components/Animals.astro`, `src/scripts/animals.js`, `src/styles/animals.css`). The pictures and the movement are pure functions in `src/lib/animals/`, with no DOM, so the unit tests can run them.

- Kumodesu is a spider (`web.js`). Each square of its web is one of 156 public skills. The keyword mode of the real router (`src/lib/router.js`) runs in the browser and gives the picks. A few squares show their name.
- Murmel is a hill with three marmots (`hill.js`). The rules of the board are in `src/lib/board.js`. Only the visitor can accept work.
- saola types what it hears (`desk.js`). The phrase rules (`src/lib/phrases.js`) run in the browser. The clean text is a recorded output of the real cleanup model, and the page says so.

How a scene is drawn: a scene is a grid with one byte for each cell, and the byte is the number of a tone (`pixel.js`). The tones come from the palette of the season (`tones.js`). One cell is 2 CSS px on a phone and 3 px on a large screen. There are two layouts, `narrow` and `wide`. All words are page text over the picture, never pixels.

At build time, `src/pages/work/[still].png.ts` draws the first picture of each scene as a small PNG file for each layout and each season set. The page shows it with no script. The canvas starts with the same picture, so nothing jumps. A scene starts in its own task when it comes near the view, and it stops off the screen. With reduced motion, each action goes directly to its result.

The start data, the ideas and the example prompts are in `src/content/animals.json`.

## The guest book

The page ends in a hill. A visitor taps "Dig a room", paints a wall of 12 by 8 cells with three inks, can add a name and one line of words, and leaves it. The painting jumps into its room at once. Other visitors see it after an automatic check of the words. A tap on a room opens its words. "Your room" finds the last mark of this device.

- `src/lib/burrow.js`: the plan of the rooms and all pixels, as tone numbers. The CSS gives the tones their colors (`src/styles/burrow.css`).
- `src/lib/guestbook.js`: the marks of this device, the marks of all visitors, and the way to the store. A mark that cannot go now waits on the device.
- `src/scripts/burrow.js`: the canvas, the marmot, the painter and the words. It loads when the hill comes within 400 px of the view.
- `server/guest/`: the store. `scripts/guest.mjs` is the command of the owner, and `scripts/guest-data.mjs` writes the marks into each build.

The format, the checks, the limits and the deploy steps are in `docs/guest-book.md`. `guestStore` in `src/content/site.json` is the address of the store. With an empty address the hill is not on the page.

## Card worlds and the dive

The main projects now show as animal scenes, so no page shows the card worlds of Kumodesu, Murmel and saola. The other projects on the role pages still use the cards and the dive.

The art window of each card is an endless pixel world of the project (`src/scripts/world-glsl.js`, logic in `src/lib/worlds.js`): Kumodesu travels over a land of floating modules, Murmel along conveyor lanes with walking agents, saola down a river between pine banks. One art pixel is 2 CSS px. Things come out of the fog in steps, and the last step is an ordered dither, so nothing pops in at the horizon. Objects are made up to 35 units deep, past the full fog at 30 units (the spawn buffer). Near the camera the ground is dense with small marks; the density falls with depth. Secondary motion: trees and reeds sway in the wind, modules bob, agents walk, clouds drift, lights pulse.

Frame pacing (pass 9): while a card is on screen, the worlds draw at the display rate, and the camera moves by the real time that passed (no step cap). Only when the page is really slow (a smoothed frame time above 50 ms) do the worlds go to 30 frames per second (20 on a phone), and above 100 ms to a still frame (`backoff` in `src/lib/worlds.js`). The level only goes down. On a software GPU each card shows one still frame of its world (`src/scripts/cards-still.js`, raw WebGL, no three.js). It starts at the first scroll, pointer move, touch or key, because the software GPU needs about a second for the world shader; until then the dot pictures show. The shaders compile in parallel where the driver can, and each card draws in its own task, so there is no long task.

A click on a card dives into its world (`src/scripts/dive.js`, geometry in `src/lib/dive.js`). The card's art window grows into a full view of the same live world: the same uniforms and travel, drawn by the one shared WebGL context, so nothing loads again. A short case study sits over it: what the project is, the key number, and the links. "The full case study" opens the long text. Escape, the back button, the close button and a click outside the panel return with the reverse move, and the focus goes back to the card. While the dive is open, the page under it does not scroll: the root gets a scroll lock, and the scrollbar gutter stays, so nothing shifts. A scroll inside the case study stays in the panel. Both ways use the iOS sheet curve, cubic-bezier(0.32, 0.72, 0, 1): 420 ms to open, 360 ms to close. The return measures the card again at each frame, so the world lands on the card even if the card moved. A click on the world during the return dives in again from where the window is. On a slow page, the move scales one copy of the full view in 2D, so a slow world frame does not stop the move. The dive ends on the frame where the world lands on the card. It does not wait for the close event, because on a busy page that event can come seconds later. With reduced motion the dive is a fade over a still frame. Without a GPU, with a software GPU or without scripts, the case study opens as a plain sheet. The dive has its own back-off, so the cost of the full view does not slow the cards after the return.

The hover shadow under a lifted card is small and stays inside the card canvas, and a lifted card sits above the cards and text around it, so nothing clips its shadow. An end-to-end test checks this.

The snake engine is in `src/lib/snake.js`. The snake can never die: before each move, the engine makes sure that the head can still get to the tail. If eating would break this rule, the snake moves on and does not grow. At its maximum length, the snake gets shorter again.

## Add a work item

1. Add one file to `src/content/work/`, for example `src/content/work/NAME.json`. Copy the fields of an existing file: `id`, `title`, `oneLine`, `problem`, `built`, `how` (a list), `proof` (`value`, `label`, `source`), `depth` (a list), `stack`, `repo`, `visual` and `roles`. An optional `demo` (a link) adds a "Demo" link to the case study. `visual.type` is one of `network-graph`, `flow-columns`, `waveform`, `loop-ring` or `point-cloud` (`src/lib/visuals.js`). `proof.source` gives the repository, the full commit, the file, the lines and the permalink. The case study shows the permalink as a small source link.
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

`scripts/resume.mjs` builds a resume PDF from a LaTeX file with tectonic. It removes phone numbers from the source and stops if one is left. With `--project DIR`, it copies a LaTeX project folder and removes phone numbers from each `.tex` file in the copy. It sets the PDF title, author, subject and keywords (the version). It writes `public/resume/TonyWong_Resume-ID.pdf` and adds the version to `public/resume/manifest.json`.

After a new PDF, run `node scripts/resume-preview.mjs`. It reads the visible text of each PDF with pdf.js and stops if it finds a phone number or a local path. Then it writes one WebP picture of each page (`TonyWong_Resume-ID-p1.webp`) and adds `pages` and `preview` to the manifest. pdf.js runs only here. The site does not ship it.

The main page uses the `ai-tooling` resume. Each role page uses its own. The resume window shows the PDF inline when the browser has a PDF viewer (`navigator.pdfViewerEnabled`). Otherwise it shows the page pictures. It has "Open in new tab" and "Download". The download file name is `TonyWong_Resume.pdf`.

## Seasons and light or dark mode

`src/content/palettes.json` holds 8 color sets: 4 seasons, each in light and dark. The season comes from the local date of the visitor (December to February is winter). The mode comes from the system setting, and the button at the top right changes it. The choice is kept in `localStorage`. Add `?season=summer` to an address to see another season.

Season switcher (off since pass 9: the season follows the date): when `src/content/site.json` has `"seasonSwitcher": true`, a small button next to the light and dark button cycles auto, spring, summer, autumn and winter. "auto" follows the date. The choice is kept in `localStorage` (key `season`), and the head script applies it before the first paint. `?season=` still wins. To remove the switcher, set `"seasonSwitcher": false` (or delete the key). The button and the stored choice then have no effect.

The tests check that each set meets WCAG AA. In some light sets the accent or the signal color has a contrast of only about 3.1 to 1. Use these two colors for large marks, outlines and decoration, never for small text. The field gets its colors from the same tokens. When the signal is too close to the accent, the field uses a darker step of the signal in the same hue (`fieldSignal` in `src/lib/color.js`). The review page also shows the 8 sets in use, each with its seasonal effect. To pick new sets, open the hidden review page `/p/34hqcjwh7s/`. It shows the candidates of `src/content/palette-candidates.json` as small live heroes. Pick one per season and mode, use "Copy picks", and put the result in `palettes.json`.

## Daily build

`.github/workflows/pages.yml` builds and publishes the site after each push to `main`, and each day at 09:17 UTC. The daily build gets the list of public repositories again. "More on GitHub" shows the public repositories with the topic `portfolio`, newest first. It does not show forks, the names in `moreWork.exclude` of `src/content/site.json`, or the repositories that are already work cards. A repository that is not public is never listed.

## Koi pond

The pond comes from the repository `tonywonguf/koi-grain` (see its `docs/pond.md`). Copy these files from it:

- `dist/pond/pond-loader.js` and `dist/pond/koi-pond.js` to `public/pond/`
- `web/koi/` to `public/pond/koi/` (the sheets, `koi.json` and the license files)

`src/scripts/boot.js` imports the loader and calls `lazyPond` with the page tokens (`palette: "css"`), the mode, the cell size (3 px, as the field; 2 px on a phone narrower than 600 px), a thin stone rim (`rim: 0.075`) and the season (`season: html[data-season]`). The pond loads only when the About part comes within 300 px of the view. The mode button calls `pond.set({ mode })`. A `season` event calls `pond.set({ season })`, so the pond reads the new tokens and draws the new seasonal detail.

The pond is clean pixel art (koi-grain branch `claude/koi-pond`): one flat dark water color with a soft dither only near the rim, a few moving glints and pixel ripple rings, flat stones with a 1 px top highlight and a 1 px bottom shadow, and a big koi (0.82 units long, about two times its old size on the screen) in 2 to 3 solid tones with a 1 px outline and a pixel drop shadow. The seasonal detail: petals in spring, a lily pad in summer, leaves in autumn and a thin ice edge in winter. All pond colors come from the five palette tokens (`pondColors` in koi-grain `web/pond-frame.js`).

The About part gives the pond the wider column: the pond is about 693 px wide on a 1440 px screen (pass 5: 579 px), and the About text keeps at least 22rem. On a phone, the pond fills the width inside the page margins.

The caption under the pond is a small plate in the pixel style of the page: a pixel koi, the label "koi-grain", a dotted 3 px rule in the line colour and the text of `koiCaption` in `src/content/site.json`.

## Analytics

The site counts page views with GoatCounter. Set `analytics.goatcounter` in `src/content/site.json` to the site code. When the value is empty, the page loads no analytics.

- The counter script is a copy of the GoatCounter `count.js` in `public/gc/count.js` (ISC license, in `public/gc/LICENSE.txt`). No third-party script host is used.
- `src/lib/analytics.js` adds the script after the first paint and idle time, so it does not change LCP or TBT. It sets `data-goatcounter` to the https endpoint.
- It does not count local visits: localhost, private network addresses and `file:` pages.
- Each role page counts with its own path (`/r/SLUG/`), so the counts show which role link was opened.

To update `count.js`, download it again from https://gc.zgo.at/count.js, read the change, and run the end-to-end tests.

`public/THIRD-PARTY-NOTICES.txt` lists the third-party parts of the site and their licenses.

## Privacy rules

The build output must not contain a phone number, a street address, EXIF data, a local file path or the plain email address. The page keeps the email address in two reversed parts, and a script joins them. `scripts/sweep.mjs` checks all of `dist/` after each build, PDF text included. The street check does not read `guest/`, because visitors write the words in it.
