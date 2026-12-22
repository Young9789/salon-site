// ─────────────────────────────────────────────────────────────
// Salon info · business hours · stylist
// Services and prices live in the DB (services table) and are edited in the admin page.
// ─────────────────────────────────────────────────────────────

// Time zone of the salon (Irvine = US Pacific Time). Daylight saving applied automatically
export const TIME_ZONE = "America/Los_Angeles";

export const SALON = {
  name: "Posh Salon",
  tagline: "Style at just the right temperature",
  phone: "(909) 993-3421",
  email: "booking@poshsalon.beauty",
  address: "6282 Irvine Blvd, Ste 15, Irvine, CA 92620",
  googleMaps: "https://www.google.com/maps/search/?api=1&query=6282+Irvine+Blvd+Ste+15+Irvine+CA+92620",
  instagram: "",      // salon Instagram URL (leave empty to hide the button)
  yelp: "",           // salon Yelp URL (leave empty to hide the button)
};

// Business hours per weekday (0=Sun, 1=Mon … 6=Sat). null = closed.
// open/close are 24-hour "HH:MM". Bookings are only accepted if the service ends by close.
export const HOURS = {
  0: null, // closed on Sunday
  1: { open: "09:00", close: "18:00" },
  2: { open: "09:00", close: "18:00" },
  3: { open: "09:00", close: "18:00" },
  4: { open: "09:00", close: "18:00" },
  5: { open: "09:00", close: "18:00" },
  6: { open: "09:00", close: "18:00" },
};

// Temporary closures on specific dates (YYYY-MM-DD). To block only part of a day, use 'Block time' in the admin page.
export const HOLIDAYS = ["2026-12-25", "2027-01-01"];

export const BOOKING = {
  slotMinutes: 30,        // booking time interval
  windowDays: 30,         // how many days ahead (from today) bookings are accepted
  minLeadMinutes: 60,     // minimum minutes from now before a booking can start
  cancelCutoffHours: 24,  // client online cancellation cutoff (hours before the booking). If changed, also update the terms and notice texts
};

// Working stylist (one). Only one booking per time slot.
export const STYLIST = { id: "michelle", name: "Michelle Kim", role: "Owner & Stylist" };

export const ADMIN_SESSION_HOURS = 12;   // how long an admin login stays valid
export const LOGIN_MAX_FAILURES = 5;     // after this many wrong attempts
export const LOGIN_LOCK_MINUTES = 15;    // login is blocked for this long
