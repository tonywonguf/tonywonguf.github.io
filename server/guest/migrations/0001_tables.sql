-- The tables of the guest book. See docs/guest-book.md. This file changes nothing in a database
-- that already has them.

CREATE TABLE IF NOT EXISTS marks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  v INTEGER NOT NULL,
  art TEXT NOT NULL,
  name TEXT NOT NULL,
  text TEXT NOT NULL,
  day TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('shown', 'held', 'hidden')),
  why TEXT NOT NULL,
  key TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS marks_shown ON marks (id) WHERE state = 'shown';
CREATE INDEX IF NOT EXISTS marks_day ON marks (day, key);

-- One row for each state. A count of the marks at each request would read each row, and the
-- free plan has a limit of 5 million rows in a day.
CREATE TABLE IF NOT EXISTS totals (state TEXT PRIMARY KEY, n INTEGER NOT NULL) WITHOUT ROWID;
INSERT OR IGNORE INTO totals VALUES ('shown', 0), ('held', 0), ('hidden', 0);

CREATE TRIGGER IF NOT EXISTS marks_added AFTER INSERT ON marks BEGIN
  UPDATE totals SET n = n + 1 WHERE state = NEW.state;
END;
CREATE TRIGGER IF NOT EXISTS marks_moved AFTER UPDATE OF state ON marks BEGIN
  UPDATE totals SET n = n - 1 WHERE state = OLD.state;
  UPDATE totals SET n = n + 1 WHERE state = NEW.state;
END;
CREATE TRIGGER IF NOT EXISTS marks_stay BEFORE DELETE ON marks BEGIN
  SELECT RAISE(ABORT, 'a mark is never deleted, hide it');
END;

-- `day` is the day on which the ticket ends, so its row stays as long as the ticket is valid.
CREATE TABLE IF NOT EXISTS spent (ticket TEXT PRIMARY KEY, day TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS seen (
  day TEXT NOT NULL,
  who TEXT NOT NULL,
  n INTEGER NOT NULL,
  last INTEGER NOT NULL,
  PRIMARY KEY (day, who)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS salts (day TEXT PRIMARY KEY, salt TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS pace (slot INTEGER PRIMARY KEY, n INTEGER NOT NULL);
