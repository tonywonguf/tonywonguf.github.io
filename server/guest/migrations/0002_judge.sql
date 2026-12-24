-- The proof of the safety check in each row, and the counters of a day.
-- It also works on a database with marks: words that have no proof wait for a person.

UPDATE marks SET state = 'held', why = 'unknown' WHERE state = 'shown' AND (name <> '' OR text <> '');

-- `judge` is the answer word of the model, `model` its name and the version of our template.
ALTER TABLE marks ADD COLUMN judge TEXT NOT NULL DEFAULT '';
ALTER TABLE marks ADD COLUMN model TEXT NOT NULL DEFAULT ''
  CHECK (state <> 'shown' OR (name = '' AND text = '') OR (judge = 'safe' AND model <> ''));

-- The proof is for these words only, so the words cannot change later.
CREATE TRIGGER IF NOT EXISTS marks_same BEFORE UPDATE OF v, art, name, text, day, key ON marks BEGIN
  SELECT RAISE(ABORT, 'a mark never changes, only its state');
END;

-- Numbers of a day, no words. `posts` is the count for the limit of a day. `most` is the largest
-- number of input tokens of one check.
CREATE TABLE IF NOT EXISTS usage (
  day TEXT PRIMARY KEY,
  posts INTEGER NOT NULL DEFAULT 0,
  checks INTEGER NOT NULL DEFAULT 0,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  most INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;
