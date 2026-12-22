-- Who cancelled the booking: customer (client on /manage) | staff (admin). NULL if not cancelled
ALTER TABLE bookings ADD COLUMN cancelled_by TEXT;
ALTER TABLE bookings ADD COLUMN cancelled_at TEXT;
