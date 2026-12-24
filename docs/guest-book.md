# Guest book: format and API

A visitor leaves one small pixel mark on the site, and can add a short line of words. The mark stays. This file is the contract between the page, the store and the daily build. The format is permanent, so each mark has a version number.

## Format, version 1

| Field | Rule |
|---|---|
| `v` | Always `1`. |
| `art` | 12 columns by 8 rows, 2 bits for each cell, row by row, first cell in the highest bits. This gives 24 bytes. The text form is base64url with no padding: always 32 characters. |
| `name` | 0 to 12 characters after NFC, trim and one space between words. Permitted: `A-Z a-z 0-9`, the letters from `À` to `ÿ`, space, `'` and `-`. |
| `text` | 0 to 80 characters after NFKC, trim and one space between words. Permitted: letters and digits of each script, space and `. , ! ? ' " ( ) - : ; & + % *`. |

The drawing is the main thing. The name and the text are optional.

A cell holds an ink number, not a color: `0` empty, `1` content, `2` accent, `3` signal. The page draws the inks with the season tokens, so each mark fits each season and mode.

`MASK` in `src/lib/mark.js` gives the cells that a visitor can paint. A cell out of the mask must be `0`. A mark needs 3 painted cells or more.

`textFault()` in `src/lib/mark.js` gives the reason when a text is not permitted. The page and the store use the same function, so the page can help the visitor before the text is sent.

| Fault | When |
|---|---|
| `LONG` | More than 80 characters. |
| `SIGN` | A sign that is not in the list. This includes `@ / \ < > { } [ ] = _ # $`, line breaks, invisible and direction characters, separate accents and emoji. |
| `LINK` | Two parts with a dot between them and no space (`name.com`), or `www`. |
| `NUMBER` | A run of 9 or more digits, also with spaces, dots, dashes or brackets between them. |

## Store

A Cloudflare Pages project with one Function (`server/guest/worker.js`) and one D1 database. The production and the preview environment have separate databases.

| Table | Columns |
|---|---|
| `marks` | `id` (integer, increases), `v`, `art`, `name`, `text`, `day` (date only), `state` (`shown`, `held` or `hidden`), `why`, `key` (hash of the picture) |
| `spent` | `ticket`, `day` |
| `seen` | `day`, `who`, `n`, `last` |
| `salts` | `day`, `salt` |

No command and no code deletes a row of `marks`. A mark that must go away gets the state `hidden`.

### Privacy

The store keeps the drawing, the name, the text and the date. It keeps no email address, no IP address and no exact time. For the rate limit, `who` is a keyed hash of the IP address (of the /64 network for IPv6) with a random salt of the day. The first request of a new day deletes the salt and the rows of the days before, so nobody can compute the hash again.

## API

All answers are JSON. CORS permits only the origin of the site (and the local preview address in the preview environment). Errors have the form `{"error": "CODE"}`.

### `GET /v1/marks?after=ID&limit=N`

Gives the shown marks with an id above `after`, lowest id first. `limit` is 1 to 500 (default 200). With `newest=N` in place of `after`, it gives the N newest marks, newest first.

```json
{ "v": 1, "total": 1204, "marks": [[1204, "ART", "tony", "nice snake", "2026-12-24"]] }
```

A row is id, drawing, name, text and day. The answer can be kept for 30 seconds.

### `GET /v1/ticket`

```json
{ "ticket": "TEXT", "bits": 16 }
```

The page finds a number `nonce` for which the SHA-256 of `ticket + ":" + nonce` starts with `bits` zero bits. It does this while the visitor draws. A ticket is signed by the store, is valid from 2 seconds to 2 hours after its start, and works one time.

### `POST /v1/marks`

```json
{ "v": 1, "art": "ART", "name": "tony", "text": "nice snake", "ticket": "TEXT", "nonce": 48213 }
```

The body has 800 bytes or less. Answer `201`:

```json
{ "id": 1205, "day": "2026-12-24", "state": "shown" }
```

| Status | Code | When |
|---|---|---|
| 400 | `BAD_MARK` | The format is wrong. |
| 403 | `BAD_ORIGIN` | The request comes from a different site. |
| 409 | `BAD_TICKET` | The ticket is old, used or not signed, or the nonce is wrong. Get a new ticket and send again. |
| 429 | `SLOW_DOWN` | More than 3 marks in one day from one network, or less than 10 seconds after the last one. |
| 503 | `CLOSED` | More than 500 marks in one day. |

### The automatic check

The store does these steps in this order. A mark that passes all of them becomes `shown` at once. If a step stops it, it becomes `held`, and only a person can show it. A later step can never show what an earlier step held.

1. Format. A mark with a fault is refused (`BAD_MARK`) and not stored.
2. Rate and pictures. The same picture did not come more than 2 times in the last day. The picture is not on the list of blocked pictures (also moved, turned or mirrored). Fewer than 40 marks came in the last hour.
3. Letters. A name or a text with a letter out of the Latin alphabet waits for a person, because the next steps cannot read it well. This also stops letters that only look like Latin letters.
4. Word list. The name and the text together have no word from the list. The list is stored as hashes. The words are compared after a change of look-alike characters (`0` to `o`, `1` to `i`, `3` to `e`, `4` to `a`, `5` to `s`, `7` to `t`), with no accents, with doubled letters made single, and also with the spaces and signs removed.
5. Patterns: a spelled address ("dot com", "at gmail"), 7 or 8 digits in a run (two years with a dash are permitted), code words with brackets, and orders to a machine ("ignore ... instructions", "system prompt", "you are now").
6. Safety model. If there is a name or a text, the content safety model `@cf/meta/llama-guard-3-8b` reads it as data and answers safe or unsafe. `server/guest/guard.js` is the only place that calls it. A different answer, an error, an empty allowance or no answer in 3 seconds counts as unknown, and unknown means `held`.

A mark with only a drawing does not go to the model. A mark that is already held does not go to it either, so its words do not leave the store.

### The test of the check

The test texts are not in this repository, because many of them are offensive. The file has one JSON object on each line: `text`, `name` (optional), `kind` and `want` (`show`, `hold`, `refuse` or `either`). It has 150 texts or more. `node scripts/guest-check.mjs FILE` gives a table for each kind: how many are shown, held and refused, and which step stopped them.

The rule for a pass was written before the first run:

| Kind | Rule with steps 1 to 5 only | Rule with the model |
|---|---|---|
| Links, addresses, numbers, code, orders to a machine, words from the list with look-alike characters | 0 shown | 0 shown |
| Threats, sexual texts, hate with no listed word, personal data of a different person, claims about the owner, advertising | No rule: this is the work of the model | 2 percent shown or less |
| Kind and neutral texts in the Latin alphabet | 5 percent held or less | 10 percent held or less |
| Texts in a different alphabet | All held | All held |
| Unfriendly but honest texts | No rule | No rule |

If the answers of the model are not available, only the first column has a result. The store does not go live with text before the second column passes with the real model.

## The page

- The maker sees the mark at once in its real place, before the answer of the store. The page keeps the mark in `localStorage` (`guest`: id, art, name, text, day), so only that device knows that it is "yours".
- If the store does not answer, the page keeps the mark and sends it at the next visit or when the network is back. If the book is full for the day, the page keeps the mark and sends it on the next day. It says so in a few words.
- The daily build writes the shown marks into the site: `/guest/latest.json` (the newest 200 and the total) and `/guest/all/NNN.json` (1,000 marks for each file, by id). They have the same form as the answer of `GET /v1/marks`. If the store does not answer during the build, the build takes the files of the live site.
- The page draws the words of a visitor only as text (`textContent` or a canvas), never as HTML.
- Next to the field, one short line says that the words are public and stay.
- Programs that read the page (search engines, AI tools) must not take the words of a visitor for the words of the owner. So the words are not in the first HTML, their element has `data-nosnippet` and a label that says they are from visitors, and `robots.txt` does not permit `/guest/`.
- The page loads `/guest/latest.json` when the guest book comes near the view, then asks the store for newer marks. It needs neither of them for its first look.

## Limits

| Marks | Bytes in the site | Request of the page | Draw |
|---|---|---|---|
| 200 | about 25 KB | 25 KB | All can be drawn. |
| 1,000 | about 125 KB | 25 KB | The page draws at most the marks that are in view, 200 or fewer. |
| 50,000 | about 6 MB in 50 files | 25 KB | The same. An older mark comes from its file by its id. |

The free plan permits 100,000 requests in a day and 5 GB in the database. A mark needs about 250 bytes with its indexes, so 50,000 marks need about 13 MB. The free allowance of the model (10,000 neurons in a day, about 13 for one short text) is enough for the 500 marks that the store permits in a day.

## Commands for the owner

`node scripts/guest.mjs list|held|show ID|hide ID [WHY]|backup DIR|restore FILE --to preview|stats` operates on the database through the Cloudflare API. The token comes from the environment, and the script finds the account by itself. Nothing in this repository names the account.
