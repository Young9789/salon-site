import { json, readJson } from "../../../_lib/util.js";
import { isList } from "../../../_lib/media.js";

// POST /api/admin/images/reorder { list: "lookbook", ids: [3, 1, 2] } — save list order
export async function onRequestPost({ request, env }) {
  const body = await readJson(request);
  if (!body || !isList(body.list) || !Array.isArray(body.ids)) return json({ error: "Invalid request." }, 400);
  const ids = body.ids.map(Number);
  const { results } = await env.DB.prepare("SELECT id FROM site_images WHERE slot = ?").bind(body.list).all();
  const current = new Set(results.map((r) => r.id));
  if (ids.length !== current.size || new Set(ids).size !== ids.length || !ids.every((id) => current.has(id))) {
    return json({ error: "The list changed in the meantime. Please refresh and try again." }, 409);
  }
  await env.DB.batch(ids.map((id, i) => env.DB.prepare("UPDATE site_images SET sort = ? WHERE id = ? AND slot = ?").bind(i + 1, id, body.list)));
  return json({ ok: true });
}
