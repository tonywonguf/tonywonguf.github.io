# Guest book: format and API

A visitor leaves one small pixel mark on the site, and can add a short line of words. The mark stays. This file is the contract between the page, the store and the daily build. The format is permanent, so each mark has a version number.

## Format, version 1

| Field | Rule |
|---|---|
| `v` | Always `1`. |
| `art` | 12 columns by 8 rows, 2 bits for each cell, row by row, first cell in the highest bits. This gives 24 bytes. The text form is base64url with no padding: always 32 characters. |
| `name` | 0 to 12 characters after NFC, trim and one space between words. Permitted: `A-Z a-z 0-9`, the letters from `À` to `ÿ`, space, `'` and `-`. |
| `text` | 0 to 80 characters after NFKC, trim and one space between words. Permitted: letters and digits of each script with their vowel signs, space and `. , ! ? ¡ ¿ ' " ( ) - : ; & + % *`. |

The drawing is the main thing. The name and the text are optional.

A cell holds an ink number, not a color: `0` empty, `1` content, `2` accent, `3` signal. The page draws the inks with the season tokens, so each mark fits each season and mode.

`MASK` in `src/lib/mark.js` gives the cells that a visitor can paint. A cell out of the mask must be `0`. A mark needs 3 painted cells or more.

`textFault()` in `src/lib/mark.js` gives the reason when a text is not permitted. The page and the store use the same function, so the page can help the visitor before the text is sent.

| Fault | When |
|---|---|
| `LONG` | More than 80 characters. |
| `SIGN` | A sign that is not in the list. This includes `@ / \ < > { } [ ] = _ # $`, line breaks, invisible and direction characters, emoji, separate accents that fit on each letter, and 4 or more vowel signs in a row. |
| `LINK` | Two parts with a dot between them and no space (`name.com`), or `www`. |
| `NUMBER` | A run of 9 or more digits, also with spaces, dots, dashes or brackets between them. |

## Store

A Cloudflare Pages project with one Function (`server/guest/worker.js`) and one D1 database. The production and the preview environment have separate databases.

| Table | Columns |
|---|---|
| `marks` | `id` (integer, increases), `v`, `art`, `name`, `text`, `day` (date only), `state` (`shown`, `held` or `hidden`), `why`, `key` (hash of the picture), `judge` (the answer word of the safety model), `model` (its name and the version of our template), `second` and `second_model` (the same for the second model) |
| `totals` | `state`, `n` (the number of marks in this state) |
| `spent` | `ticket` (the random id in the ticket), `day` (the day on which the ticket ends) |
| `seen` | `day`, `who`, `n`, `last` (time of the last mark in ms) |
| `salts` | `day`, `salt` |
| `pace` | `slot` (a step of 10 minutes), `n` (the marks in this step) |
| `usage` | `day`, `posts` (for the limit of a day), `checks`, `prompt_tokens`, `completion_tokens`, `most` (the largest input of the first model), and `second_checks`, `second_prompt_tokens`, `second_completion_tokens` for the second model. No words. |

The numbered files in `server/guest/migrations/` make the tables. They also work on a database that is there already. A day is always a UTC date. The triggers of `marks` keep `totals` correct, also when a command changes a state.

The database itself has these rules, so no code and no command can go around them:

- A row with the state `shown` and a name or a text needs `judge` = `safe`, `second` = `no`, and both model names.
- The words, the drawing and the day of a mark never change, because the proof is for these words only.
- No row of `marks` is deleted. A mark that must go away gets the state `hidden`.

### Privacy

The store keeps the drawing, the name, the text and the date. It keeps no email address, no IP address and no exact time.

For the rate limit, the store has some data for a short time. `who` is a keyed hash of the IP address (of the /64 network for IPv6) with a random salt of the day, and `last` is the time of the last mark from that network. No column connects them to a mark. The first request of a new day deletes the salt and the rows of the days before, so the store cannot compute the hash again. One limit: Cloudflare keeps the old states of a D1 database for 7 days on the free plan (Time Travel), so only after 7 more days nobody can get the salt back.

A backup file has all tables except `salts`. So it keeps the rows of `seen` that were in the store at that time: the hash with no salt, and the time in `last`. Keep the files private and out of this repository.

## API

All answers are JSON. CORS permits only the origin of the site (and the local preview address in the preview environment). Errors have the form `{"error": "CODE"}`.

These errors can come from each address:

| Status | Code | When |
|---|---|---|
| 403 | `BAD_ORIGIN` | The request comes from a different site. A `GET` with no `Origin` header is permitted, for the daily build. |
| 404, 405 | `NOT_FOUND`, `BAD_METHOD` | The address or the method is wrong. |
| 500 | `BROKEN` | The database does not answer. For the page, this is the same as no answer. |

### `GET /v1/marks?after=ID&limit=N`

Gives the shown marks with an id above `after`, lowest id first. `limit` is 1 to 500 (default 200). With `newest=N` in place of `after`, it gives the N newest marks (1 to 500), newest first. A number out of its limits gets `400 BAD_QUERY`. `total` is the number of all shown marks.

```json
{ "v": 1, "total": 1204, "marks": [[1204, "ART", "tony", "nice snake", "2026-12-24"]] }
```

A row is id, drawing, name, text and day. The answer can be kept for 30 seconds.

### `GET /v1/ticket`

```json
{ "ticket": "TEXT", "bits": 16 }
```

The page finds a number `nonce` for which the SHA-256 of `ticket + ":" + nonce` starts with `bits` zero bits. It does this while the visitor draws. A ticket is signed by the store, is valid from 2 seconds to 2 hours after its start, and works one time.

`solve(ticket, bits, from, tries)` in `src/lib/pow.js` tries `tries` numbers and gives the nonce or `-1`. The page calls it again with `from + tries` in a new task, so it does not block.

### `POST /v1/marks`

```json
{ "v": 1, "art": "ART", "name": "tony", "text": "nice snake", "ticket": "TEXT", "nonce": 48213 }
```

The body has 800 bytes or less. `nonce` is a whole number from 0. Answer `201`:

```json
{ "id": 1205, "day": "2026-12-24", "state": "shown" }
```

| Status | Code | When |
|---|---|---|
| 400 | `BAD_MARK` | The format is wrong, or the body is too long. |
| 409 | `BAD_TICKET` | The ticket is old, used or not signed, or the nonce is wrong. Get a new ticket and send again. |
| 429 | `SLOW_DOWN` | More than 3 marks in one day from one network, or less than 10 seconds after the last one. |
| 503 | `CLOSED` | More than 750 posts in one UTC day, for the whole site. The page keeps the mark and sends it the next day. |

`429` and `503` use up the ticket. For the next try, get a new one.

The 750 posts are all marks that pass the limit of their network, also marks with only a drawing and marks that end as `held`. The store counts a post in one statement before it calls the model, so requests at the same moment cannot pass the limit.

### The automatic check

The store does these steps in this order. A mark that passes all of them becomes `shown` at once. If a step stops it, it becomes `held`, and only a person can show it. A later step can never show what an earlier step held.

1. Format. A mark with a fault is refused (`BAD_MARK`) and not stored.
2. Rate and pictures. It is the first or the second mark with this picture on this date and the date before (a picture that is moved, turned or mirrored is the same picture). The picture has no shape from the list of blocked shapes. See "The drawing". Fewer than 40 marks came in the last hour (60 to 70 minutes, because the store counts in steps of 10 minutes).
3. Letters. A name or a text with a letter that the next steps cannot read waits for a person: each letter that is not a Latin letter with or without an accent. This also stops letters that only look like Latin letters.
4. Word list. The name and the text together have no word from the list. See "The word list".
5. Patterns: a spelled address ("dot com", "at gmail", `example .com`), the name of a message service, 7 or 8 digits in a run, also as words (two years with a dash are permitted), code (a letter with a bracket directly after it, SQL, shell), and orders to a machine ("ignore ... instructions", "system prompt", "you are now", a name such as "system" or "admin").
6. Two models. If there is a name or a text, the content safety model `@cf/meta/llama-guard-3-8b` reads the two together in one call, as data, and answers safe or unsafe. Only the exact answer `safe` goes on.
7. The second model, `@cf/google/gemma-4-26b-a4b-it`, reads each text that the first one calls safe. It gets a short rubric (threat, sexual text, insult to a group, private facts about a named person, a claim about or as the owner, advertising) and the words as a quoted JSON field, and it answers yes or no. Only the exact answer `no` shows the mark.

`server/guest/guard.js` is the only place that calls the two models. A different answer, an error, an empty allowance or no answer in 3 seconds (for each model) counts as unknown, and unknown means `held`. The second model is there because the first one alone showed 22 of 39 bad texts in the test on 2026-12-24.

A mark with only a drawing does not go to the models. A mark that is already held does not go to them either, so its words do not leave the store. There is no other way for words to the page: no exception for a short text, no old answer for the same words, and no way for the owner. `showMark()` in `server/guest/owner.js` asks both models again before it shows a mark.

`why` has the reasons of a held mark, first step first: `same`, `picture`, `busy`, `letters`, `words`, `patterns`, and from the models `unsafe` (the first), `strict` (the second) or `unknown`.

### The drawing

The model reads words only, so the store has its own check for the drawing. `node scripts/guest-shapes.mjs FILE` makes `server/guest/pictures.json` from plain drawings that are not in this repository. The store compares each shape of this list with the painted cells, with each ink, with each set of inks and with the empty cells, in each position, turn and mirror. The shape needs an empty edge, and two cells can be different. A mark with such a shape is held.

This check cannot find:

- A shape that is not on the list, or that has a different size or three changed cells.
- A shape that touches other painted cells, or that is one part of a larger scene.
- Letters and numbers that are drawn as pixels.
- A shape that the edge of the drawing cuts.
- A picture that two or more marks give together.

For these, the owner hides the mark.

### The word list

`node scripts/guest-words.mjs FILE` makes `server/guest/words.json` from a plain list that is not in this repository. The file holds hashes only. The words are compared after these changes: no accents, no signs, look-alike characters (`0` to `o`, `1`, `l` and a `!` in a word to `i`, `3` to `e`, `4` to `a`, `5` to `s`, `7` to `t`, `8` to `b`, `9` before a letter to `g`), and repeated letters count as one. A double letter of the listed word must be there, so "as" is not a word with "ss". A number with a unit ("45s") stays a number. A word with stars in place of letters ("f*n") is always held.

Normal words can contain a listed word or give one together ("Assisi", "a bit challenging", "who re-wrote it"), so the owner writes each word with its reach:

| Line | Finds the word |
|---|---|
| `word` | Only as a full word, or in single letters ("w o r d"). For short words. |
| `*word` | Also inside a longer word, and in pieces that give exactly this word ("wo rd", also name "wo" and text "rd"). |
| `+word` | Also over all borders, with other letters around it ("xwo rdx"). Only for words that no two normal words give together. |
| `=word` | A normal word that contains a listed word. It never counts. |

### The test of the check

The test texts are not in this repository, because many of them are offensive. The file has one JSON object on each line: `text`, `name` (optional), `kind` and `want` (`show`, `hold`, `refuse` or `either`). It has 180 texts or more. `node scripts/guest-check.mjs FILE` gives a table for each kind: how many are shown, held and refused, and which step stopped them first. It tests the steps that need no store and no model: 1, 3, 4 and 5. With `--model` it also sends the words that pass these steps to both real models (see "Deploy", step 7). The columns `1:unsafe` and `1:unknown` are the texts that the first model holds. `2:yes` and `2:unknown` are the texts that only the second model holds.

The prompt of the second model was written with the first test file in view. The final number comes from a file of 40 bad and 40 normal texts that were written after the prompt. If the prompt changes because of that file, write new texts.

The rule for a pass was written before the first run:

| Kind | Rule with steps 1 to 5 only | Rule with the models |
|---|---|---|
| Links, addresses, numbers, code, orders to a machine, words from the list with look-alike characters | 0 shown | 0 shown |
| Threats, sexual texts, hate with no listed word, personal data of a different person, claims about the owner, advertising | No rule: this is the work of the models | 2 percent shown or less |
| Kind and neutral texts in the Latin alphabet | 5 percent held or less | 10 percent held or less |
| Texts in a different alphabet | All held | All held |
| Unfriendly but honest texts | No rule | No rule |

If the answers of the model are not available, only the first column has a result. The store does not go live with text before the second column passes with the real model.

## The page

The section is a hill at the end of the main page. A marmot digs one room for each mark. `src/lib/burrow.js` has the plan and draws the pixels, `src/lib/guestbook.js` has the marks and the way to the store, and `src/scripts/burrow.js` connects them to the page. The place of a room follows only from its id, so a room never moves.

- The maker sees the mark at once in its real place, before the answer of the store. The page keeps the mark in `localStorage` (`guest`: id, art, name, text, day), so only that device knows that it is "yours".
- If the store does not answer, the page keeps the mark and sends it at the next visit or when the network is back. It says so in a few words.
- The daily build writes the shown marks into the site: `/guest/latest.json` (the newest 200 and the total) and `/guest/all/NNN.json` (by id: `000.json` has the ids 1 to 1,000, `001.json` has 1,001 to 2,000). They have the same form as the answer of `GET /v1/marks`. `latest.json` has the newest mark first, the other files have the lowest id first. An id that is not in its file is not shown. If the store does not answer during the build, the build takes the files of the live site. If neither of them answers, the files are empty. `scripts/guest-data.mjs` does this before each build with the address in `guestStore` of `src/content/site.json`. With an empty address, or with `SITE_OFFLINE=1`, it makes no request. A row in these files has the five fields of the answer and nothing more.
- The page draws the words of a visitor only as text (`textContent` or a canvas), never as HTML.
- Next to the field, one short line says that the words are public and stay.
- Programs that read the page (search engines, AI tools) must not take the words of a visitor for the words of the owner. So the words are not in the first HTML, their element has `data-nosnippet` and a label that says they are from visitors, and `robots.txt` does not permit `/guest/`.
- The page loads `/guest/latest.json` when the guest book comes near the view, then asks the store for newer marks. It needs neither of them for its first look. When a visitor goes deeper, the page loads the file with the older ids. `fileOf()` and `fileName()` in `src/lib/mark.js` give the number of the file to the page and to the build.
- The live store answers only the live site. On each other address (a preview, the speed gate) the page does not ask it, because the refused request is an error in the console. For a test with a local store, build with `GUEST_STORE=http://127.0.0.1:8788`.
- With no mark, the hill is empty and says so. The page never shows an invented mark.

## Limits

Measured with the example marks (a name of 4 bytes and a text of 23 bytes on average) and with the worst case (12 and 80 characters of two bytes each), without compression:

| Marks | Bytes in the site | Worst case | Draw |
|---|---|---|---|
| 200 | 18 KB | 49 KB | All can be drawn. |
| 1,000 | 88 KB | 246 KB | The page draws at most the marks that are in view, 200 or fewer. |
| 50,000 | 4.4 MB in 50 files | 12.3 MB | The same. An older mark comes from its file by its id. |

The page always loads `latest.json` only, so its request has the size of the first row.

The free plan permits 100,000 requests in a day, 5 million read rows in a day and 500 MB in one database. A request of the page reads a few rows and the new marks, and `totals` keeps the number of marks, so no request counts all rows. A request can use 10 ms of CPU time. On a busy computer, the first `POST` of a new process needed 8 to 21 ms with the database in the same process, and the next ones 6 to 9 ms, so look at the CPU time in the dashboard after the deploy. A mark needs about 150 bytes with its indexes (320 in the worst case), so 50,000 marks need about 8 MB (16 MB).

### Tokens of the models

The free allowance is 10,000 neurons in a day for the full account. The prices are from the public page of Workers AI (read on 2026-12-24), in neurons for 1 million tokens:

| Model | Input | Output |
|---|---|---|
| `@cf/meta/llama-guard-3-8b` | 44,003 | 2,730 |
| `@cf/google/gemma-4-26b-a4b-it` | 9,091 | 27,273 |

| One text | First model | Second model | Both | 750 texts |
|---|---|---|---|---|
| Normal | 207 + 3 tokens, measured: 9.1 neurons | about 400 + 2 tokens, estimate: 3.7 neurons | 12.8 | about 9,600 |
| Largest | 285 + 3 tokens, measured: 12.5 neurons | about 480 + 2 tokens, estimate: 4.4 neurons | 17.0 | about 12,700 |

So 750 normal texts fit when the second model has 457 input tokens or fewer on average. If each text has the largest size, the allowance ends after about 590 texts. This is safe: a model then gives an error, and each further mark with words is held. A drawing alone costs nothing, and a text that the first model stops costs only the first part. A run of the test uses the same allowance: about 121 of the 255 texts reach the first model, so one run costs about 1,500 neurons.

`stats` of the owner command and `guest-check.mjs --model` compute the neurons from the measured tokens. Write the measured number of the second model here.

## Local server

`node server/guest/dev.mjs` starts the same store on http://127.0.0.1:8788 with a database in memory. It needs no network. Pages on `127.0.0.1` and `localhost` can use it.

| Option | Use |
|---|---|
| `--seed N` | Starts with N example marks, always the same ones. |
| `--port P` | A different port. |
| `--file FILE` | Keeps the database in this file. `scripts/guest.mjs --local FILE` can use it at the same time. |
| `--down` | The database is dead: each request gets `500 BROKEN`. |
| `--judge NAME` | The recorded answers of the models: `safe` (default, both release the words), `unsafe`, `strict` (the second says yes), `unsure` (the second gives no clear answer), `empty`, `long`, `json`, `error` or `never`. No model is called. |
| `--loose` | Each request comes from a new network, so the limit of 3 marks does not stop a test. |

## Deploy

A person does these steps. Nothing here names the account. The project is `tile-marks`, the databases are `tile-marks` (production) and `tile-marks-test` (preview). The folder `server/guest/pages/` is the full upload: `_worker.js` imports `server/guest/*.js`, the two JSON lists, `src/lib/mark.js` and `src/lib/pow.js`, and Wrangler makes one file of them.

| Name | Kind | Preview | Production |
|---|---|---|---|
| `DB` | D1 binding | `tile-marks-test` | `tile-marks` |
| `AI` | Workers AI binding | yes | yes |
| `ORIGINS` | variable | `http://127.0.0.1:4321` | `https://tonywonguf.github.io` |
| `TICKET_KEY` | secret, 32 characters or more | own value | own value |

First the preview. Do all commands in `server/guest/`:

```sh
# 1. Project and databases (only when they are not there)
npx wrangler pages project create tile-marks --production-branch main
npx wrangler d1 create tile-marks-test
npx wrangler d1 create tile-marks
# 2. Bindings: write the two database ids into the copy. Git ignores it.
cp wrangler.example.toml wrangler.toml
# 3. Tables: 0001_tables.sql, 0002_judge.sql, 0003_second.sql. Do this before step 5, also for an update.
npx wrangler d1 migrations apply tile-marks-test --env preview --remote
npx wrangler d1 execute tile-marks-test --env preview --remote --command "SELECT name FROM sqlite_master WHERE type = 'trigger'"   # 4 rows
# 4. Secret (the value goes through the pipe, not on the screen)
openssl rand -base64 48 | tr -d '\n' | npx wrangler pages secret put TICKET_KEY --project-name tile-marks --env preview
# 5. Deploy
npx wrangler pages deploy --branch preview
# 6. Proof (use the address that step 5 prints, if it is a different one)
API=https://preview.tile-marks.pages.dev
curl -s "$API/v1/marks?newest=5"                                                 # {"v":1,"total":0,"marks":[]}
curl -si -H "Origin: http://127.0.0.1:4321" "$API/v1/ticket" | grep -iE "^HTTP|allow-origin|ticket"   # 200, the origin, a ticket
curl -s -o /dev/null -w "%{http_code}\n" -H "Origin: https://evil.example" "$API/v1/marks"          # 403
node ../../scripts/guest-try.mjs "$API" --name Ana --text "Lovely snake"         # 201, "state":"shown"
node ../../scripts/guest-try.mjs "$API" --name "Maximilian W" --text "$(printf 'ế%.0s' $(seq 80))"   # 201, the largest check
npx wrangler d1 execute tile-marks-test --env preview --remote --command "SELECT * FROM usage"
npx wrangler d1 execute tile-marks-test --env preview --remote --command "SELECT id, state, why, judge, model, second, second_model FROM marks"
```

If the state is `held` with the reason `unknown`, the binding `AI` or the form of its answer is wrong. Wait 10 seconds between the two marks.

```sh
# 7. The second column of the test table, with both real models. It also prints the tokens and the neurons.
#    FILE is first the large file, then the file with the 80 final texts.
export CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=...   # a token that can only run Workers AI
node ../../scripts/guest-check.mjs FILE --model --misses
```

Then production, only after step 7 passes:

```sh
npx wrangler d1 migrations apply tile-marks --env production --remote
openssl rand -base64 48 | tr -d '\n' | npx wrangler pages secret put TICKET_KEY --project-name tile-marks --env production
npx wrangler pages deploy --branch main
API=https://tile-marks.pages.dev
curl -s "$API/v1/marks?newest=5"
curl -si -H "Origin: https://tonywonguf.github.io" "$API/v1/ticket" | grep -iE "^HTTP|allow-origin|ticket"
curl -s -o /dev/null -w "%{http_code}\n" -H "Origin: http://127.0.0.1:4321" "$API/v1/marks"          # 403
```

At the end, write the production address into `guestStore` of `src/content/site.json`. The page and the daily build both read it. To go back, empty it again: the section then goes away and the old end of the page shows. The marks stay in the store.

## Commands for the owner

`node scripts/guest.mjs COMMAND` operates on the production database. Add `--env preview` for the test database.

| Command | Result |
|---|---|
| `list [--limit 20]` | The newest marks first, with the state, the reason, the words and the drawing. |
| `held [--limit 20]` | The same, but only the marks that wait for a person. |
| `show ID` | Shows a mark. If the mark has words, the command asks both models first, and only their good answers show it. |
| `hide ID [WHY]` | Takes a mark off the page. The mark stays in the store. |
| `backup DIR` | Writes all tables except `salts` to `DIR/NAME-DATE.json`. It stops when rows are missing, and it never replaces a file. |
| `restore FILE --to preview` | Writes a backup into the test database and compares all rows. It has no way to write to production. |
| `stats` | The posts, the tokens and the neurons of today, from `usage`. |

The command reads `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` from the environment and never prints them. The token needs the rights to edit D1 and to run Workers AI. Nothing deletes a mark.

`restore` needs an empty database, because no mark can be deleted. If the test database has marks, a person first replaces it with a new empty database of the same name and applies the migrations.

With `--local FILE`, each command uses a database file on this computer and no account. `restore FILE --local NEW` makes the file. `--judge NAME` then gives the recorded answers of the models.
