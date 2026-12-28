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
- About is a hill with 600 papers. An otter grades one by hand, and a script grades the rest. A frog at the pond speaks for Tony.
- The main projects are animals that do the work of the tool: a spider, marmots, a saola, a kingfisher and a beaver. The picture shows the rule of the tool. The words are page text beside it.
- The season comes from the date of the visitor. Light and dark mode come from the system.

A new picture uses the same language: whole pixels, a 1 px outline, 2 or 3 solid tones and an 8 by 8 Bayer dither for depth. It never uses a soft blur, a gradient glow or an emoji.

## Tokens

The colors are in `src/content/palettes.json`: 8 sets, 4 seasons in light and dark. The CSS names are `--surface`, `--raised`, `--content`, `--muted`, `--line`, `--accent`, `--on-accent` and `--signal`. The card colors (`--card-*`) come from `src/lib/cardcolors.js`. Never write a color value in a component.

| Token | Use |
|---|---|
| `--content`, `--muted` | Text. Only these two carry small text. |
| `--accent` | The living thing, the primary action and the focus ring. |
| `--signal` | The thing that wants attention: food, a question, a new mark. |
| `--line`, `--raised` | Edges and quiet plates. |

In some light sets, `--accent` and `--signal` have a contrast of about 3.1 to 1. Use them for marks and large shapes, never for small text.

## Type

One family, Schibsted Grotesk, in weights 400 and 700. The sizes are `--step--1` to `--step-3` and `--step-name`. Pixel text is for things inside the pixel world, for example a label on a sign. Page text is never pixel text.

Headings use sentence case. There is no small label in capitals above a heading.

## Spacing and layout

Use the tokens `--space-1` to `--space-6`, `--wrap` and `--gutter`. Never write a raw spacing value in a layout rule. The left edge of the text is the same on the full page. The first screen is the only exception: its text stands in the middle of a clearing. A block that a finger uses is 44 px high or more.

About is one piece of land. The hill, the words with their keys, the otter and the pond stand on the same ground. An answer comes at the place of the first words, and the keys do not move.

The page has different block shapes. Three equal cards in a row are not a shape that this site uses for new work.

The first screen is complete at the first paint, without a script and without a GPU.

The first screen is one floor of Spectre tiles from edge to edge. The words stand in a clearing: near a word, full tiles are gone, along their own edges. No tile is behind a word. All lengths there are in cells (`--c`, one pixel of the pixel world), so the words and the tiles grow together. The rows of the text in `site.css` must agree with the boxes in `src/lib/floor.js`. The floor uses the accent at 12 to 43 percent. Only the snake and its route have the full accent, and only the food has the signal colour. The top bar is a plain strip above the floor. The floor ends above the lower edge of a usual screen, so that the heading of the work shows.

## Motion

- A touch gets an answer in the next frame, and in less than 100 ms.
- Motion shows a cause: a thing moves because the visitor or an animal did something. Text does not fade in on scroll.
- Controls move for 120 to 280 ms with `--ease-out`. Sheets use cubic-bezier(0.32, 0.72, 0, 1).
- An animal moves in steps, on whole pixels, at 8 to 12 frames each second for its body. Its path can be smooth.
- A demo that nobody uses can play by itself one time. Then it waits. It stops off screen and in a hidden tab.
- With reduced motion, the page shows a complete still picture, and each action goes directly to its result.
- An animation changes only `transform`, `opacity` or a canvas.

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
