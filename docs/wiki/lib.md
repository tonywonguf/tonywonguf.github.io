# lib

Code: `src/lib/**`

## Purpose

Pure logic of the site, with no browser needed. It holds the snake engine and the Spectre tiling, color and season math, card colors, the card worlds and particle pictures, and the build-time loaders for content, variants and public repositories.

## Interface

- `spectre.js`, `template.js`, `graph.js`, `snake.js`: the tiling, the tile shape, the adjacency graph and the snake engine.
- `fieldlayout.js`, `dither.js`, `stillframe.js`, `fx.js`: layout and shading of the background field, the Bayer dither, the still frame for reduced motion, and the seasonal pixels.
- `color.js`, `season.js`, `seasonpick.js`, `cardcolors.js`, `headscript.js`: contrast math, season and mode choice, card colors, and the small script that sets the palette before the first paint.
- `animals/`: the three animal scenes. `pixel.js` (grid and drawing), `tones.js` (tones from the palette), `sprites.js`, `land.js` (trees, leaves), `web.js` (spider), `hill.js` (marmots), `desk.js` (saola), `picks.js` (router result to picks), `stills.js` and `png.js` (first pictures as files), `first.js` (first prompt, build only).
- `router.js`, `board.js`, `phrases.js`: the rules of the three tools, for the scenes.
- `mark.js`, `pow.js`, `guestbook.js`, `burrow.js`: the guest book: the format of a mark, the proof of work, the client of the store, and the plan and pixels of the hill.
- `worlds.js`, `visuals.js`, `dive.js`: the scene of each work card, its particle picture, and the dive geometry.
- `load.js`, `variants.js`, `repos.js`, `fetch-repos.js`, `source.js`: build-time loading of content, role variants, public repositories and proof labels.
- `email.js`, `privacy.js`, `analytics.js`: the obfuscated contact address, the phone number pattern, and the page counter.

## Data and state

The functions are pure. The same inputs give the same output, and effects use a fixed seed, not `Math.random`. `fetch-repos.js` reads the GitHub API at build time and caches a slim list in `data/repos.json`.

## Dependencies

Used by [pages](pages.md), by the browser scripts in `src/scripts/`, and by [scripts](scripts.md). Tests are in `test/unit/`.

## Invariants and gotchas

- The snake engine only takes a move that keeps a free path from the head to the tail.
- The GLSL in `src/scripts/field.js` mirrors `fieldlayout.js`. Change both together.
- `headscript.js` must agree with `season.js`. A unit test checks this.
- The page, the store and the daily build all use `mark.js`. A change of its format needs a new version number.
- A room of the guest book gets its place from its id. A change of the plan in `burrow.js` moves the rooms of all visitors.
- The email address is never in the HTML. Phone numbers must not reach the site or the resumes.

Back to the [index](index.md).
