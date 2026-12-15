import { json, toHHMM, isAdmin, isValidDate } from "../../../_lib/util.js";

// GET /api/admin/bookings?from=YYYY-MM-DD&to=YYYY-MM-DD  — 관리자용 예약 목록
export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Incorrect password." }, 401);

  const url = new URL(request.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to") || from;
  if (!isValidDate(from) || !isValidDate(to)) return json({ error: "Please check the dates." }, 400);

  const { results } = await env.DB.prepare(
    `SELECT id, code, name, phone, service_name, designer_id, designer_name, date, start_min, end_min, memo, status, any_designer, created_at
     FROM bookings WHERE date BETWEEN ? AND ? ORDER BY date, start_min, designer_name`
  )
    .bind(from, to)
    .all();

  return json({
    bookings: results.map((b) => ({ ...b, time: toHHMM(b.start_min), endTime: toHHMM(b.end_min) })),
  });
}
