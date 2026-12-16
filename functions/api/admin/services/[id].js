import { json, readJson } from "../../../_lib/util.js";
import { validateService } from "../../../_lib/validate-service.js";

// PATCH /api/admin/services/:id — 메뉴 수정 (이미 들어온 예약의 시술명·시간은 바뀌지 않음)
export async function onRequestPatch({ request, env, params }) {
  const body = await readJson(request);
  if (!body) return json({ error: "Invalid request." }, 400);
  const v = validateService(body);
  if (v.error) return json({ error: v.error }, 400);
  const res = await env.DB.prepare("UPDATE services SET category = ?, name = ?, price = ?, duration = ?, pending = ?, active = ? WHERE id = ?")
    .bind(v.category, v.name, v.price, v.duration, v.pending, v.active, params.id)
    .run();
  if (res.meta.changes !== 1) return json({ error: "Service not found." }, 404);
  return json({ ok: true });
}

// DELETE /api/admin/services/:id — 메뉴 삭제 (이미 들어온 예약에는 시술명이 남아 있음)
export async function onRequestDelete({ env, params }) {
  const res = await env.DB.prepare("DELETE FROM services WHERE id = ?").bind(params.id).run();
  if (res.meta.changes !== 1) return json({ error: "Service not found." }, 404);
  return json({ ok: true });
}
