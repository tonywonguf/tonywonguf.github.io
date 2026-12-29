## Why

A tap on the floor lit up rings of tiles, one ring at a time. Two rings did not meet: each one ran as if the other was not there. The owner wants water: rings that go out, cross and affect each other.

## What Changes

- The floor gets one height field: a grid with one node for each 2 x 2 cells, stepped with the wave equation and damping (`src/lib/water.js`, no DOM). Each fruit pushes on the same field, so two waves add up and cancel without a rule for it.
- A fruit lands and bobs: a crisp first ring, then smaller ones.
- The waves run around the clearing of the words and come back softly from it. The snake slows them down. The fruit and the snake float on them by a cell.
- The floor shows the water with its own cells: light of the season on the side of a wave that faces the light, shade on the other side, and the lines of the tiles bend a little. All of it is dithered. No cell in the clearing changes.
- While the snake runs to a fruit of a visitor, its head leaves a faint wake.
- The water stops by itself, and still water costs no work.
- With reduced motion there is no wave: the tile of the fruit and the tiles beside it get one soft light that goes out.
- The rings of tiles (`look.lit`) go away.

## Impact

`src/lib/water.js` (new), `src/lib/floor.js`, `src/scripts/floor.js`, `README.md`, `DESIGN.md` and the tests. No new package, no new color token.
