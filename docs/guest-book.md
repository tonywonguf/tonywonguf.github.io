# Guest book: format and API

A visitor leaves one small pixel mark on the site. The mark stays. This file is the contract between the page, the store and the daily build. The format is permanent, so each mark has a version number.

## Format, version 1

| Field | Rule |
|---|---|
| `v` | Always `1`. |
| `art` | 12 columns by 8 rows, 2 bits for each cell, row by row, first cell in the highest bits. This gives 24 bytes. The text form is base64url with no padding: always 32 characters. |
| `name` | 0 to 12 characters after NFC, trim and one space between words. Permitted: `A-Z a-z 0-9`, the letters from `À` to `ÿ`, space, `'` and `-`. |

A cell holds an ink number, not a color: `0` empty, `1` content, `2` accent, `3` signal. The page draws the inks with the season tokens, so each mark fits each season and mode.

`MASK` in `src/lib/mark.js` gives the cells that a visitor can paint. A cell out of the mask must be `0`. A mark needs 3 painted cells or more.

There is no message field. A dot, a slash, an at sign and other signs are not permitted, so a name cannot be an address.

## Store

A Cloudflare Pages project with one Function (`server/guest/worker.js`) and one D1 database. The production and the preview environment have separate databases.

| Table | Columns |
|---|---|
| `marks` | `id` (integer, increases), `v`, `art`, `name`, `day` (date only), `state` (`shown`, `held` or `hidden`), `why`, `key` (hash of the picture) |
| `spent` | `ticket`, `day` |
| `seen` | `day`, `who`, `n`, `last` |
| `salts` | `day`, `salt` |

No command and no code deletes a row of `marks`. A mark that must go away gets the state `hidden`.

### Privacy

The store keeps the drawing, the name and the date. It keeps no email address, no IP address and no exact time. For the rate limit, `who` is a keyed hash of the IP address (of the /64 network for IPv6) with a random salt of the day. The first request of a new day deletes the salt and the rows of the days before, so nobody can compute the hash again.

## API

All answers are JSON. CORS permits only the origin of the site (and the local preview address in the preview environment). Errors have the form `{"error": "CODE"}`.

### `GET /v1/marks?after=ID&limit=N`

Gives the shown marks with an id above `after`, lowest id first. `limit` is 1 to 500 (default 200). With `newest=N` in place of `after`, it gives the N newest marks, newest first.

```json
{ "v": 1, "total": 1204, "marks": [[1204, "ART", "tony", "2026-12-24"]] }
```

The answer can be kept for 30 seconds.

### `GET /v1/ticket`

```json
{ "ticket": "TEXT", "bits": 16 }
```

The page finds a number `nonce` for which the SHA-256 of `ticket + ":" + nonce` starts with `bits` zero bits. It does this while the visitor draws. A ticket is signed by the store, is valid from 2 seconds to 2 hours after its start, and works one time.

### `POST /v1/marks`

```json
{ "v": 1, "art": "ART", "name": "tony", "ticket": "TEXT", "nonce": 48213 }
```

The body has 400 bytes or less. Answer `201`:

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

A mark becomes `shown` at once when all of these are true. If one is not true, it becomes `held`, and only a person can show it.

- The name has no word from the list. The list is stored as hashes, and it is compared with each part of the name after a change of look-alike characters (`0` to `o`, `1` to `i`, `3` to `e`, `4` to `a`, `5` to `s`, `7` to `t`).
- The same picture did not come more than 2 times in the last day.
- The picture is not on the list of blocked pictures (also moved, turned or mirrored).
- Fewer than 40 marks came in the last hour.

## The page

- The maker sees the mark at once in its real place, before the answer of the store. The page keeps the mark in `localStorage` (`guest`: id, art, name, day), so only that device knows that it is "yours".
- If the store does not answer, the page keeps the mark and sends it at the next visit or when the network is back. It says so in a few words.
- The daily build writes the shown marks into the site: `/guest/latest.json` (the newest 200 and the total) and `/guest/all/NNN.json` (1,000 marks for each file, by id). They have the same form as the answer of `GET /v1/marks`. If the store does not answer during the build, the build takes the files of the live site.
- The page loads `/guest/latest.json` when the guest book comes near the view, then asks the store for newer marks. It needs neither of them for its first look.

## Limits

| Marks | Bytes in the site | Request of the page | Draw |
|---|---|---|---|
| 200 | about 12 KB | 12 KB | All can be drawn. |
| 1,000 | about 60 KB | 12 KB | The page draws at most the marks that are in view, 200 or fewer. |
| 50,000 | about 3 MB in 50 files | 12 KB | The same. An older mark comes from its file by its id. |

The free plan permits 100,000 requests in a day and 5 GB in the database. A mark needs about 120 bytes with its indexes, so 50,000 marks need about 6 MB.

## Commands for the owner

`node scripts/guest.mjs list|held|show ID|hide ID [WHY]|backup DIR|restore FILE --to preview|stats` operates on the database through the Cloudflare API. The token comes from the environment, and the script finds the account by itself. Nothing in this repository names the account.
