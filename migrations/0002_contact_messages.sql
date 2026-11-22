-- Contact form messages. The site stores each message before notifying the team by email, so a
-- failed notification never loses a request.
CREATE TABLE contact_messages (
  -- The form's submission UUID, so a resubmitted form is stored once.
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  name TEXT NOT NULL,
  company TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  message TEXT NOT NULL,
  -- The landing page version and visit that sent it, when known.
  variant TEXT,
  visit_id TEXT,
  -- Team notification: pending, sending, sent, or failed.
  notify_status TEXT NOT NULL DEFAULT 'pending',
  notify_attempts INTEGER NOT NULL DEFAULT 0,
  notify_updated_at INTEGER,
  notify_error TEXT
);
CREATE INDEX contact_messages_created_at ON contact_messages (created_at);
CREATE INDEX contact_messages_notify ON contact_messages (notify_status, created_at);
