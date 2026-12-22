import { json, readJson } from "../../_lib/util.js";
import { clientIp, lockedFor, recordFailure, clearFailures, checkPassword, createSession, passwordConfigured } from "../../_lib/auth.js";

// POST /api/admin/login  { password }
// Success: issue a session cookie. Repeated failures block login for a while
export async function onRequestPost({ request, env }) {
  const body = await readJson(request);
  if (!body) return json({ error: "Invalid request." }, 400);

  try {
    if (!(await passwordConfigured(env))) return json({ error: "Admin password is not set up on the server." }, 503);
    const ip = clientIp(request);
    const wait = await lockedFor(env.DB, ip);
    if (wait) {
      return json({ error: `Too many failed attempts. Please try again in ${Math.ceil(wait / 60)} minute(s).` }, 429, { "retry-after": String(wait) });
    }
    if (!(await checkPassword(body.password, env))) {
      await recordFailure(env.DB, ip);
      return json({ error: "Incorrect password." }, 401);
    }
    await clearFailures(env.DB, ip);
    return json({ ok: true }, 200, { "set-cookie": await createSession(env.DB) });
  } catch (err) {
    console.log(`[admin] login failed: ${err?.stack || err}`);
    return json({ error: "Server error. Please try again in a moment." }, 500);
  }
}
