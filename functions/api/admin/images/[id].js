import { json, readJson } from "../../../_lib/util.js";
import { removeObject } from "../../../_lib/media.js";

// PATCH /api/admin/images/:id — 대체 텍스트(설명) 수정
export async function onRequestPatch({ request, env, params }) {
  const body = await readJson(request);
  if (!body || typeof body.alt !== "string") return json({ error: "Invalid request." }, 400);
  const res = await env.DB.prepare("UPDATE site_images SET alt = ? WHERE id = ?").bind(body.alt.trim().slice(0, 150), params.id).run();
  if (res.meta.changes !== 1) return json({ error: "Image not found." }, 404);
  return json({ ok: true });
}

// DELETE /api/admin/images/:id — 목록에서 삭제 / 고정 자리는 기본 이미지로 되돌림
export async function onRequestDelete({ env, params }) {
  const row = await env.DB.prepare("SELECT * FROM site_images WHERE id = ?").bind(params.id).first();
  if (!row) return json({ error: "Image not found." }, 404);
  await env.DB.prepare("DELETE FROM site_images WHERE id = ?").bind(row.id).run();
  await removeObject(env, row.r2_key);
  return json({ ok: true });
}
