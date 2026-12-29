## Why

The owner saw the water live. It looks too much like water, and it stops hard at the edge of the clearing. He wants a pulse that belongs to the tiles and that spreads around, as if the block with his name had tiles too. He also wants a more stylized lettering for his name.

He saw three pulses and four letterings on the real page. He chose the pulse that goes through the clearing, and the round letters of one lettering without its drawing of a snake.

## What Changes

- A fruit sends a pulse from tile to tile. The time of each tile comes from the way along its neighbors. A tile moves as one piece and in whole steps: it rises, falls below its place and comes back.
- The clearing has tiles too. A pulse goes on below the words. Tiles below the words only get a little lighter, and their lines stay. The words keep a contrast of 4.5 to 1.
- The pulse fades before the top bar and before the lower end of the floor. At the sides it goes out of the screen.
- The name has six letters of its own, drawn as lines of even weight and set in cells. The build makes a font of about 0.5 KB from them, and the name stays text.
- The water (`src/lib/water.js`) goes away.

## Impact

`src/lib/pulse.js` and `src/lib/name.js` (new), `src/lib/water.js` (removed), `src/lib/floor.js`, `src/scripts/floor.js`, `src/scripts/boot.js`, `src/styles/site.css`, `scripts/pixel-font.mjs`, `scripts/floor-data.mjs`, `scripts/png.mjs`. No new package. The undo is a revert of the merge.
