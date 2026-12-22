import { BOOKING } from "../_lib/config.js";
import { json, readJson, nowLocal, addDays, toMin, toHHMM, isHHMM, normalizeUSPhone } from "../_lib/util.js";
import { clientIp, lockedFor, recordFailure } from "../_lib/auth.js";
import { mailBookingCancelled, mailStoreCancelled } from "../_lib/mail.js";

// POST /api/manage — client looks up and cancels a booking by confirmation number or phone number
//   { action: "lookup", query }             confirmation number: that one booking / phone number: all upcoming bookings
//   { action: "cancel", code, date, time }  date/time are the booking time the client saw on screen
export async function onRequestPost({ request, env, waitUntil }) {
  const body = await readJson(request);
  if (!body || !["lookup", "cancel"].includes(body.action)) return json({ error: "Invalid request." }, 400);

  // Prevents guessing numbers repeatedly. Counted separately from admin login failures.
  // Records are not cleared on success, so looking up a known number midway can't reset the count
  const who = `manage:${clientIp(request)}`;
  const wait = await lockedFor(env.DB, who);
  if (wait) {
    return json({ error: `Too many attempts. Please try again in ${Math.ceil(wait / 60)} minute(s), or call us.` }, 429, { "retry-after": String(wait) });
  }
  const input = String((body.action === "lookup" ? body.query : body.code) || "").trim().slice(0, 40);
  if (!input) return json({ error: "Please enter your confirmation number or phone number." }, 400);

  // ── Lookup by phone: only confirmed bookings that haven't passed yet ──
  const phone = body.action === "lookup" ? normalizeUSPhone(input) : null;
  if (phone) {
    const { results } = await env.DB.prepare(
      "SELECT * FROM bookings WHERE phone = ? AND status = 'confirmed' AND date >= ? ORDER BY date, start_min LIMIT 20"
    ).bind(phone, nowLocal().date).all();
    const bookings = results.map(view).filter((b) => b.state === "open" || b.state === "late");
    if (bookings.length) return json({ bookings });
    await recordFailure(env.DB, who);
    return json({ error: "We couldn't find an upcoming booking with that phone number." }, 404);
  }

  const code = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const b = await env.DB.prepare("SELECT * FROM bookings WHERE code = ?").bind(code).first();
  if (!b) {
    await recordFailure(env.DB, who);
    return json({ error: "We couldn't find that booking. Please check the confirmation number, or try your phone number." }, 404);
  }
  if (body.action === "lookup") return json({ bookings: [view(b)] });

  // ── Cancel ──
  const v = view(b);
  if (v.state !== "open") return json({ error: MESSAGES[v.state], booking: v }, 409);
  // Don't cancel if the salon changed the time or the status changed while the page was open
  const start = isHHMM(body.time) ? toMin(body.time) : -1;
  const res = await env.DB.prepare(
    `UPDATE bookings SET status = 'cancelled', cancelled_by = 'customer', cancelled_at = datetime('now')
     WHERE id = ? AND status = 'confirmed' AND date = ? AND start_min = ?`
  ).bind(b.id, String(body.date || ""), start).run();
  if (res.meta.changes !== 1) {
    const now = await env.DB.prepare("SELECT * FROM bookings WHERE id = ?").bind(b.id).first();
    return json({ error: "This booking has changed. Please check the details below and try again.", booking: now ? view(now) : null }, 409);
  }
  waitUntil(Promise.all([mailBookingCancelled(env, b), mailStoreCancelled(env, b)]));
  return json({ ok: true, booking: { ...v, state: "cancelled" } });
}

const MESSAGES = {
  late: `Online cancellation closes ${BOOKING.cancelCutoffHours} hours before the appointment. Please call us.`,
  past: "This appointment has already passed.",
  cancelled: "This booking is already cancelled.",
  closed: "This booking can't be cancelled online. Please call us.",
};

// Only what the client should see (no notes, email, etc.)
function view(b) {
  const now = nowLocal();
  const days = Math.round((Date.parse(b.date) - Date.parse(now.date)) / 86400000);
  const left = days * 1440 + b.start_min - now.minutes; // minutes until the booking, by the salon's clock
  const cutoff = BOOKING.cancelCutoffHours * 60;
  const state =
    b.status === "cancelled" ? "cancelled"
    : b.status !== "confirmed" ? "closed"
    : left <= 0 ? "past"
    : left < cutoff ? "late"
    : "open";
  const at = b.start_min - cutoff; // cancellation cutoff time (negative if before the previous day)
  const back = Math.floor(at / 1440);
  return {
    code: b.code, name: b.name, service: b.service_name, stylist: b.designer_name,
    date: b.date, time: toHHMM(b.start_min), endTime: toHHMM(b.end_min),
    state, deadline: { date: addDays(b.date, back), time: toHHMM(at - back * 1440) },
  };
}
