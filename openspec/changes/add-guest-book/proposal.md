## Why

The end of the page is empty and repeats the links of the first screen. The owner wants a small guest book: a visitor can interact with it and leave a permanent mark.

## What Changes

- A visitor makes one small pixel mark in the world of the page, with an optional short name and an optional line of 80 characters or less.
- The mark is there at once, after a reload, and for each other visitor after an automatic check.
- A store on Cloudflare Pages and D1 keeps the marks. The daily build puts them into the page, so the page is complete when the store does not answer.
- The owner can hide a mark and show it again with one command. Nothing deletes a mark.
- `docs/guest-book.md` is the contract.

## Pass rule

Three different versions compete with each other in a blind pick, in both orders. The best one goes live after the gate.

Result: version C, the burrow, won 4 of 4 judgments in both orders: 76 and 72 points over version A, 66 and 64 over version B.

## Impact

`docs/guest-book.md`, `src/lib/mark.js`, `server/guest/`, `scripts/guest.mjs`, the daily build, and the end of the main page: `src/components/Burrow.astro`, `src/lib/burrow.js`, `src/lib/guestbook.js`, `src/scripts/burrow.js` and `src/styles/burrow.css`.

Undo: `git revert -m 1 SHA` of the merge. For the page only, empty `guestStore` in `src/content/site.json`.
