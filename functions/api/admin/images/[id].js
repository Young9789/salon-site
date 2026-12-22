import { json, readJson } from "../../../_lib/util.js";
import { removeObject } from "../../../_lib/media.js";

// PATCH /api/admin/images/:id — edit the alt text (description)
export async function onRequestPatch({ request, env, params }) {
  const body = await readJson(request);
  if (!body || typeof body.alt !== "string") return json({ error: "Invalid request." }, 400);
  const res = await env.DB.prepare("UPDATE site_images SET alt = ? WHERE id = ?").bind(body.alt.trim().slice(0, 150), params.id).run();
  if (res.meta.changes !== 1) return json({ error: "Image not found." }, 404);
  return json({ ok: true });
}

// DELETE /api/admin/images/:id — remove from a list / reset a fixed spot to the default image
export async function onRequestDelete({ env, params }) {
  const row = await env.DB.prepare("SELECT * FROM site_images WHERE id = ?").bind(params.id).first();
  if (!row) return json({ error: "Image not found." }, 404);
  await env.DB.prepare("DELETE FROM site_images WHERE id = ?").bind(row.id).run();
  await removeObject(env, row.r2_key);
  return json({ ok: true });
}
