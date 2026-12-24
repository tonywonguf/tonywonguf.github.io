## Why

Each work card is a picture, a paragraph and a number with a long label. The visitor reads about a tool and never uses it. On a phone, the three cards take about 1,900 px of scroll.

## What Changes

- Each of the three main projects gets a small working piece of the tool. The visitor starts it with one tap.
- Kumodesu: the visitor types or picks a prompt, and the keyword mode of the real router picks from 156 public skills in the browser.
- Murmel: agents claim tasks on a small board. The visitor adds a task, answers a question and accepts work. The columns follow the rules of Murmel.
- saola: heard text goes through the real phrase rules in the browser. The clean text is a recorded output of the real cleanup model, and the page says so.
- The number and its label leave the front of the card. The case study keeps its text and its source link.

## Pass rule

Three different versions compete with the live page. Fresh judges see them with no labels and in both orders. A version replaces the live section only if it wins in both orders.

## Impact

`src/components/Page.astro`, `src/styles/site.css`, `src/lib/router.js`, `src/lib/phrases.js`, `src/lib/board.js`, `public/work/`, the browser tests of the cards.
