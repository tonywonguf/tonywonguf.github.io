# Design: personal-site-v3

## Context

- Old site: plain Node build, one page, daily GitHub Action (cron 09:17 UTC) that reads public repositories. Tag `old-site-2026-12-07` keeps it.
- Reference look: Playground card site-dir-signal (obsidian surface, cream text, pale green accent, Schibsted Grotesk, particle visuals).
- A Spectre generator exists on branch `claude/spectre-bg` (from C. S. Kaplan's reference program). This change reuses it.
- Budget: LCP under 1 s, Lighthouse 100 x 4, under 100 KB JS before three.js.

## Goals / Non-Goals

**Goals:** G1 to G13 in proposal.md.

**Non-Goals:** the koi pond itself (task add5a5dd), final copy (task 1bd9c380), role resumes (task 32512a78), Tony's final 8 palettes, a domain, a deploy.

## Decisions

1. **Astro static output.** Zero JS by default. Pages: `/`, `/r/<slug>/` per variant, a hidden palette review page. Alternative: keep the hand-made Node build. Rejected: variants, layouts and data files are simpler with Astro routes and content data.
2. **Content in data files.** `src/content/site.json` (person), `src/content/work/*.json` (work items), `src/variants/*.json` (one file per variant), `src/content/palettes.json` (token sets), `public/resume/manifest.json`. Another agent edits copy without code.
3. **Spectre tiling at build time.** Node computes the tiling (level 4), keeps a patch, builds the adjacency graph from shared unit edges (edge midpoints, rounded) and writes a compact JSON (tile transforms and neighbour lists). The client does not run the substitution. Alternative: compute in the browser. Rejected: start-up work.
4. **Snake policy: tail reachability invariant.** After every move there must be a path from the head to the tail through free tiles. The engine takes the safe move that is closest to the food. A move that eats grows the snake only if the grown state keeps the invariant; else the food is eaten without growth. Proof sketch: if the snake does not grow, the first step of a shortest path to the tail keeps the invariant (the old tail tile is free after the move and is next to the new tail). So a safe move always exists and the snake never dies. A length cap keeps it readable. Alternative: a Hamiltonian cycle on the Spectre graph. Rejected: finding one on an irregular graph is NP-hard in general and a heuristic search can fail on a given patch; the invariant gives the same guarantee and looks smarter. A test runs 100k steps and checks the invariant and no self-collision at every step.
5. **Field renderer: raw WebGL2, low resolution.** One canvas, fixed behind the page, at 1/3 (desktop) or 1/4 (phone) of CSS pixels, scaled with `image-rendering: pixelated`. A tile id map is drawn once with instanced triangles (one ear-clipped Spectre template). Per frame, one full-screen pass reads the tile id, the tile state texture (snake, food, trail, cursor glow) and a strength mask (strong on the right of the hero, faint below), then applies the 8x8 Bayer threshold. Off pixels are transparent, so the page color shows. No three.js here: smaller code, faster start.
6. **Cards: DOM card plus one shared three.js renderer.** Each card is a real `<button>` with crisp text. Its visual area is a canvas. One offscreen three.js renderer draws each card scene (a card plate with an edge sheen and a particle visual: bars, network, waveform) and copies it to the card canvas. The plate tilts and lifts toward the pointer in 3D; the particles float above the plate (the mid parallax layer). Phones and reduced motion get a flat plate and a still frame.
7. **Tokens.** CSS custom properties per `[data-season][data-mode]`, generated from `palettes.json` at build time. An inline script in the head sets season (from local date, Northern Hemisphere: Mar-May spring, Jun-Aug summer, Sep-Nov autumn, Dec-Feb winter) and mode (localStorage, else `prefers-color-scheme`) before the first paint, so there is no flash.
8. **Variants.** `src/variants/<id>.json` holds role id, slug, resume version, project order, hero line and About. `main` renders `/`; each other variant renders `/r/<slug>/` with `noindex,nofollow`. The sitemap lists only `/`. robots.txt does not name variant paths.
9. **Resume.** The build copies PDFs from `public/resume/`. `scripts/resume.mjs` builds the public PDF from the LaTeX source in a temp folder, removes the phone line, and sets metadata with pdf-lib (title, subject = role, keywords = version id, author = Tony Wong, no creator paths).
10. **Email.** The page has no address in its HTML. A script joins parts (user, domain) into a `mailto:` link on load. Without script, the link text says to use LinkedIn.
11. **Daily build.** `src/lib/repos.ts` reads public repositories with the topic `portfolio` (GitHub API at build time, cached file offline) for "More work". The About section has a koi slot that imports `/koi/pond.js` near the screen if that file exists.

## Tested assumptions

- A1 The Spectre patch has shared unit edges only (edge-to-edge): tested by counting edge matches (each interior edge in exactly 2 tiles).
- A2 The graph is connected in the kept region: tested; the engine uses the largest component.
- A3 The invariant policy never dies: tested over 100k steps with random food.
- A4 One low-resolution pass costs under 4 ms at 1920 px: measured in the e2e run (frame time).
- A5 Every palette passes AA: tested in vitest for all 8 token sets.

## Risks / Trade-offs

- three.js adds about 120 KB gzipped after first paint. Mitigation: import only after idle, only when cards come near the screen.
- Hidden variant paths are obscurity, not secrecy (D8). Nothing on them is private.
- A temporary palette ships until Tony picks 8. Mitigation: one data file.
