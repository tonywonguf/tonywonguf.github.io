# Design of tonywonguf.github.io

This file gives the rules for each screen of the site. Read it before you change the page. If a rule and the code do not agree, change one of them in the same pull request.

## Purpose

A visitor uses the work of Tony in a few seconds. The page shows, and it does not tell. Mode: Experience (the visitor is inside the work).

Each block must pass these two questions:

1. What can the visitor do here with one tap?
2. Which sentence can go because the action shows it?

## Identity

The site is one pixel world. The same dither, the same cell and the same season tokens draw each living thing in it.

- The snake moves on Spectre tiles, an aperiodic tiling.
- The koi grows from the GitHub activity of Tony.
- About is a hill with 600 papers. A gator grades one by hand, and a script grades the rest. A frog at the pond speaks for Tony.
- The snake is on the first screen and at the end of the page, around the post of the mailbox.
- The main projects are animals that do the work of the tool: a spider, marmots, a saola, a kingfisher and a beaver. The picture shows the rule of the tool. The words are page text beside it.
- The season comes from the date of the visitor. Light and dark mode come from the system.

A new picture uses the same language: whole pixels, a 1 px outline, 2 or 3 solid tones and an 8 by 8 Bayer dither for depth. It never uses a soft blur, a gradient glow or an emoji.

## Tokens

The colors are in `src/content/palettes.json`: 8 sets, 4 seasons in light and dark. The CSS names are `--surface`, `--raised`, `--content`, `--muted`, `--line`, `--accent`, `--on-accent`, `--signal` and `--ray`. The card colors (`--card-*`) come from `src/lib/cardcolors.js`. Never write a color value in a component.

| Token | Use |
|---|---|
| `--content`, `--muted` | Text. Only these two carry small text. |
| `--accent` | The living thing, the primary action and the focus ring. |
| `--signal` | The thing that wants attention: food, a question, a new mark. |
| `--ray` | The light of the season on things. Never an area, never text, never a meaning. |
| `--line`, `--raised` | Edges and quiet plates. |

In some light sets, `--accent` and `--signal` have a contrast of about 3.1 to 1. Use them for marks and large shapes, never for small text.

### The light of the season

One low light comes from the lower right, in the strong color of the season: ember in winter, violet in spring, hot pink in summer, cobalt in autumn. It is the third color of the page, and it is strong because there is so little of it.

- It lies on the lower right side of a thing that is there: a rim of one cell, then a Bayer dither that ends after some cells. It is never a filled area and never a glow.
- On a dark page it is light. On a light page the floor has no rim, only a wider dither, so it is shade. The name has only the dither in both modes.
- It has 2 to 3 percent of the first screen, and about 1 percent of a screen with a project. All seasons are equally strong: `checkTokens()` has a lower and an upper limit for the contrast. If a change brings it to 5 percent, it is too much.
- `shine()` in `src/lib/animals/pixel.js` puts it on a sprite, before the outline. A flat thing like a sign gets only the rim. Thin parts, eyes and white marks get nothing. For a trunk, a branch or the ground that goes on past the picture, use `shineOn()`. For a sprite that is drawn from right to left, use `side = -1`.
- `lightAt()` in `src/lib/floor.js` puts it on the floor.
- In the scenes it is also on the threads of the web at the lower right, the legs of the spider, the wall of each hole in the hill, the rock beside a fall and the logs of the dam. A bundle, a pick and a waiting mark never have it: a visitor must see them first.
- The top of the land, the leaves, the water, the pond and the cards do not have it.
- It moves only with a cause: it goes with the snake, and a press sends it one time over a button.

## Type

One family, Schibsted Grotesk, in weights 400 and 700. The sizes are `--step--1` to `--step-3`. Page text is never pixel text.

The name on the first screen is the one exception. It has six round letters that are drawn for this site (`src/lib/name.js`): one line of even weight with round ends, set in whole cells. The T is the same on both sides, and the g has the tail of the y. The line is 6 cells on a phone and 8 on a large screen, and a capital is 30 or 39 cells high. Do not add a drawing to a letter. Do not use these letters for other words.

The words on a thing of the pixel world have the pixel letters of this site: a key, a card, a book, the signs, the flag and the top bar. They come from one glyph table, `src/lib/letters.js`. `scripts/pixel-font.mjs` makes two small font files from it (`--pixel`, 400 and 700), so the words stay real text.

- One pixel of a letter is one cell: set `font-size: calc(10 * var(--c))`, or a whole number of times that size. Then a capital is 7 cells high. Never use another size, a scale or a blur.
- Keys, signs and books are bold. A sentence on a card is 400 on a phone, so it stays on two lines.
- A word in the cloth of the flag is drawn with `write()`, because it moves with the folds. The same words are in the page for a screen reader.
- A sentence of two lines or more, a field and a measured number keep Schibsted Grotesk.

Headings use sentence case. There is no small label in capitals above a heading.

## Spacing and layout

Use the tokens `--space-1` to `--space-6`, `--wrap` and `--gutter`. Never write a raw spacing value in a layout rule. The left edge of the text is the same on the full page. The first screen is the only exception: its text stands in the middle of a clearing. A block that a finger uses is 44 px high or more.

About is one piece of land. The hill, the words with their keys, the gator and the pond stand on the same ground. An answer comes at the place of the first words, and the keys do not move.

The page has different block shapes. Three equal cards in a row are not a shape that this site uses for new work.

Each window is a `.sheet`: one frame, one bar (`.sheet-bar`) and one part that scrolls. On a phone it has the full screen, and a case study has a panel over its picture. Close is always visible, and the page behind does not scroll. On a small screen the bar shows icons with a name for a screen reader.

The page goes to the edges of the glass. The areas of the notch and the home bar are `--safe-t`, `--safe-r`, `--safe-b` and `--safe-l`. `--gutter` contains the two at the sides, so a block with a gutter is safe. No text is smaller than 12 px, and a text field has 16 px or more. When a visitor sets larger text in the browser, the words grow as far as their place in the pictures.

### The top bar

The bar is a branch of the place with a wood sign for each section, and one sign for the light mode (`src/lib/bar.js`, `src/components/Bar.astro`). It stays at the upper edge while the page goes by. The branch has the tones, the snow, the leaves and the light of the season.

- The sign of the current section falls 3 cells, goes one cell too far, and then hangs still. It has the accent. Its link has `aria-current`. On the first screen no sign is lit.
- The bar is as high as it was before (3.5 rem). The words are the largest thing in it. It has no plate and no blur behind the signs.
- Each sign has a press area of 44 px or more, from the upper edge to its lower side.
- Do not add a fourth word: on a phone of 320 px the row is full.

The first screen is complete at the first paint, without a script and without a GPU.

The first screen is one floor of Spectre tiles from edge to edge. Behind the top bar it ends in whole tiles: the signs hang over an irregular rim, never over a straight line. The words stand in a clearing: near a word, full tiles are gone, along their own edges. No tile is behind a word before the first pulse (see Motion). All lengths there are in cells (`--c`, one pixel of the pixel world), so the words and the tiles grow together. The rows of the text in `site.css` must agree with the boxes in `src/lib/floor.js`. The last item in the row of the links is the feed button: only the small fruit of the season, with no box and no word, in the quiet color of the link icons. It has the colors of the season on hover, focus and press. Its press area is 44 px or more and touches no link, and its name is "Feed the snake" for a screen reader and a mouse. Each art pixel of its fruit is a whole number of screen pixels. A press makes the fruit hop up and brings a new one, in less than 400 ms. The floor uses the accent at 12 to 43 percent. Only the snake and its route have the full accent, and only the food has the signal colour. The light of the season is on the edges of the floor and beside the snake. The top bar is above the floor. The floor ends above the lower edge of a usual screen, so that the heading of the work shows.

## Motion

- A touch gets an answer in the next frame, and in less than 100 ms.
- Motion shows a cause: a thing moves because the visitor or an animal did something. Text does not fade in on scroll.
- Controls move for 120 to 280 ms with `--ease-out`. Sheets use cubic-bezier(0.32, 0.72, 0, 1).
- An animal moves in steps, on whole pixels, at 8 to 12 frames each second for its body. Its path can be smooth.
- A fruit sends a pulse over the tiles of the first screen. A tile moves as one piece and in whole steps: it rises, falls below its place and comes back. It is never a smooth ring. The pulse has only fixed tones of `--accent`, with no dither, and the light of `--ray` is only on the front side of a high tile. Two pulses add up or cancel where they meet. The fruit lies on its tile with no line around the tile.
- The pulse has no hard end. It goes through the clearing, below the words, and it fades before the top bar and before the lower end of the floor. A tile below the words only gets a little lighter, and its lines stay after the first pulse. The words keep 4.5 to 1.
- A demo that nobody uses can play by itself one time. Then it waits. It stops off screen and in a hidden tab.
- The change between light and dark goes over the page tile by tile, from the sun or moon in the top bar (`src/scripts/daybreak.js`). At daybreak the light runs through the joints of the tiles, then each tile opens to its day color. At nightfall the light drains to the button, the last tiles near it glow, and then the sparks come on. A stone has only solid tones between the two modes. The season light is only in the joints and in the last glow, never on a large area. Words never stand on a tile of the wrong mode. The change ends in 1.4 s, and a second press turns it around from where it is.
- The first page of a visit starts with a dim floor, and the same light goes over it from the name outward. The words are complete from the first paint. An input ends it. It does not come again in the same visit.
- With reduced motion, the page shows a complete still picture, and each action goes directly to its result.
- An animation changes only `transform`, `opacity` or a canvas.
- The page is one place, and the scroll goes down through it: the floor, the trees, the marmot ground, the forest, the river, the hill of papers and the lake. Each section goes into the next one by roots, soil, stone or falling water. There is no empty gap between two sections.
- The scroll moves only the layers of the place, with CSS scroll timelines and in whole pixels. The words do not move, do not fade and do not wait. The page never changes the speed or the target of a scroll.
- Words lie on a quiet ground at each scroll position. A scene that builds itself shows the ground behind its words first. No torn edge, no root and no falling water is behind a word or a control.
- The quiet words of the place use `--muted` with 40 percent of `--content`. They have 4.5 to 1 or more on earth, trunks and water in all 8 sets.
- The cursor disturbs the place. On the floor the tiles light up and go out in 1.5 s. Below it, a quick move throws up many leaves, crumbs, drops or sheets, and none of them is over a word, a control or the pond. Without a cursor only a few things fall.
- A sheet opens from the thing that the visitor pressed, and it closes back to it. The visitor can close it before it is open.
- The page ends at the lake. The animals of all scenes wait there with the mailbox. A new main project also gets a place there.

## Voice

The first screen has two lines that Tony wrote: "yapper and engineer." and "authenticity above all else." Keep them.

- One line for each project, then the thing itself.
- Use the words of Tony from his own repositories. Do not add feelings, stories or opinions.
- A label says what a tap does: "Feed it", "Accept", "Hold to talk".
- A demo with recorded or example data says so in a few words, near the demo.
- Page text does not follow the rules for simple technical English. The documents in this repository do.

## What this site never does

- It does not show a number that the visitor cannot see work or open at its source.
- It does not show an invented result as real.
- It does not name an employer, a private project, a family member or a place of work.
- It shows no photo of a person.
- It loads no script from another host.
- It does not take the scroll away from the visitor.
- It does not make the visitor wait: no loader, no intro, no cookie box.
