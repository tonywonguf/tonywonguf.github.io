# Letters, a gator and a top bar that belong to the place

## Why

The pictures of the page are pixel art, and the words on them are plain sans text that lies on top. The top bar is a plain strip from another page. Some sentences tell what the picture shows already.

## What changes

- Four sentences go: "The spider picks what fits", "Only you accept work", "The bird gets the nearest 20 of 2,000" and "Lucky ones go over the dam". The water shows with a ring that somebody can tap it. The saola says "Post-transcription cleanup." The contact part says "Please email."
- The site gets its own pixel letters. One table of glyphs gives a small font file for all words on things (keys, cards, signs, the bar) and the letters in the cloth of the flag. The words stay real text.
- The flag of the University of Florida waves, and its words wave with the folds.
- A gator grades the papers in the place of the otter.
- The frog is about 22 percent smaller, drawn again on the same grid.
- The top bar is a branch of the place with a sign for each section and one for the light mode. It stays while the page scrolls. The sign of the current section hangs lower and is lit.

## Impact

- Specs: `pixel-letters` (new), `top-bar` (new), `about-section`, `work-demos`.
- Code: `src/lib/letters.js`, `src/lib/bar.js`, `src/lib/animals/gator.js`, `flag.js`, `frog.js`, `papers.js`, `src/lib/motion/end.js`, `scripts/pixel-font.mjs`, the components and styles that use them.
- No new package and no file from another host.
