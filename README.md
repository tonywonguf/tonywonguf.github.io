# Tony Wong’s personal site

Signal is a static portfolio with a résumé, case studies, and a list of public GitHub repositories. The text and links work without JavaScript. The script reveals the hero matrix, changes the project artwork as you scroll, and opens the divider above About. With reduced motion, the artwork stays still.

## Build and preview

Use Node.js 20 or later. The site build has no npm dependencies.

- `npm run build:offline` builds `dist/` from `content/site.json` and the saved repository list in `data/repos.json`.
- `npm test` builds offline and checks the page, the repository filter, and the public résumé.
- `npm run preview` builds offline and serves the site at `http://localhost:8000`.

`npm run build` refreshes the repository list from GitHub. The GitHub Pages workflow builds and publishes `dist/` on pushes to `main` and on a daily schedule.

## Edit the site

Edit `content/site.json` to update the page and `llms.txt`. The four Signal artwork PNGs live in `assets/` and the build copies them as-is. The fonts and PDF résumé also live there. Keep email addresses, phone numbers, and links to private repositories out of the public site and résumé.
