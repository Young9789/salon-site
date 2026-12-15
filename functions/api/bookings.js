import { json, toMin, toHHMM, findService, findDesigner, availableSlots, randomCode, normalizeUSPhone } from "../_lib/util.js";

// POST /api/bookings  — 고객 예약 생성
export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request." }, 400);
  }

  // 스팸 봇용 숨김 필드
  if (body.website) return json({ error: "Invalid request." }, 400);

  const name = String(body.name || "").trim().slice(0, 30);
  const phone = normalizeUSPhone(body.phone); // 숫자 10자리로 저장
  const memo = String(body.memo || "").trim().slice(0, 300);
  const date = String(body.date || "");
  const time = String(body.time || "");
  const service = findService(body.service);
  const designerReq = body.designer || "any";

  if (!name) return json({ error: "Please enter your name." }, 400);
  if (!phone) return json({ error: "Please enter a valid U.S. phone number." }, 400);
  if (!service) return json({ error: "Please choose a service." }, 400);
  if (designerReq !== "any" && !findDesigner(designerReq)) return json({ error: "Invalid stylist." }, 400);
  if (!/^\d{2}:\d{2}$/.test(time)) return json({ error: "Please choose a time." }, 400);
  if (!body.agree) return json({ error: "Please agree to the privacy notice." }, 400);

  const start = toMin(time);
  const end = start + service.duration;

  const slots = await availableSlots(env.DB, date, service, designerReq);
  const slot = slots.find((s) => s.start === start);
  if (!slot) return json({ error: "Sorry, that time is no longer available. Please choose another time." }, 409);

  // 동시에 같은 시간 예약이 들어와도 겹치지 않도록, 겹치는 예약이 없을 때만 저장
  for (const designerId of slot.designers) {
    const designer = findDesigner(designerId);
    const code = randomCode();
    const res = await env.DB.prepare(
      `INSERT INTO bookings (code, name, phone, service_id, service_name, designer_id, designer_name, date, start_min, end_min, memo, any_designer)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12
       WHERE NOT EXISTS (
         SELECT 1 FROM bookings
         WHERE date = ?8 AND designer_id = ?6 AND status != 'cancelled'
           AND start_min < ?10 AND end_min > ?9
       )`
    )
      .bind(code, name, phone, service.id, service.name, designer.id, designer.name, date, start, end, memo, designerReq === "any" ? 1 : 0)
      .run();

    if (res.meta.changes === 1) {
      return json({
        ok: true,
        booking: { code, name, service: service.name, designer: `${designer.name} (${designer.role})`, date, time: toHHMM(start), endTime: toHHMM(end) },
      }, 201);
    }
  }
  return json({ error: "Someone just booked that time. Please choose another time." }, 409);
}
