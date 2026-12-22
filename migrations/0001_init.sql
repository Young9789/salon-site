-- Bookings table
CREATE TABLE IF NOT EXISTS bookings (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  code          TEXT NOT NULL UNIQUE,          -- confirmation number shown to the client
  name          TEXT NOT NULL,
  phone         TEXT NOT NULL,
  service_id    TEXT NOT NULL,
  service_name  TEXT NOT NULL,
  designer_id   TEXT NOT NULL,
  designer_name TEXT NOT NULL,
  any_designer  INTEGER NOT NULL DEFAULT 0,    -- 1 if the client chose "no preference"
  date          TEXT NOT NULL,                 -- YYYY-MM-DD (salon local time)
  start_min     INTEGER NOT NULL,              -- minutes since midnight
  end_min       INTEGER NOT NULL,
  memo          TEXT,
  status        TEXT NOT NULL DEFAULT 'confirmed', -- confirmed | done | noshow | cancelled
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings (date, designer_id);
