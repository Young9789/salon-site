-- 예약 테이블
CREATE TABLE IF NOT EXISTS bookings (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  code          TEXT NOT NULL UNIQUE,          -- 고객에게 보여주는 예약번호
  name          TEXT NOT NULL,
  phone         TEXT NOT NULL,
  service_id    TEXT NOT NULL,
  service_name  TEXT NOT NULL,
  designer_id   TEXT NOT NULL,
  designer_name TEXT NOT NULL,
  any_designer  INTEGER NOT NULL DEFAULT 0,    -- 고객이 '상관없음'을 골랐으면 1
  date          TEXT NOT NULL,                 -- YYYY-MM-DD (한국 시간)
  start_min     INTEGER NOT NULL,              -- 0시부터 분 단위
  end_min       INTEGER NOT NULL,
  memo          TEXT,
  status        TEXT NOT NULL DEFAULT 'confirmed', -- confirmed | done | noshow | cancelled
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings (date, designer_id);
