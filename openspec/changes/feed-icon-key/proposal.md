## Why

The button that feeds the snake had too many words: "Feed the snake", "or tap a tile" and "N tiles long". The full snake also became short too fast: 19 moves, about 4.5 seconds.

## What Changes

- The button is only the small fruit of the season, with no box. It is the last item in the row of the links, in their quiet color, with the colors of the season on hover, focus and press. Its name stays "Feed the snake" for a screen reader, and a mouse gets the same words as a title.
- The words beside the button go away, and the code that wrote them.
- A press shows an action: the fruit hops up, and a new fruit comes in. It takes less than 400 ms. With reduced motion nothing moves.
- The full snake becomes short one tile at a time, one tile each 34 moves, and it stops at half of the full length. That is about 1.5 to 2 minutes. A meal and a lost tile never come in the same move.
- The floor records the number of meals, the number of foods from the visitor and the length in data attributes. The browser tests read them.

## Impact

`src/components/Page.astro`, `src/styles/site.css`, `src/lib/floor.js` (the clearing around the words), `src/lib/snake.js`, `src/scripts/floor.js`, `src/scripts/boot.js`, `src/content/floor.json`, `README.md`, `DESIGN.md` and the tests.

A screen reader no longer hears the length of the snake after a press.
