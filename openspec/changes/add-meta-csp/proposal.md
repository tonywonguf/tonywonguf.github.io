## Why

The live site sends HSTS only. GitHub Pages cannot send headers, so an injected script has no second barrier.

## What Changes

- The build adds a Content-Security-Policy meta tag to each page, with a hash for each inline script.
- The pull request runs the build and the browser tests. It does not deploy.
- Not possible here: `X-Content-Type-Options: nosniff` and `frame-ancestors` work only as HTTP headers. GitHub Pages sends none.

## Impact

`src/lib/csp.js`, `scripts/postbuild.mjs`, `.github/workflows/pages.yml`.
