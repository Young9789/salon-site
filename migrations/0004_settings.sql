-- Salon details changed in the admin page (contact, hours, closed dates, intro text, client reviews, admin password hash)
-- Values are JSON. If a row is missing, the defaults in functions/_lib/settings.js are used
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
