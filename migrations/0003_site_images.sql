-- 관리자에서 교체하는 웹사이트 이미지
-- slot: 'home.hero' 같은 고정 자리(한 장) 또는 'lookbook' / 'brands' 같은 목록(여러 장, sort 순서)
-- r2_key: R2에 올린 파일 키. NULL 이면 저장소에 원래 들어 있던 기본 이미지(src)를 그대로 사용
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

-- 목록형(룩북·브랜드)은 지금 사이트에 있는 이미지로 시작 (관리자에서 순서 변경·삭제 가능)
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
