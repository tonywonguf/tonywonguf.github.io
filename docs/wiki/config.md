# config

Code: `astro.config.mjs`, `playwright.config.js`, `vitest.config.js`

## Purpose

Settings of the build and the test tools.

## Interface

- `astro.config.mjs`: a static site for `https://tonywonguf.github.io`, with inline stylesheets and no dev toolbar.
- `vitest.config.js`: unit tests are `test/unit/**/*.test.js` (`npm test`).
- `playwright.config.js`: end-to-end tests are in `test/e2e`. They run on a preview server at port 4321 with software GL (`npm run e2e`).

## Data and state

None.

## Dependencies

See [lib](lib.md) and [pages](pages.md) for the code under test.

## Invariants and gotchas

- The end-to-end tests need `npm run build` first, because they use the preview server.
- Merging to `main` deploys the site (workflow `pages.yml`).

Back to the [index](index.md).
