-- Lookups for RGPD erasure requests, by email address and by browser.
CREATE INDEX events_visitor_id ON events (visitor_id);
CREATE INDEX contact_messages_email ON contact_messages (lower(email));
CREATE INDEX contact_messages_visit_id ON contact_messages (visit_id);

-- Proof that erasure requests were carried out. It records who ran each one and how much was
-- deleted, but nothing about the person whose data was deleted.
CREATE TABLE erasures (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at INTEGER NOT NULL,
  admin TEXT NOT NULL,
  messages_deleted INTEGER NOT NULL,
  events_deleted INTEGER NOT NULL
);
CREATE INDEX erasures_created_at ON erasures (created_at);
