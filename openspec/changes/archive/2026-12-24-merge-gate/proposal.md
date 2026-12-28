## Why

The browser tests run only after a merge, and only in Chromium. WebKit, the speed limits and the mutation run depend on a person who starts them on a laptop.

## What Changes

- A workflow runs on each pull request: unit tests and build, the browser tests in Chromium and WebKit, Lighthouse, and a mutation run on the changed logic files.
- A script checks the speed limits on the built site.
- A script makes the mutants and gives the score.

## Impact

- Affected specs: site-quality
- Affected code: `.github/workflows/gate.yml`, `playwright.config.js`, `scripts/lighthouse-gate.mjs`, `scripts/mutate.mjs`, `test/unit/`
