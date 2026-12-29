## Why

On a phone the window of the resume does not fit. The browser of an iPhone says that it can show a PDF, so the page puts the PDF in a frame. There it is cut off, and nobody can scroll or zoom it. The bar with "Open in new tab" and "Download" is too wide, and it presses the Close button. A check of the page and of its windows at 21 sizes, in WebKit and Chromium, found more faults of the same type.

## What Changes

- One window for the page: the resume and the case studies use the same frame, the same bar and the same rules for the edges of the screen, the scroll and the Close button.
- The resume fills the screen of a phone. It shows the pictures of its pages, not a frame. The page has the width of the screen. A tap or two fingers make it larger, and Close stays in its place.
- The bar of a window has icons with names for a screen reader when the words do not fit.
- The page behind an open window does not scroll.
- A phone that turns while a case study is open gets a picture that fills the new screen.
- On a small phone in landscape, a case study stands beside its picture and has the full height.
- The page goes to the edges of the glass. Words and controls stay away from the notch and the home bar.
- No text is smaller than 12 px. The controls in the windows are 44 px high or more.

The look of the page on a desktop does not change.

## How we test a window that has no resume now

The site has no resume at this time. `scripts/resume-fixture.mjs` builds the site with a made-up resume in a scratch copy and serves it for the browser tests. Nothing of the sample gets into `dist/`.

## Impact

`src/components/Page.astro`, `src/layouts/Base.astro`, `src/styles/`, `src/scripts/boot.js`, `src/scripts/motion.js`, a new `src/scripts/pages.js` with its logic in `src/lib/pages.js`, `src/lib/motion/step.js`, `scripts/resume-preview.mjs`, `test/e2e/fit.spec.js`.
