import { STYLIST } from "../../../_lib/config.js";
import {
  json, readJson, toMin, toHHMM, isHHMM, isValidDate, getService, randomCode,
  normalizeUSPhone, normalizeEmail, noConflictSql,
} from "../../../_lib/util.js";
import { mailBookingConfirmed, manageUrl } from "../../../_lib/mail.js";

// GET /api/admin/bookings?from=YYYY-MM-DD&to=YYYY-MM-DD  — bookings and blocked times in the range
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to") || from;
  if (!isValidDate(from) || !isValidDate(to)) return json({ error: "Please check the dates." }, 400);
  if (to < from) return json({ error: "The end date is before the start date." }, 400);

  const [b, k] = await env.DB.batch([
    env.DB.prepare(
      `SELECT id, code, name, phone, email, service_id, service_name, date, start_min, end_min, memo, status, source, cancelled_by, created_at
       FROM bookings WHERE date BETWEEN ? AND ? ORDER BY date, start_min`
    ).bind(from, to),
    env.DB.prepare("SELECT id, date, start_min, end_min, reason FROM blocks WHERE date BETWEEN ? AND ? ORDER BY date, start_min").bind(from, to),
  ]);
  const withTimes = (r) => ({ ...r, time: toHHMM(r.start_min), endTime: toHHMM(r.end_min) });
  return json({ bookings: b.results.map(withTimes), blocks: k.results.map(withTimes) });
}

// POST /api/admin/bookings  — add a phone booking
// { name, phone, email?, service, date, time, duration?, memo? }
// The admin can add bookings regardless of business hours or the booking window, but they must not overlap other bookings or blocked times
export async function onRequestPost({ request, env, waitUntil }) {
  const body = await readJson(request);
  if (!body) return json({ error: "Invalid request." }, 400);

  const name = String(body.name || "").trim().slice(0, 50);
  const phone = normalizeUSPhone(body.phone);
  const email = body.email ? normalizeEmail(body.email) : null;
  const memo = String(body.memo || "").trim().slice(0, 300);
  const date = String(body.date || "");
  const time = String(body.time || "");
  const service = await getService(env.DB, body.service);
  const duration = Number(body.duration) || service?.duration;

  if (!name) return json({ error: "Please enter the customer's name." }, 400);
  if (!phone) return json({ error: "Please enter a valid U.S. phone number." }, 400);
  if (body.email && !email) return json({ error: "The email address doesn't look right." }, 400);
  if (!service) return json({ error: "Please choose a service." }, 400);
  if (!Number.isInteger(duration) || duration < 5 || duration > 720) return json({ error: "Please enter how long the service takes (minutes)." }, 400);
  if (!isValidDate(date)) return json({ error: "Please choose a date." }, 400);
  if (!isHHMM(time)) return json({ error: "Please choose a time." }, 400);

  const start = toMin(time);
  const end = start + duration;
  if (end > 24 * 60) return json({ error: "The appointment must end by midnight." }, 400);

  const code = randomCode();
  const res = await env.DB.prepare(
    `INSERT INTO bookings (code, name, phone, email, service_id, service_name, designer_id, designer_name, date, start_min, end_min, memo, source)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, 'phone'
     WHERE ${noConflictSql(9, 10, 11, 13)}`
  )
    .bind(code, name, phone, email, service.id, service.name, STYLIST.id, STYLIST.name, date, start, end, memo, null)
    .run();
  if (res.meta.changes !== 1) return json({ error: "That time overlaps another booking or a blocked time." }, 409);

  if (email) {
    waitUntil(mailBookingConfirmed(env, { code, name, email, service_name: service.name, designer_name: STYLIST.name, date, start_min: start, end_min: end, manageUrl: manageUrl(request, code) }));
  }
  return json({ ok: true, code }, 201);
}
