# lib

Code: `src/lib/**`

## Purpose

Pure logic of the site, with no browser needed. It holds the snake engine and the Spectre tiling, color and season math, card colors, the card worlds and particle pictures, and the build-time loaders for content, variants and public repositories.

## Interface

- `spectre.js`, `template.js`, `graph.js`, `snake.js`: the tiling, the tile shape, the adjacency graph and the snake engine.
- `floor.js`, `dither.js`, `fx.js`: the floor of the first screen (layouts, tiles, drawing, the face of the snake), the Bayer dither, and the seasonal pixels.
- `color.js`, `season.js`, `seasonpick.js`, `cardcolors.js`, `headscript.js`: contrast math, season and mode choice, card colors, and the small script that sets the palette before the first paint.
- `river/`: the river of miltoast and harness-loop. `layout.js` (places for a wide and a narrow page), `pool.js` (fish and kingfisher), `dam.js` (beaver, one trial for each press), `words.js` (the verdict from the p value), `sprites.js`, `paint.js` (the picture).
- `vectors.js`: the search of miltoast as WebAssembly. `gate.js`: the rule of harness-loop.
- `animals/`: the three animal scenes. `pixel.js` (grid and drawing), `tones.js` (tones from the palette), `sprites.js`, `land.js` (trees, leaves), `web.js` (spider), `hill.js` (marmots), `desk.js` (saola), `picks.js` (router result to picks), `stills.js` and `png.js` (first pictures as files), `first.js` (first prompt, build only).
- `router.js`, `board.js`, `phrases.js`: the rules of the three tools, for the scenes.
- `worlds.js`, `visuals.js`, `dive.js`: the scene of each work card, its particle picture, and the dive geometry.
- `load.js`, `variants.js`, `repos.js`, `fetch-repos.js`, `source.js`: build-time loading of content, role variants, public repositories and proof labels.
- `email.js`, `privacy.js`, `analytics.js`: the obfuscated contact address, the phone number pattern, and the page counter.

## Data and state

The functions are pure. The same inputs give the same output, and effects use a fixed seed, not `Math.random`. `fetch-repos.js` reads the GitHub API at build time and caches a slim list in `data/repos.json`.

## Dependencies

Used by [pages](pages.md), by the browser scripts in `src/scripts/`, and by [scripts](scripts.md). Tests are in `test/unit/`.

## Invariants and gotchas

- The snake engine only takes a move that keeps a free path from the head to the tail.
- `floor.js` draws the still picture at build time and the live canvas on the page. The text boxes in its `LAYOUTS` must agree with the hero rows in `site.css`. After a change, run `node scripts/floor-data.mjs`.
- `headscript.js` must agree with `season.js`. A unit test checks this.
- The email address is never in the HTML. Phone numbers must not reach the site or the resumes.

Back to the [index](index.md).
