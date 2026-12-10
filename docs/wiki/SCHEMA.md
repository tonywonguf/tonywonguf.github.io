# Wiki schema

This wiki describes the code in this repository. It follows the LLM Wiki
pattern: the agent keeps the pages current, and a lint pass checks them.
The `prgate` gates `wiki` and `wikilint` enforce the rules below on every PR.

## Files

- `index.md`: one line per page, with a link and a one-line summary.
- `log.md`: one dated line per change, newest last. Start each line with `- YYYY-MM-DD`.
- `SCHEMA.md`: this file.
- One page per module, named after the module (for example `parser.md`).

## What each module page holds

- Purpose: what the module does, in two or three sentences.
- Interface: the public functions, types, commands or endpoints.
- Data and state: what it reads, writes or keeps.
- Dependencies: which other modules it uses (link to their pages).
- Invariants and gotchas: rules that must stay true, and known traps.

## How to keep the wiki current

1. Change the module page in the same PR as the code that it describes.
2. Add one dated line to `log.md` in the same PR.
3. Link every new page from `index.md`, and link related pages to each other.
4. Fix a claim that is no longer true. Do not leave stale text.
5. If a code change needs no page change, add `wiki-skip: PAGE: REASON` to the
   PR body. The reason needs 10 or more characters.
6. Map code to pages in `.prgate.toml` under `[wiki.map]` (glob to page path).
