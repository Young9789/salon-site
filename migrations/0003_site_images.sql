-- Website images replaced in the admin page
-- slot: a fixed single-image spot like 'home.hero', or a list like 'lookbook' / 'brands' (multiple images, ordered by sort)
-- r2_key: key of the file uploaded to R2. NULL = use the default image (src) that ships with the repo
CREATE TABLE IF NOT EXISTS site_images (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  slot       TEXT    NOT NULL,
  src        TEXT    NOT NULL,
  r2_key     TEXT,
  alt        TEXT    NOT NULL DEFAULT '',
  width      INTEGER,
  height     INTEGER,
  sort       INTEGER NOT NULL DEFAULT 0,
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_site_images_slot ON site_images (slot, sort);

-- Lists (lookbook, brands) start with the images currently on the site (can be reordered/deleted in the admin page)
INSERT INTO site_images (slot, src, alt, width, height, sort) VALUES
  ('lookbook', '/images/lookbook/1.jpg', 'Long blonde layered hair being cut', 800, 800, 1),
  ('lookbook', '/images/lookbook/2.jpg', 'Soft blonde balayage waves', 786, 787, 2),
  ('lookbook', '/images/lookbook/3.jpg', 'Curling iron styling golden curls', 800, 800, 3),
  ('lookbook', '/images/lookbook/4.jpg', 'Long wavy balayage hair', 540, 1080, 4),
  ('brands', '/images/brands/1.png', 'Beauty', 639, 191, 1),
  ('brands', '/images/brands/2.png', 'Aloplex', 653, 152, 2),
  ('brands', '/images/brands/3.png', 'Amvlon', 607, 285, 3),
  ('brands', '/images/brands/4.png', 'Amova Cosmetics', 657, 168, 4),
  ('brands', '/images/brands/5.png', 'Glow', 626, 221, 5);
