## Why

Each season shows only its accent and gray tones, so the page has two colors in practice. A third, strong color makes a season easy to recognize. As a filled area it is too loud: three such directions were tested and rejected. As light on the things that are there, it is small, and a visitor still sees it immediately.

## What Changes

- A new token `--ray` for each of the 8 sets: one strong color with the same hue in light and dark mode. Winter is ember, spring is violet, summer is lime, autumn is cobalt.
- One rule for all pictures: a low light of the season comes from the lower right. It gives a rim of one cell on the lower right side of a thing, and a Bayer dither that ends after some cells.
- On a dark page it is light. On a light page the floor has no rim, only a wider dither, so it is shade. The name has only the dither in both modes.
- Where it is: the edge of the floor around the clearing and at its lower end, the name, the snake and the floor beside it, each animal, wood and signs, and the edge of a button.
- The shine beside the snake goes with it. It is strong at the head and gone at the tail.
- A press sends one short shine over a button.
- The color is in the still picture of the first paint.

The other 8 tokens of a set do not change.

## What does not have the light

The pond comes from another repository and reads only five tokens, so its stones stay as they are. The land, the leaves, the water and the reflections in the lake have no light, because then too much of a screen is in the color. Text, cards and case study words never have it.

## Amount

The color has 2 to 3 percent of the pixels of the first screen, and 0.3 to 2 percent of a project screen. The first test had 5 to 6 percent, and there the snake was hard to see.

## Impact

`src/content/palettes.json`, `src/lib/season.js`, `src/lib/floor.js`, `scripts/floor-data.mjs`, `public/floor/`, `src/scripts/floor.js`, `src/lib/animals/`, `src/lib/river/paint.js`, `src/lib/motion/end.js`, `src/components/Page.astro`, `src/styles/`, `DESIGN.md`. All checksums of the pictures change, because each animal has the light.
