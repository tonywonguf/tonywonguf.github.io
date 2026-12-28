## Why

Two more public projects, miltoast and harness-loop, need a small working piece on the site. The page runs their real logic.

## What Changes

- miltoast: the unchanged exact search core in C runs in the browser as a WebAssembly module under 12 KB gzip. A script builds it from a checkout and writes its commit next to it.
- harness-loop: the statistics and the decision for one fix, ported to JavaScript with the same random numbers. A function draws trials for a fix with a known effect.
- The page: a kingfisher gets the nearest 20 of 2,000 fish, and a beaver tests each fix. Each project says in one line what it is.

## Impact

`scripts/miltoast-wasm/`, `public/work/miltoast.wasm`, `public/work/miltoast.json`, `src/lib/vectors.js`, `src/lib/gate.js`, unit tests. The page shows both as one river: `src/components/River.astro`, `src/scripts/river.js`, `src/styles/river.css`, `src/lib/river/`, `src/content/river.json`.
