-- 누가 예약을 취소했는지: customer(고객이 /manage 에서) | staff(관리자). 취소 상태가 아니면 NULL
ALTER TABLE bookings ADD COLUMN cancelled_by TEXT;
ALTER TABLE bookings ADD COLUMN cancelled_at TEXT;
