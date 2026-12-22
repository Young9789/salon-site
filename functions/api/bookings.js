import { STYLIST } from "../_lib/config.js";
import {
  json, readJson, toMin, toHHMM, isHHMM, getService, availableStarts, randomCode,
  normalizeUSPhone, normalizeEmail, noConflictSql,
} from "../_lib/util.js";
import { mailBookingConfirmed, mailStoreNewBooking, manageUrl } from "../_lib/mail.js";

// POST /api/bookings  — client online booking
export async function onRequestPost({ request, env, waitUntil }) {
  const body = await readJson(request);
  if (!body) return json({ error: "Invalid request." }, 400);

  // hidden field for spam bots
  if (body.website) return json({ error: "Invalid request." }, 400);

  const name = String(body.name || "").trim().slice(0, 50);
  const phone = normalizeUSPhone(body.phone); // stored as 10 digits
  const email = normalizeEmail(body.email);
  const memo = String(body.memo || "").trim().slice(0, 300);
  const date = String(body.date || "");
  const time = String(body.time || "");
  const service = await getService(env.DB, body.service);

  if (!name) return json({ error: "Please enter your name." }, 400);
  if (!phone) return json({ error: "Please enter a valid U.S. phone number." }, 400);
  if (!email) return json({ error: "Please enter a valid email address." }, 400);
  if (!service || !service.active) return json({ error: "Please choose a service." }, 400);
  if (!service.duration) return json({ error: "Please call us to book this service." }, 400);
  if (!isHHMM(time)) return json({ error: "Please choose a time." }, 400);
  if (!body.agree) return json({ error: "Please agree to the Terms and Privacy Policy." }, 400);

  const start = toMin(time);
  const end = start + service.duration;
  const starts = await availableStarts(env.DB, date, service.duration);
  if (!starts.includes(start)) return json({ error: "Sorry, that time is no longer available. Please choose another time." }, 409);

  // Save only if there is no overlapping booking or blocked time (only one succeeds even if they arrive at once)
  const code = randomCode();
  const res = await env.DB.prepare(
    `INSERT INTO bookings (code, name, phone, email, service_id, service_name, designer_id, designer_name, date, start_min, end_min, memo, source)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, 'online'
     WHERE ${noConflictSql(9, 10, 11, 13)}`
  )
    .bind(code, name, phone, email, service.id, service.name, STYLIST.id, STYLIST.name, date, start, end, memo, null)
    .run();
  if (res.meta.changes !== 1) return json({ error: "Someone just booked that time. Please choose another time." }, 409);

  const booking = { code, name, phone, email, memo, service_name: service.name, designer_name: STYLIST.name, date, start_min: start, end_min: end, manageUrl: manageUrl(request, code) };
  waitUntil(Promise.all([mailBookingConfirmed(env, booking), mailStoreNewBooking(env, booking)]));

  return json({
    ok: true,
    booking: { code, name, email, service: service.name, stylist: STYLIST.name, date, time: toHHMM(start), endTime: toHHMM(end) },
  }, 201);
}
