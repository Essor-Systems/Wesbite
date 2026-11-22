-- Visitor behaviour log for the landing page A/B test.
CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  visit_id TEXT NOT NULL,
  visitor_id TEXT,
  variant TEXT NOT NULL,
  type TEXT NOT NULL,
  target TEXT,
  value INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX events_visit_id ON events (visit_id);
CREATE INDEX events_created_at ON events (created_at);
