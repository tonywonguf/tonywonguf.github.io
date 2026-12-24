## Why

The first paint shows text on an empty screen. The tile field with the snake comes 1.5 to 3 seconds later, because it waits for the load event, idle time, a worker and the shaders. On a phone, an empty band stays under the links. When the field comes, the visitor can only look at it.

## What Changes

- The first HTML and CSS contain the still picture of the field: the tiles, the snake and its food, in the colors of the season and the mode. It needs no script and no GPU.
- The living field takes over in the same place with the same picture.
- A tap on a tile puts food there, and the snake goes for it. A button does the same for the keyboard.

## Pass rule

Three different versions compete with the live page. Fresh judges see them with no labels and in both orders. A version replaces the live first screen only if it wins in both orders.

## Result

Version B, one floor of tiles with a clearing for the words, won against the live page and against the two other versions: 6 of 6 judges, in both orders.

## Impact

`src/components/Page.astro`, `src/components/Fruit.astro`, `src/styles/site.css`, `src/lib/floor.js`, `src/lib/snake.js`, `src/scripts/floor.js`, `src/scripts/boot.js`, `scripts/floor-data.mjs`, `scripts/png.mjs`, and the tests. The old field, its worker, its data file and their tests are gone.
