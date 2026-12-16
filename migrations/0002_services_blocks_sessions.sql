-- 예약: 고객 이메일, 예약 경로(online | phone)
ALTER TABLE bookings ADD COLUMN email TEXT;
ALTER TABLE bookings ADD COLUMN source TEXT NOT NULL DEFAULT 'online';

-- 시술 메뉴 (관리자 화면에서 추가·수정)
CREATE TABLE IF NOT EXISTS services (
  id         TEXT PRIMARY KEY,
  category   TEXT NOT NULL,
  name       TEXT NOT NULL,
  price      INTEGER NOT NULL,            -- 달러
  duration   INTEGER,                     -- 분. NULL 이면 온라인 예약 불가(전화 문의)
  pending    INTEGER NOT NULL DEFAULT 0,  -- 1 = 가격·시간 매장 확인 중 (관리자에게만 표시)
  active     INTEGER NOT NULL DEFAULT 1,  -- 0 = 숨김
  sort       INTEGER NOT NULL DEFAULT 0
);

-- 예약을 막아 둔 시간 (휴식, 개인 일정 등)
CREATE TABLE IF NOT EXISTS blocks (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  date       TEXT NOT NULL,
  start_min  INTEGER NOT NULL,
  end_min    INTEGER NOT NULL,
  reason     TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_blocks_date ON blocks (date);

-- 관리자 로그인 세션 (토큰은 해시로만 저장)
CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL            -- unix 초
);

-- 로그인 실패 기록 (시도 횟수 제한용)
CREATE TABLE IF NOT EXISTS login_failures (
  ip  TEXT NOT NULL,
  at  INTEGER NOT NULL                   -- unix 초
);
CREATE INDEX IF NOT EXISTS idx_login_failures_ip ON login_failures (ip, at);

-- 시술 메뉴 초기값 (2026-12 사장님 요청 기준)
INSERT INTO services (id, category, name, price, duration, pending, sort) VALUES
  ('womens-cut',          'Cut',              'Women''s Cut',                    70,  50, 0, 10),
  ('mens-cut',            'Cut',              'Men''s Cut',                      45,  30, 1, 20),
  ('womens-bang-cut',     'Cut',              'Women''s Bang Cut',               15,  20, 1, 30),
  ('womens-cut-treat',    'Cut',              'Women''s Cut & Treat',            200, 120, 0, 40),
  ('mens-cut-treat',      'Cut',              'Men''s Cut & Treat',              100, 60, 0, 50),
  ('magic-straightening', 'Cut',              'Magic Straightening',             300, 150, 0, 60),

  ('womens-perm',         'Perm',             'Women''s Perm',                   150, 120, 0, 110),
  ('mens-perm',           'Perm',             'Men''s Perm',                     130, 60, 0, 120),
  ('volume-magic',        'Perm',             'Volume Magic',                    300, 150, 0, 130),
  ('side-down-perm',      'Perm',             'Side Down Perm',                  60,  30, 0, 140),
  ('root-volume-perm',    'Perm',             'Root Volume Perm',                100, NULL, 1, 150),
  ('keratin-soft',        'Perm',             'Keratin Soft Straightening',      250, 180, 0, 160),
  ('magic-straight',      'Perm',             'Magic Straight',                  250, 150, 1, 170),
  ('digital-perm',        'Perm',             'Digital Perm',                    250, 150, 0, 180),
  ('setting-perm',        'Perm',             'Setting Perm',                    250, 150, 0, 190),
  ('full-down-perm',      'Perm',             'Full Down Perm',                  80,  60, 0, 200),
  ('bang-perm',           'Perm',             'Bang Perm',                       40,  40, 0, 210),

  ('root-touch-up',       'Color',            'Root Touch-Up',                   75,  60, 0, 310),
  ('bleach-root',         'Color',            'Bleach + Root Touch-Up',          100, 60, 0, 320),
  ('highlight-root',      'Color',            'Highlight Root Touch-Up',         130, 60, 0, 330),
  ('bleach-full-men',     'Color',            'Bleach Full (Men)',               150, 60, 0, 340),
  ('bleach-full-women',   'Color',            'Bleach Full (Women)',             200, 120, 0, 350),
  ('highlight-full',      'Color',            'Highlight Full',                  200, 120, 0, 360),
  ('toning-men',          'Color',            'Toning (Men)',                    100, 60, 0, 370),
  ('toning-women',        'Color',            'Toning (Women)',                  150, 60, 0, 380),
  ('balayage-ombre',      'Color',            'Balayage Ombre',                  250, 210, 0, 390),

  ('blowout-shampoo',     'Styling',          'Blowout + Shampoo',               40,  30, 1, 410),
  ('mens-styling',        'Styling',          'Men''s Styling',                  20,  30, 0, 420),
  ('womens-styling',      'Styling',          'Women''s Styling',                50,  40, 0, 430),
  ('up-do',               'Styling',          'Up Do Hairstyle',                 80,  60, 0, 440),
  ('shampoo-air-dry',     'Styling',          'Shampoo + Air Dry',               20,  20, 0, 450),

  ('special-makeup-hair', 'Makeup & Hair',    'Special Makeup + Hair Styling',   200, 120, 0, 510),
  ('makeup-women',        'Makeup & Hair',    'Makeup (Women)',                  100, 60, 0, 520),
  ('bride-makeup-hair',   'Makeup & Hair',    'Bride Makeup + Hairstyle',        350, 150, 0, 530),
  ('groom-makeup-hair',   'Makeup & Hair',    'Groom Makeup + Hairstyle',        80,  60, 0, 540),

  ('scalp-mist-therapy',  'Treatment',        'Scalp Mist Therapy',              80,  30, 0, 610),
  ('japanese-treatment',  'Treatment',        'Japanese Treatment 3 Step',       150, 90, 0, 620),
  ('mist-treatment',      'Treatment',        'Mist Treatment',                  100, 60, 0, 630);
