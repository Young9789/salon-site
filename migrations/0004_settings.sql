-- 관리자에서 바꾸는 매장 정보 (연락처, 영업시간, 휴무일, 소개글, 고객 후기, 관리자 비밀번호 해시)
-- 값은 JSON. 행이 없으면 functions/_lib/settings.js 의 기본값을 사용
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
