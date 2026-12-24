-- The proof of the second check. The first model alone showed too many bad texts.
-- Words that were shown with one proof wait for a person.

UPDATE marks SET state = 'held', why = 'unknown' WHERE state = 'shown' AND (name <> '' OR text <> '');

-- `second` is the answer of the second model, `second_model` its name and the version of our prompt.
ALTER TABLE marks ADD COLUMN second TEXT NOT NULL DEFAULT '';
ALTER TABLE marks ADD COLUMN second_model TEXT NOT NULL DEFAULT ''
  CHECK (state <> 'shown' OR (name = '' AND text = '') OR (second = 'no' AND second_model <> ''));

ALTER TABLE usage ADD COLUMN second_checks INTEGER NOT NULL DEFAULT 0;
ALTER TABLE usage ADD COLUMN second_prompt_tokens INTEGER NOT NULL DEFAULT 0;
ALTER TABLE usage ADD COLUMN second_completion_tokens INTEGER NOT NULL DEFAULT 0;
