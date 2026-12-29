## Why

The owner says that the change between the light and the dark mode is too immediate, and he wants a beautiful transition. He also says that the tiles stop too abruptly at the top bar, and that the page only loads as it is, with no entrance.

All three are the same thing: the tiles of the floor and the light of the season.

## What Changes

- **The rim at the top bar.** The floor goes on behind the top bar and ends there in whole tiles, with the light of the season in the notches. The signs hang over this rim. The straight line goes away.
- **Daybreak and nightfall.** A press of the sun or the moon sends a front over the page, tile by tile. The light runs through the joints first, then each stone takes solid tones between the two modes. To light, the front starts at the button. To dark, the light goes back to the button, the last stones stay warm like embers, and some sparks come on. A second press turns the front around from where it is. When the system changes the mode, and with reduced motion, the page has a plain soft change.
- **The entrance.** The first page of a visit starts with a dim floor. The light comes out from below the name, the rim of the block has it first, and then the snake starts. The words are there from the first paint.
- **Room for it.** The two files of the text font have only the characters that the page uses. That is 9.8 KB less in the first load.

## How

Three ways were tried for the front: dither of the light of the season, dither of the two modes, and solid tones for each tile. The dither is noise at a strong contrast, so the solid tones stay.

The browser keeps a picture of the old mode (a view transition) and the page below it changes at once. The open tiles are a clip path on the new page, in whole cells. A canvas on top has the tones, and it draws the floor that waits in the old colors, so the snake goes on. A mask on each element was no option: the page has many canvases, and text would change at a wrong time.

## Impact

`src/lib/daybreak.js` and `src/scripts/daybreak.js` (new), `src/lib/floor.js`, `src/lib/pulse.js`, `src/lib/spectre.js`, `src/lib/headscript.js`, `src/scripts/floor.js`, `src/scripts/boot.js`, `src/styles/site.css`, `scripts/floor-data.mjs`, `scripts/postbuild.mjs`, `public/fonts`. No new package. Each part is a commit of its own, so `git revert` can undo one.
