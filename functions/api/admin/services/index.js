import { json, readJson, listServices } from "../../../_lib/util.js";
import { validateService } from "../../../_lib/validate-service.js";

// GET /api/admin/services — full menu including hidden items
export async function onRequestGet({ env }) {
  return json({ services: await listServices(env.DB, { includeHidden: true }) });
}

// POST /api/admin/services — add a service
export async function onRequestPost({ request, env }) {
  const body = await readJson(request);
  if (!body) return json({ error: "Invalid request." }, 400);
  const v = validateService(body);
  if (v.error) return json({ error: v.error }, 400);

  const base = v.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "service";
  const id = `${base}-${crypto.getRandomValues(new Uint16Array(1))[0].toString(36)}`;
  const { max } = await env.DB.prepare("SELECT coalesce(max(sort), 0) AS max FROM services WHERE category = ?").bind(v.category).first();
  await env.DB.prepare("INSERT INTO services (id, category, name, price, duration, pending, active, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(id, v.category, v.name, v.price, v.duration, v.pending, v.active, max ? max + 10 : 1000)
    .run();
  return json({ ok: true, id }, 201);
}
