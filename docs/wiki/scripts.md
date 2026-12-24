# scripts

Code: `scripts/**`

## Purpose

Node scripts for the build and for resumes.

## Interface

- `floor-data.mjs`: draws the still picture of the first screen before each build (npm `prebuild`).
- `png.mjs`: writes a small PNG mask with 1 or 2 bits for each pixel.
- `postbuild.mjs`: runs after `astro build`. It scans `dist/` with `sweep.mjs` and fails the build when it finds a leak or a hidden path.
- `sweep.mjs`: the leak and hidden-path checks. Unit tests use it too.
- `resume.mjs` and `resume-preview.mjs`: build a public resume PDF and make page pictures. They run only when the author makes a resume.
- `skills-data.mjs`: writes `public/work/skills.json`, the index of the router demo.
- `lighthouse-gate.mjs`: runs Lighthouse 3 times on the built site and fails when a median is over its limit. A small proxy adds gzip, because the preview server sends plain text and GitHub Pages does not.
- `look.mjs`: saves pictures of each screen of the built page and of each press in the work section, as an iPhone and as a desktop.
- `mutate.mjs`: puts small faults into files of `src/lib` and checks that the unit tests fail. It works on scratch copies.

## Data and state

They read `src/` and `public/`, and write `public/floor/`, `src/content/floor.json`, `public/resume/` and `dist/`.

## Dependencies

Use [lib](lib.md) (`floor.js`, `snake.js`, `privacy.js`).

## Invariants and gotchas

- `test/mutants-allowed.json` holds the mutants that do the same as the original code, each with a reason. An entry names the full line, so it stops to match when the line changes.
- A finding in the leak sweep stops the deploy.
- Public PDFs must have no phone number and no local paths in their metadata.

Back to the [index](index.md).
