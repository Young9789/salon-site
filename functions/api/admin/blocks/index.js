import { json, readJson, toMin, isHHMM, isValidDate } from "../../../_lib/util.js";

// POST /api/admin/blocks  { date, allDay?, start?, end?, reason? }  — block bookings for a specific time
// Existing bookings are left as they are; returns how many bookings overlap
export async function onRequestPost({ request, env }) {
  const body = await readJson(request);
  if (!body) return json({ error: "Invalid request." }, 400);
  const date = String(body.date || "");
  if (!isValidDate(date)) return json({ error: "Please choose a date." }, 400);

  let start = 0, end = 24 * 60;
  if (!body.allDay) {
    if (!isHHMM(body.start) || !isHHMM(body.end)) return json({ error: "Please choose a start and end time." }, 400);
    start = toMin(body.start);
    end = toMin(body.end);
    if (end <= start) return json({ error: "The end time must be after the start time." }, 400);
  }
  const reason = String(body.reason || "").trim().slice(0, 100);

  const [, overlap] = await env.DB.batch([
    env.DB.prepare("INSERT INTO blocks (date, start_min, end_min, reason) VALUES (?, ?, ?, ?)").bind(date, start, end, reason),
    env.DB.prepare("SELECT count(*) AS n FROM bookings WHERE date = ? AND status != 'cancelled' AND start_min < ? AND end_min > ?").bind(date, end, start),
  ]);
  return json({ ok: true, overlappingBookings: overlap.results[0].n }, 201);
}
