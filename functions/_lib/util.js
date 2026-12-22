import { TIME_ZONE, BOOKING } from "./config.js";
import { getSettings } from "./settings.js";

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export const toMin = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
export const toHHMM = (min) =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
export const isHHMM = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || ""));

// Current date (YYYY-MM-DD) and minutes since midnight in the salon time zone (TIME_ZONE). Daylight saving applied automatically
const nowFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
export function nowLocal() {
  const p = Object.fromEntries(nowFmt.formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

export function addDays(dateStr, n) {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const isValidDate = (s) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s + "T00:00:00Z")) && new Date(s + "T00:00:00Z").toISOString().startsWith(s);

// Business hours for that date (null if closed). Does not check the booking window
// settings: result of getSettings() (hours and closed dates changed in the admin page)
export function openHours(dateStr, settings) {
  if (!isValidDate(dateStr) || settings.holidays.includes(dateStr)) return null;
  const h = settings.hours[new Date(dateStr + "T00:00:00Z").getUTCDay()];
  return h ? { open: toMin(h.open), close: toMin(h.close) } : null;
}

// For client online booking: null if closed or outside the booking window
export function bookableHours(dateStr, settings) {
  const today = nowLocal().date;
  if (!isValidDate(dateStr) || dateStr < today || dateStr > addDays(today, BOOKING.windowDays)) return null;
  return openHours(dateStr, settings);
}

// US phone number: 10 digits (a leading country code 1 is allowed). First digit of area code and exchange is 2–9.
export function normalizeUSPhone(input) {
  let d = String(input || "").replace(/\D/g, "");
  if (d.length === 11 && d[0] === "1") d = d.slice(1);
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(d) ? d : null;
}
export const formatUSPhone = (d) => (/^\d{10}$/.test(d) ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : d);

export function normalizeEmail(input) {
  const e = String(input || "").trim().toLowerCase();
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : null;
}

// ── Services (DB) ──
export async function listServices(db, { includeHidden = false } = {}) {
  const { results } = await db
    .prepare(`SELECT * FROM services ${includeHidden ? "" : "WHERE active = 1"} ORDER BY sort, name`)
    .all();
  return results;
}
export const getService = (db, id) => db.prepare("SELECT * FROM services WHERE id = ?").bind(String(id || "")).first();

// Public: excludes admin-only fields (pending)
export const publicService = ({ id, category, name, price, duration }) => ({ id, category, name, price, duration });

// ── Time overlaps ──
// Bookings (excluding cancelled) and blocked times on that date
export async function busyRanges(db, dateStr, excludeBookingId = null) {
  const [b, k] = await db.batch([
    db.prepare("SELECT start_min, end_min FROM bookings WHERE date = ? AND status != 'cancelled' AND id IS NOT ?").bind(dateStr, excludeBookingId),
    db.prepare("SELECT start_min, end_min FROM blocks WHERE date = ?").bind(dateStr),
  ]);
  return [...b.results, ...k.results];
}
export const overlaps = (ranges, start, end) => ranges.some((r) => start < r.end_min && r.start_min < end);

// Bookable start times to show clients (array of minutes)
export async function availableStarts(db, dateStr, duration) {
  const hours = bookableHours(dateStr, await getSettings(db));
  if (!hours || !duration) return [];
  const busy = await busyRanges(db, dateStr);
  const now = nowLocal();
  const earliest = dateStr === now.date ? now.minutes + BOOKING.minLeadMinutes : -1;
  const out = [];
  for (let t = hours.open; t + duration <= hours.close; t += BOOKING.slotMinutes) {
    if (t >= earliest && !overlaps(busy, t, t + duration)) out.push(t);
  }
  return out;
}

// SQL condition added so the statement only runs when it doesn't overlap other bookings or blocked times.
// Even if two requests arrive at once, D1 processes writes one at a time, so only one succeeds
// Arguments are binding numbers: d = date, s = start, e = end, x = booking id to exclude (NULL if none)
export const noConflictSql = (d, s, e, x) => `
  NOT EXISTS (SELECT 1 FROM bookings WHERE date = ?${d} AND status != 'cancelled' AND id IS NOT ?${x} AND start_min < ?${e} AND end_min > ?${s})
  AND NOT EXISTS (SELECT 1 FROM blocks WHERE date = ?${d} AND start_min < ?${e} AND end_min > ?${s})`;

export function randomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Compare hashes of equal length in constant time
export async function safeEqual(a, b) {
  const [x, y] = await Promise.all([sha256Hex(a), sha256Hex(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}
