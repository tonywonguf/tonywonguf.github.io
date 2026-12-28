## Why

The scenes of the page work well, but the space between them is empty. Each section stops, and the next section starts with no connection. The page answers a cursor only in some places.

## What Changes

The page gets seven details of motion, in the language of the pixel world:

1. Section transitions: each section goes into the next section.
2. Page transitions: a case study, the resume and each other page open from the thing that the visitor pressed.
3. Parallax: the layers of the world move at different speeds.
4. Scroll animations: parts of the world build themselves when they come into view.
5. Cursor interactions: the world reacts to the cursor.
6. Media showcase: each scene has its own entrance.
7. Micro interactions: each control answers to hover, focus and press.

## Pass Rule

- Fresh judges compare the new page and the live page with no labels, in both orders. The new page must win in both orders.
- The speed gate of the repository stays green: 98 or more in the four mobile Lighthouse scores.
- Text is always readable. It does not wait for a scroll animation.

## Impact

New files for the motion in `src/lib/`, `src/scripts/` and `src/styles/`. Small changes in `Page.astro`, `boot.js` and `DESIGN.md`.
