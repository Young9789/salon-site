import { json } from "../../_lib/util.js";
import { destroySession } from "../../_lib/auth.js";

// POST /api/admin/logout
export async function onRequestPost({ request, env }) {
  return json({ ok: true }, 200, { "set-cookie": await destroySession(request, env.DB) });
}
