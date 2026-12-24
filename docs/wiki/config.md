# config

Code: `astro.config.mjs`, `playwright.config.js`, `vitest.config.js`

## Purpose

Settings of the build and the test tools.

## Interface

- `astro.config.mjs`: a static site for `https://tonywonguf.github.io`, with inline stylesheets and no dev toolbar.
- `vitest.config.js`: unit tests are `test/unit/**/*.test.js` (`npm test`).
- `playwright.config.js`: end-to-end tests are in `test/e2e`. They run on a preview server at port 4321 (`npm run e2e`). `BROWSER=webkit` selects WebKit. Chromium is the default and uses software GL.

## Data and state

None.

## Dependencies

See [lib](lib.md) and [pages](pages.md) for the code under test.

## Invariants and gotchas

- The end-to-end tests need `npm run build` first, because they use the preview server.
- `.github/workflows/gate.yml` runs all checks on each pull request: unit tests, browser tests in Chromium and WebKit, the speed gate and the mutation run. Its job `look` saves pictures and a video of the page on a WebKit iPhone (artifact `look`). It tests nothing.
- The browser tests use one worker, because some of them measure time. `fullyParallel` is on only so that `--shard` can divide the one test file.
- Merging to `main` deploys the site (workflow `pages.yml`). The browser tests run there again in five parallel parts, and a failure stops the deploy.

Back to the [index](index.md).
