## Why

A tap on the floor lit up rings of tiles, one ring at a time. Two rings did not meet: each one ran as if the other was not there. The owner wants water: rings that go out, cross and affect each other.

## What Changes

- The floor gets one height field: a grid with one node for each 2 x 2 cells, stepped with the wave equation and damping (`src/lib/water.js`, no DOM). Each fruit pushes on the same field, so two waves add up and cancel without a rule for it.
- A fruit lands and bobs: a crisp first ring, then smaller ones.
- The waves run around the clearing of the words and come back softly from it. The snake slows them down. The fruit floats on them by a cell.
- The floor shows the water in three fixed tones of its own accent: a high wave, a wave and a low place. There is no dither in the water and no light of the season. A ring covers the lines between the tiles, so it is one curve. No cell in the clearing changes.
- A cell needs less height to keep its tone than to get it, and it waits 4 steps before it turns back. So no cell goes on and off for one frame.
- The fruit lies on its tile without a line around the tile. The still picture shows the same.
- The crumbs of the route never show before the route starts. Before this change the full route could show for one frame.
- The file of the water loads when a visitor comes near the floor or the button, not with the page. The first fruit can come before it: its ring starts when the file is there. When the load fails, the snake gets its fruit and no ring runs.
- The build puts the parts of the live floor into one file, because they always load together. This makes the first load smaller.
- The water stops by itself, and still water costs no work.
- With reduced motion there is no wave: the tile of the fruit and the tiles beside it get one soft light that goes out.
- The rings of tiles (`look.lit`) go away.

## Impact

`src/lib/water.js` (new), `src/lib/floor.js`, `src/scripts/floor.js`, `README.md`, `DESIGN.md` and the tests. No new package, no new color token.
