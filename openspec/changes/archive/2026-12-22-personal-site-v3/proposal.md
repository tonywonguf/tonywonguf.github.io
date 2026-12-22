# Proposal: personal-site-v3

## Why

The current site (tag `old-site-2026-12-07`) is a long single page with a turkey and a planet. Tony wants one minimal site with an award-level finish. A visitor must know in 30 seconds who Tony is and see his three lead projects. The site must also grow: new tools, new repositories, role-specific versions and resume versions. The decisions are D1 to D26 in Murmel task a4955d03.

## What Changes

- Rebuild the site with Astro (static output) on GitHub Pages. three.js loads only after the first paint.
- One signature: a snake that an engine plays without end on a field of Spectre aperiodic monotiles, drawn with an 8x8 Bayer ordered dither.
- Three work cards (Kumodesu, Murmel, saola) with particle visuals, a small 3D tilt and an in-page case study.
- A resume modal with resume versions, a manifest and version metadata in each PDF.
- Role variants: one config file per variant, on hidden noindex paths.
- Seasonal token sets (4 seasons x light and dark), a light/dark toggle and a hidden palette review page.
- The daily build keeps working: it fills "More work" from public repositories with the topic `portfolio` and keeps a slot for the koi pond.
- **BREAKING**: the old turkey, planet and router demo are removed. The old site stays in tag `old-site-2026-12-07`.

## Labelled goals

- G1 30-second clarity: name, one line, resume, contacts; the top of the first card shows at the fold.
- G2 Signature: Spectre-tile snake played by a safe engine, Bayer-dithered, strong in the hero (strongest on the right), faint behind the work; the cursor lights nearby tiles.
- G3 Depth: 3 parallax layers (snake far, particle visuals mid, text near), small amplitude, no fisheye.
- G4 Work cards: three.js cards that tilt and lift; one particle visual per project; click opens an in-page case study.
- G5 Resume: flush modal, open in a new tab, download as TonyWong_Resume.pdf; versions in PDF metadata and a manifest.
- G6 Role variants: one config file per variant; hidden noindex paths; general work items.
- G7 Seasons and modes: 4 x 2 token sets, season from the visitor date, system default plus toggle, palette review page.
- G8 Koi pond slot in About (the pond itself is task add5a5dd).
- G9 Performance: LCP under 1 s, Lighthouse 100 x 4, under 100 KB JS before three.js; phones get a lower-resolution snake and flat cards; reduced motion gets a still frame.
- G10 Accessibility: WCAG AA in every palette, keyboard paths, visible focus, labels.
- G11 Privacy: email assembled by script; no phone, address, EXIF or local paths in the output.
- G12 Craft: apple-design review with no Critical or High finding; break-ui pass.
- G13 Analytics: GoatCounter behind one config value, cookieless.

## Capabilities

### New Capabilities
- `spectre-snake-field`: the Spectre tiling, its adjacency graph, the safe snake engine and the dithered background renderer.
- `work-cards`: general work items, the 3D cards with particle visuals, the case study and the "More work" list.
- `resume-delivery`: the resume modal, the manifest and the PDF metadata.
- `role-variants`: variant config files and hidden variant pages.
- `season-themes`: token sets per season and mode, season choice, toggle and the palette review page.
- `site-privacy`: contact links, email assembly, metadata sweep and analytics.
- `site-quality`: performance budget, accessibility and motion rules.

### Modified Capabilities
- none (the repository had no OpenSpec specs).

## Impact

- New stack: Astro, three.js, vitest, Playwright (dev only), pdf-lib (build only).
- `.github/workflows/pages.yml` changes to the Astro build. It stays daily (cron).
- Nothing deploys from this change: the work stays on branch `claude/site-v3` until Tony says yes.
