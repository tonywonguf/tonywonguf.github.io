# scripts

Code: `scripts/**`

## Purpose

Node scripts for the build and for resumes.

## Interface

- `field-data.mjs`: writes `public/field.json` before each build (npm `prebuild`).
- `postbuild.mjs`: runs after `astro build`. It scans `dist/` with `sweep.mjs` and fails the build when it finds a leak or a hidden path.
- `sweep.mjs`: the leak and hidden-path checks. Unit tests use it too.
- `resume.mjs` and `resume-preview.mjs`: build a public resume PDF and make page pictures. They run only when the author makes a resume.

## Data and state

They read `src/` and `public/`, and write `public/field.json`, `public/resume/` and `dist/`.

## Dependencies

Use [lib](lib.md) (`spectre.js`, `privacy.js`).

## Invariants and gotchas

- A finding in the leak sweep stops the deploy.
- Public PDFs must have no phone number and no local paths in their metadata.

Back to the [index](index.md).
