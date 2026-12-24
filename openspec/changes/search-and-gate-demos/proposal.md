## Why

Two more public projects, miltoast and harness-loop, need a small working piece on the site. Their logic comes first, with no page work.

## What Changes

- miltoast: the unchanged exact search core in C runs in the browser as a WebAssembly module under 12 KB gzip. A script builds it from a checkout and writes its commit next to it.
- harness-loop: the statistics and the decision for one fix, ported to JavaScript with the same random numbers. A function draws trials for a fix with a known effect.

## Impact

`scripts/miltoast-wasm/`, `public/work/miltoast.wasm`, `public/work/miltoast.json`, `src/lib/vectors.js`, `src/lib/gate.js`, unit tests. No page uses them yet.
