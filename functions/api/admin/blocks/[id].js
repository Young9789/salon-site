import { json } from "../../../_lib/util.js";

// DELETE /api/admin/blocks/:id  — 막아 둔 시간 풀기
export async function onRequestDelete({ env, params }) {
  const res = await env.DB.prepare("DELETE FROM blocks WHERE id = ?").bind(Number(params.id)).run();
  if (res.meta.changes !== 1) return json({ error: "Blocked time not found." }, 404);
  return json({ ok: true });
}
