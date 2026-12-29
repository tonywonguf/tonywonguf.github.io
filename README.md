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

Add `?gl=1` to a page address to start the three.js cards on a computer with no GPU. Without it, such a computer shows still cards.

## Layers of the page

1. Back layer: the floor of the first screen (`src/lib/floor.js`, no DOM). `scripts/floor-data.mjs` draws the still picture before each build: masks in `public/floor/tall.css` and `wide.css`, and the start of the snake in `src/content/floor.json`. CSS fills the masks with the season tokens, so the first paint is complete without a script. Then `src/scripts/floor.js` draws the same tiles on a 2D canvas and moves the snake. It draws only the tiles that changed.
2. Middle layer: the work. The three main projects are animal scenes (see "The animals that do the work"). The other projects on the role pages are cards (`src/scripts/cards.js`). One three.js renderer draws each card. A card has the proportions of a credit card (1.586 to 1). It tilts and lifts toward the pointer. Each card is a pixel-art foil card (one art pixel is 2 CSS px), in layers: a frame with a solid outer and inner line, a light dithered holo fill and a gem in each corner; a title band (the title and the first item of the stack) and a footer band (the short commit of the proof and the card number), drawn from a canvas texture as pixel text; an art window (the card face) with a faint dithered moon and a quiet cosmos foil (two sheets of small pixel shapes that move 0 and 2.5 px with the tilt; the tilt angle picks one season color for each shape); a soft holo sheen band that moves with the tilt; and sparkles that light up at their own tilt angle. The particle picture floats above the window: 1400 large, solid marks, so each picture reads in one glance. Points with a weight from 0.62 to 0.9 use the second card color for a second state (`isTone` in `src/lib/visuals.js`). The card colors come from `src/lib/cardcolors.js`. They are measured, not guessed: from the palette tokens, each card color moves only in OKLCH lightness (same hue) until it meets its gate. The gates are: the face against the page 1.25:1, the subject and the second color against the face 3:1, the frame against the page 3:1, and the label text against the band 4.5:1. A unit test checks all 8 palette and mode combinations, and an end-to-end test measures the drawn pixels and keeps a screenshot of each combination. The pictures show what each project does: Kumodesu routes a prompt to two or three sure skill modules right of a threshold, with possible modules in a gray zone; Murmel shows a task board, agents on the cards they claimed and one question queue to the human; saola shows speech that passes phrase rules and a cleanup model, then virtual keys and a line of text. On a touch screen, the scroll position tilts the cards a little. With reduced motion, the card is still.
3. Front layer: the text.

How the first screen works (`src/lib/floor.js`):

- All lengths are in cells. One cell is 2 CSS px on a phone, and 3, 4 or 5 on larger screens (`SCREENS`). The words and the tiles use the same unit, so they grow together.
- The words stand in a clearing. `LAYOUTS` holds the box of each line of text. A tile that comes near a box is not on the floor. The rows in `site.css` must agree with these boxes. A browser test reads the canvas at five widths and fails when a tile is behind a word.
- The part of the tiling (`part`) is a measured choice: it has no hole at any width, and the free tiles make a full circle around the words from 360 px up. Unit tests check both.
- The snake moves only on tiles that are on a circle (`playground`), so it can always get out. `src/lib/snake.js` takes only moves that keep a free path from the head to the tail.
- A visitor puts food on a tile with a tap or a click. The small fruit of the season at the end of the row of links (its name is "Feed the snake") puts it on a tile that the snake reaches in about 1.5 seconds. The way to a far tile takes less than 4 seconds on a phone.
- The food is a pixel fruit for each season: strawberry, watermelon, persimmon, apple. The route to the food shows as small diamonds.
- The weather of the season (`src/lib/fx.js`) falls over bare tiles only.
- A fruit of a visitor sends a pulse over the tiles (`src/lib/pulse.js`). `ways()` finds the shortest way from the fruit to each tile over its neighbors, and this way gives the time at which a tile answers. The height of a tile is the sum of all pulses on it, so two pulses add up and cancel. A tile has only whole steps (low, flat, raised, high), and it keeps each step for 75 ms or more, so nothing flickers. A raised tile stands 1 or 2 cells higher and shows its front side. `PULSE` holds the speed, the strength and all other settings. The clearing has tiles too: they show with the first pulse, only get lighter and do not rise. The snake holds its tiles down. The page loads this file with the first touch, pointer move or focus near the floor (`src/lib/later.js`). A fruit that comes before the file waits for its pulse. Without the file, the snake still gets the fruit. A pulse stops after 4 to 6 seconds, and then it costs nothing.
- The name has its own letters (`src/lib/name.js`): lines of even weight, set in cells, in one size for the tall floor and one for the wide floor. The build makes a font of about 0.5 KB for each size and puts it in `tall.css` and `wide.css`, so the name is text and needs no request. A browser can need one frame to read the font. In that frame Arial stands in with the same widths (`plain` in `SIZES`), so no word moves.
- Daybreak and nightfall, the change between the light and the dark mode, has its times in `src/lib/daybreak.js` (`DAY`): when each tile opens, its tones and the light in the joints. `src/scripts/daybreak.js` puts it on the page. It uses a view transition: the old page is a still picture, the new page is live above it, and a clip path of whole tiles opens it. A canvas above both draws the light. The file loads when a pointer or the focus comes to the button. A browser with no view transitions gets a short veil. Reduced motion gets a fade of 200 ms, and a change that the system makes gets one of 600 ms. A file that is late or absent changes the mode at once.
- The entrance uses the same file. The head script gives the first page of a visit the class `dusk` (`sessionStorage.seen`), and the floor is dim. When the floor is live, the light goes over it. If the script is not there 900 ms after the first paint, the floor comes to its full light with a fade, and no entrance starts later.
- With reduced motion, the floor stands still, and a tap shows the result at once, with a soft light that goes out and no pulse. Without a GPU, nothing changes, because the floor is a 2D canvas.

The cards show a 2D dot picture (`src/scripts/cards-still.js`) with reduced motion or with software WebGL.

## The animals that do the work

The work section of the main page has three scenes (`src/components/Animals.astro`, `src/scripts/animals.js`, `src/styles/animals.css`). The pictures and the movement are pure functions in `src/lib/animals/`, with no DOM, so the unit tests can run them.

- Kumodesu is a spider (`web.js`). Each square of its web is one of 156 public skills. The keyword mode of the real router (`src/lib/router.js`) runs in the browser and gives the picks. A few squares show their name.
- Murmel is a hill with three marmots (`hill.js`). The rules of the board are in `src/lib/board.js`. Only the visitor can accept work.
- saola types what it hears (`desk.js`). The phrase rules (`src/lib/phrases.js`) run in the browser. The clean text is a recorded output of the real cleanup model, and the page says so.

How a scene is drawn: a scene is a grid with one byte for each cell, and the byte is the number of a tone (`pixel.js`). The tones come from the palette of the season (`tones.js`). One cell is 2 CSS px on a phone and 3 px on a large screen. There are two layouts, `narrow` and `wide`. All words are page text over the picture, never pixels.

At build time, `src/pages/work/[still].png.ts` draws the first picture of each scene as a small PNG file for each layout and each season set. The page shows it with no script. The canvas starts with the same picture, so nothing jumps. A scene starts in its own task when it comes near the view, and it stops off the screen. With reduced motion, each action goes directly to its result.

The start data, the ideas and the example prompts are in `src/content/animals.json`.

## The river

Below the three scenes, miltoast and harness-loop are one river (`src/components/River.astro`, `src/scripts/river.js`, `src/styles/river.css`). It uses the same grid, tones and still pictures as the animal scenes. Its logic is in `src/lib/river/`, and its texts are in `src/content/river.json`.

- miltoast is a kingfisher over 2,000 fish (`pool.js`). The exact search of miltoast runs in the browser as WebAssembly (`src/lib/vectors.js`, `public/work/miltoast.wasm`). A tap sends a wave of light through all fish. Then a line goes to each of the nearest 20, and the bird gets them. The page shows the measured time of one search.
- harness-loop is a beaver at its dam (`dam.js`). A log is a fix. The rule of harness-loop (`src/lib/gate.js`) decides on 24 simulated test cases if the log goes into the dam or over it. "Send a real fix" draws cases with a true effect, and "Send a lucky one" draws cases with none. The start numbers in `SEEDS` show the normal case for the first two presses of each button. After that, a real fix can fail and a lucky one can pass. `words.js` makes the verdict from the p value.

To build the WebAssembly file again, start `scripts/miltoast-wasm/build.sh` with a checkout of miltoast.

## The 600 papers

The About section of the main page is a hill with 600 papers (`src/components/Papers.astro`, `src/scripts/papers.js`, `src/styles/papers.css`). A gator grades one paper with a stamp. Then a script grades all of them, and the gator leans back. The flag, the books and the sign each say a fact. A frog on the stones of the koi pond says who Tony is, and it puffs its throat after a touch. The role pages keep their paragraph.

- `src/lib/animals/papers.js` has the hill, the sheets and the rules. `gator.js` and `frog.js` have the two animals, and `flag.js` has the cloth of the flag with its words.
- `src/pages/about/[still].png.ts` draws the first pictures at build time.
- The words are in `src/content/papers.json`. A screen reader, and a page with no script, have the full text.
- On a desktop the section is one picture that fits in a window of 1280 by 800. The words, the gator and the pond stand on one ground line. On a phone the land goes on from the hill to the pond.

## Pixel letters and the top bar

- The two files of Schibsted Grotesk have the plain Latin letters, the usual punctuation and some letters with accents (`GLYPHS` in `scripts/postbuild.mjs`). The build stops when a page has a character that they do not have. To add one, make a new subset of the original font with `pyftsubset --layout-features=kern,liga,tnum --flavor=woff2`.
- `src/lib/letters.js` has the glyphs: 7 rows for a capital, 2 rows below the line. After a change of a glyph, start `node scripts/pixel-font.mjs`. It writes the two font files in `public/fonts` with plain Node, and a unit test compares them with the table.
- `src/lib/bar.js` draws the branch of the top bar at build time. `src/components/Bar.astro` puts it in the page as one small picture with a mask for each tone, so CSS gives it the colors of the season with no script. `src/scripts/boot.js` marks the sign of the current section.

## One place behind the page

On the main page the space between the scenes is a part of the picture. The scroll goes down through it to the lake at the end, where the contact links are.

- `src/lib/motion/deep.js` draws the layers: trees, roots, soil, falling water, hills and stone. The build writes each one as a picture for each layout and season set (`src/pages/deep/[still].png.ts`). `src/components/Deep.astro` puts them behind a scene, and `src/styles/motion.css` moves them with the scroll. A browser without scroll timelines shows the same place, still.
- The places of the layers come from the layouts of the scenes (`DESK`, `RIVER`, `PAPERS`) and from the box of the section. So a new height of a scene moves its layers too. `test/e2e/motion.spec.js` measures this at 9 widths.
- `src/lib/motion/gate.js` builds a scene while it comes in: the web ring by ring, the rooms from the grass down, the desk from the floor up. The ground behind the words is there from the start.
- `src/lib/motion/end.js` is the lake, with all animals and the snake (`src/components/End.astro`).
- `src/scripts/motion.js` starts after the first input. It adds the small things in the air (`air.js`), the lake, the step into a scene for a case study (`step.js`), and the resume that opens out of its button.
- The trail of the cursor on the first screen is in `src/lib/floor.js` (`warmth`) and `src/scripts/floor.js`.

## Card worlds and the dive

The main projects now show as animal scenes, so no page shows the card worlds of Kumodesu, Murmel and saola. The other projects on the role pages still use the cards and the dive.

The art window of each card is an endless pixel world of the project (`src/scripts/world-glsl.js`, logic in `src/lib/worlds.js`): Kumodesu travels over a land of floating modules, Murmel along conveyor lanes with walking agents, saola down a river between pine banks. One art pixel is 2 CSS px. Things come out of the fog in steps, and the last step is an ordered dither, so nothing pops in at the horizon. Objects are made up to 35 units deep, past the full fog at 30 units (the spawn buffer). Near the camera the ground is dense with small marks; the density falls with depth. Secondary motion: trees and reeds sway in the wind, modules bob, agents walk, clouds drift, lights pulse.

Frame pacing (pass 9): while a card is on screen, the worlds draw at the display rate, and the camera moves by the real time that passed (no step cap). Only when the page is really slow (a smoothed frame time above 50 ms) do the worlds go to 30 frames per second (20 on a phone), and above 100 ms to a still frame (`backoff` in `src/lib/worlds.js`). The level only goes down. On a software GPU each card shows one still frame of its world (`src/scripts/cards-still.js`, raw WebGL, no three.js). It starts at the first scroll, pointer move, touch or key, because the software GPU needs about a second for the world shader; until then the dot pictures show. The shaders compile in parallel where the driver can, and each card draws in its own task, so there is no long task.

A click on a card dives into its world (`src/scripts/dive.js`, geometry in `src/lib/dive.js`). The card's art window grows into a full view of the same live world: the same uniforms and travel, drawn by the one shared WebGL context, so nothing loads again. A short case study sits over it: what the project is, the key number, and the links. "The full case study" opens the long text. Escape, the back button, the close button and a click outside the panel return with the reverse move, and the focus goes back to the card. While the dive is open, the page under it does not scroll: the root gets a scroll lock, and the scrollbar gutter stays, so nothing shifts. A scroll inside the case study stays in the panel. Both ways use the iOS sheet curve, cubic-bezier(0.32, 0.72, 0, 1): 420 ms to open, 360 ms to close. The return measures the card again at each frame, so the world lands on the card even if the card moved. A click on the world during the return dives in again from where the window is. On a slow page, the move scales one copy of the full view in 2D, so a slow world frame does not stop the move. The dive ends on the frame where the world lands on the card. It does not wait for the close event, because on a busy page that event can come seconds later. With reduced motion the dive is a fade over a still frame. Without a GPU, with a software GPU or without scripts, the case study opens as a plain sheet. The dive has its own back-off, so the cost of the full view does not slow the cards after the return.

The hover shadow under a lifted card is small and stays inside the card canvas, and a lifted card sits above the cards and text around it, so nothing clips its shadow. An end-to-end test checks this.

The snake engine is in `src/lib/snake.js`. The snake can never die: before each move, the engine makes sure that the head can still get to the tail. If eating would break this rule, the snake moves on and does not grow. After three meals at its maximum length, the snake gets shorter again, one tile each 34 moves (about 9 seconds) down to half of that length, and then it grows again.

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

The main page uses the `ai-tooling` resume. Each role page uses its own. The resume window shows the PDF inline on a device with a mouse and a PDF viewer (`navigator.pdfViewerEnabled`). A phone or a tablet shows the page pictures, also when its browser says that it can show a PDF: the browser of an iPhone shows a PDF in a frame cut off, with no scroll and no zoom. A tap or two fingers make the pictures larger (`src/scripts/pages.js`, logic in `src/lib/pages.js`). The window has "Open in new tab" and "Download". The download file name is `TonyWong_Resume.pdf`.

The browser tests open the resume window on a copy of the site with a made-up resume (`node scripts/resume-fixture.mjs`, files in `test/fixtures/resume/`). So they also run when the site has no resume, and the sample never gets into `dist/`.

## Seasons and light or dark mode

`src/content/palettes.json` holds 8 color sets: 4 seasons, each in light and dark. The season comes from the local date of the visitor (December to February is winter). The mode comes from the system setting, and the button at the top right changes it. The choice is kept in `localStorage`. Add `?season=summer` to an address to see another season.

Season switcher (off since pass 9: the season follows the date): when `src/content/site.json` has `"seasonSwitcher": true`, a small button next to the light and dark button cycles auto, spring, summer, autumn and winter. "auto" follows the date. The choice is kept in `localStorage` (key `season`), and the head script applies it before the first paint. `?season=` still wins. To remove the switcher, set `"seasonSwitcher": false` (or delete the key). The button and the stored choice then have no effect.

The tests check that each set meets WCAG AA. In some light sets the accent or the signal color has a contrast of only about 3.1 to 1. Use these two colors for large marks, outlines and decoration, never for small text. `ray` is the light of the season (see `DESIGN.md`): it has 4.5 to 6 to 1 on a dark surface and 3.5 to 5 to 1 on a light one, so that no season is louder than an other, and it never carries text. The floor gets its colors from the same tokens. When the signal is too close to the accent, the food uses a darker step of the signal in the same hue (`fieldSignal` in `src/lib/color.js`). The review page also shows the 8 sets in use, each with its seasonal effect. To pick new sets, open the hidden review page `/p/34hqcjwh7s/`. It shows the candidates of `src/content/palette-candidates.json` as small live heroes. Pick one per season and mode, use "Copy picks", and put the result in `palettes.json`.

## Daily build

`.github/workflows/pages.yml` builds and publishes the site after each push to `main`, and each day at 09:17 UTC. The daily build gets the list of public repositories again. "More on GitHub" shows the public repositories with the topic `portfolio`, newest first. It does not show forks, the names in `moreWork.exclude` of `src/content/site.json`, or the repositories that are already work cards. A repository that is not public is never listed.

## Koi pond

The pond comes from the repository `tonywonguf/koi-grain` (see its `docs/pond.md`). Copy these files from it:

- `dist/pond/pond-loader.js` and `dist/pond/koi-pond.js` to `public/pond/`
- `web/koi/` to `public/pond/koi/` (the sheets, `koi.json` and the license files)

`src/scripts/boot.js` imports the loader and calls `lazyPond` with the page tokens (`palette: "css"`), the mode, the cell size (3 px; 2 px on a phone narrower than 600 px), a thin stone rim (`rim: 0.075`) and the season (`season: html[data-season]`). The pond loads only when the About part comes within 300 px of the view. The mode button calls `pond.set({ mode })`. A `season` event calls `pond.set({ season })`, so the pond reads the new tokens and draws the new seasonal detail.

The pond is clean pixel art (koi-grain branch `claude/koi-pond`): one flat dark water color with a soft dither only near the rim, a few moving glints and pixel ripple rings, flat stones with a 1 px top highlight and a 1 px bottom shadow, and a big koi (0.82 units long, about two times its old size on the screen) in 2 to 3 solid tones with a 1 px outline and a pixel drop shadow. The seasonal detail: petals in spring, a lily pad in summer, leaves in autumn and a thin ice edge in winter. All pond colors come from the five palette tokens (`pondColors` in koi-grain `web/pond-frame.js`).

On the main page the pond is a part of the land of the 600 papers. On a role page, the About part gives the pond the wider column: the pond is about 693 px wide on a 1440 px screen (pass 5: 579 px), and the About text keeps at least 22rem. On a phone, the pond fills the width inside the page margins.

On a role page, the caption under the pond is a small plate in the pixel style of the page: a pixel koi, the label "koi-grain", a dotted 3 px rule in the line colour and the text of `koiCaption` in `src/content/site.json`. The main page shows only the first part of that text.

## Analytics

The site counts page views with GoatCounter. Set `analytics.goatcounter` in `src/content/site.json` to the site code. When the value is empty, the page loads no analytics.

- The counter script is a copy of the GoatCounter `count.js` in `public/gc/count.js` (ISC license, in `public/gc/LICENSE.txt`). No third-party script host is used.
- `src/lib/analytics.js` adds the script after the first paint and idle time, so it does not change LCP or TBT. It sets `data-goatcounter` to the https endpoint.
- It does not count local visits: localhost, private network addresses and `file:` pages.
- Each role page counts with its own path (`/r/SLUG/`), so the counts show which role link was opened.

To update `count.js`, download it again from https://gc.zgo.at/count.js, read the change, and run the end-to-end tests.

`public/THIRD-PARTY-NOTICES.txt` lists the third-party parts of the site and their licenses.

## Privacy rules

The build output must not contain a phone number, a street address, EXIF data, a local file path or the plain email address. The page keeps the email address in two reversed parts, and a script joins them. `scripts/sweep.mjs` checks all of `dist/` after each build, PDF text included.
