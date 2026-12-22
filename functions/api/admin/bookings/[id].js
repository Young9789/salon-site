import { json, readJson, toMin, isHHMM, isValidDate, noConflictSql } from "../../../_lib/util.js";
import { mailEnabled, mailBookingRescheduled, mailBookingCancelled } from "../../../_lib/mail.js";

const STATUSES = ["confirmed", "done", "noshow", "cancelled"];

// PATCH /api/admin/bookings/:id
//   { status }        — change status (confirmed · completed · no-show · cancelled)
//   { status: "cancelled", by }  — by: staff (salon reasons) | customer_request (client asked by phone etc.)
//                       cancelled_by = customer means the client cancelled it themselves on /manage
//   { date, time }    — reschedule (service duration stays the same)
export async function onRequestPatch({ request, env, params, waitUntil }) {
  const body = await readJson(request);
  if (!body) return json({ error: "Invalid request." }, 400);
  const id = Number(params.id);
  const b = await env.DB.prepare("SELECT * FROM bookings WHERE id = ?").bind(id).first();
  if (!b) return json({ error: "Booking not found." }, 404);

  // ── Reschedule ──
  if (body.date !== undefined || body.time !== undefined) {
    const date = String(body.date || "");
    const time = String(body.time || "");
    if (!isValidDate(date)) return json({ error: "Please choose a date." }, 400);
    if (!isHHMM(time)) return json({ error: "Please choose a time." }, 400);
    if (b.status === "cancelled") return json({ error: "This booking is cancelled. Restore it first." }, 400);
    const start = toMin(time);
    const end = start + (b.end_min - b.start_min);
    if (end > 24 * 60) return json({ error: "The appointment must end by midnight." }, 400);

    const res = await env.DB.prepare(`UPDATE bookings SET date = ?1, start_min = ?2, end_min = ?3 WHERE id = ?4 AND ${noConflictSql(1, 2, 3, 4)}`)
      .bind(date, start, end, id)
      .run();
    if (res.meta.changes !== 1) return json({ error: "That time overlaps another booking or a blocked time." }, 409);
    if (b.email) waitUntil(mailBookingRescheduled(env, { ...b, date, start_min: start, end_min: end }));
    return json({ ok: true, emailed: !!b.email && mailEnabled(env) });
  }

  // ── Status change ──
  if (!STATUSES.includes(body.status)) return json({ error: "Invalid status." }, 400);
  const by = body.by ?? "staff";
  if (body.status === "cancelled" && !["staff", "customer_request"].includes(by)) return json({ error: "Please choose who cancelled." }, 400);
  let res;
  if (b.status === "cancelled" && body.status !== "cancelled") {
    // When restoring a cancelled booking, check whether another booking took the slot in the meantime
    res = await env.DB.prepare(`UPDATE bookings SET status = ?5, cancelled_by = NULL, cancelled_at = NULL WHERE id = ?4 AND ${noConflictSql(1, 2, 3, 4)}`)
      .bind(b.date, b.start_min, b.end_min, id, body.status)
      .run();
    if (res.meta.changes !== 1) return json({ error: "Can't restore: that time is now taken by another booking or blocked." }, 409);
  } else if (body.status === "cancelled") {
    // If already cancelled, only update who requested it. A record of the client cancelling online is never changed
    await env.DB.prepare(
      `UPDATE bookings SET status = 'cancelled', cancelled_by = ?1, cancelled_at = CASE WHEN status = 'cancelled' THEN cancelled_at ELSE datetime('now') END
       WHERE id = ?2 AND NOT (status = 'cancelled' AND cancelled_by IS 'customer')`
    ).bind(by, id).run();
  } else {
    await env.DB.prepare("UPDATE bookings SET status = ? WHERE id = ?").bind(body.status, id).run();
  }
  const emailed = body.status === "cancelled" && b.status !== "cancelled" && !!b.email;
  if (emailed) waitUntil(mailBookingCancelled(env, b));
  return json({ ok: true, emailed: emailed && mailEnabled(env) });
}
