import { json, isAdmin } from "../../../_lib/util.js";

const STATUSES = ["confirmed", "done", "noshow", "cancelled"];

// PATCH /api/admin/bookings/:id  { status }  — 예약 상태 변경 (완료 · 노쇼 · 취소)
export async function onRequestPatch({ request, env, params }) {
  if (!(await isAdmin(request, env))) return json({ error: "비밀번호가 올바르지 않습니다." }, 401);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "잘못된 요청입니다." }, 400);
  }
  if (!STATUSES.includes(body.status)) return json({ error: "상태 값이 올바르지 않습니다." }, 400);

  const res = await env.DB.prepare("UPDATE bookings SET status = ? WHERE id = ?").bind(body.status, Number(params.id)).run();
  if (res.meta.changes !== 1) return json({ error: "예약을 찾을 수 없습니다." }, 404);
  return json({ ok: true });
}
