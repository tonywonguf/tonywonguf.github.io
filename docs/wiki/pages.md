# pages

Code: `src/pages/**`

## Purpose

The routes of the static site: the home page, one review page, one page for each resume variant, `robots.txt` and `sitemap.xml`.

## Interface

- `index.astro`: the main page. It renders the main variant with the `Page` component.
- `p/`: the review page, which has a hidden address.
- `r/[slug].astro`: one page for each role variant.
- `about/[still].png.ts`: the first picture of the 600 papers (two layouts) and of the frog, for each season set.
- `deep/[still].png.ts`: the layers of the place behind the page, for each layout and season set. A role page has cards, so it shows only the lake at the end.
- `work/[still].png.ts`: the first picture of each animal scene, for each layout and season set.
- `robots.txt.ts`, `sitemap.xml.ts`: the generated files for crawlers.

## Data and state

Variants and work cards come from `src/content/` and `src/variants/` through `src/lib/load.js`.

## Dependencies

Use [lib](lib.md) and the components in `src/components/`. Built by Astro (see [config](config.md)).

## Invariants and gotchas

- Hidden pages must stay out of `sitemap.xml` and `robots.txt`. The leak sweep checks the build.

Back to the [index](index.md).
