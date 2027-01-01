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
- The browser tests use one worker, because some of them measure time. `fullyParallel` is on only so that `--shard` can divide a test file. The workflows give each part a share of the tests (`PWTEST_SHARD_WEIGHTS`), so that the parts take the same time. If one part gets much slower than the others, measure the tests again and change the shares.
- The browser jobs run in the image of Playwright (`mcr.microsoft.com/playwright`). It has the browsers and their system libraries, so no job waits for a package mirror. When Playwright gets a new version, change the version of the image too; `test/unit/ci.test.js` checks it.
- Merging to `main` deploys the site (workflow `pages.yml`). The browser tests run there again in five parallel parts, and a failure stops the deploy.
- In `pages.yml`, only the job `deploy` can publish. The prgate job can write to pull requests, and its tools can reach its tokens, so the tools have fixed versions and the checkouts keep no token on the disk. Actions have fixed versions. `test/unit/ci.test.js` checks it.

Back to the [index](index.md).
