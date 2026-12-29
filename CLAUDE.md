# Rules for agents in this repository

This repository is public, and each merge to `main` goes live on https://tonywonguf.github.io. Read `DESIGN.md` before a change to the page, and `README.md` for how the parts work.

## Commands

| Command | Use |
|---|---|
| `npm ci` | Installs the packages. |
| `npm test` | Component tests. |
| `npm run build` | Build and leak sweep. Use `npm run build:offline` with no network. |
| `npm run preview` | Serves `dist/` on port 4321. |
| `npm run e2e` | Browser tests. `BROWSER=webkit npm run e2e` starts WebKit. |
| `node scripts/lighthouse-gate.mjs` | The speed gate. CI starts it. |
| `node scripts/mutate.mjs FILE...` | Mutation run on logic files. CI starts it for the changed files. |

## Before a merge

1. Make an OpenSpec change in `openspec/changes/` before the code. Archive it when the change is merged.
2. A change to the page comes with component tests, browser tests for the new action and a mutation run of 80 percent or more. If a mutant survives, add a test or write the reason.
3. The browser tests must pass in Chromium and WebKit at 390 px and on a desktop. Test each action with a finger, a mouse and the keyboard.
4. The mobile speed gate: 98 or more in the four Lighthouse scores, largest paint under 1.2 s, blocking time 50 ms or less, first load under 100 KB.
5. A window or a wide block must pass `test/e2e/fit.spec.js`: 320 px and up, portrait and landscape, with a notch, and with larger text.
6. If a thing moves with the scroll, test it with a fling of 3000 to 6000 px/s.
7. After the merge, wait for the `pages` run and look at the live page at 390 px.

The undo for a merge is `git revert -m 1 SHA`.

## Public repository

- Never write a private project, an employer, a phone number, a street address, a local path or a secret in a file, a commit message or a pull request.
- Facts come only from the public repositories of tonywonguf and from the PDF files in `public/resume`.
- Commit with the noreply address of the owner.
- No new npm package and no script from another host. Write the code, or use what is installed.

## Code

- Logic goes in `src/lib/` as pure functions with tests. Files in `src/scripts/` only connect it to the page.
- `src/scripts/boot.js` is the only script before the first paint. Load each heavy part when it comes near the view.
- Colors, sizes and spacing come from the tokens in `DESIGN.md`.
- If you repeat an element on two screens, make one component.
- Build nodes with `createElement` and `textContent`. Do not use `innerHTML`.
