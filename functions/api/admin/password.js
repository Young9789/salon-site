import { json, readJson } from "../../_lib/util.js";
import { clientIp, lockedFor, recordFailure, clearFailures, checkPassword, setPassword, endOtherSessions } from "../../_lib/auth.js";

// POST /api/admin/password { current, next } — change the admin password
// Re-checks the current password (wrong attempts count toward the same limit as login), and after the change signs out all other devices
export async function onRequestPost({ request, env }) {
  const body = await readJson(request);
  if (!body) return json({ error: "Invalid request." }, 400);
  const next = String(body.next || "");

  const ip = clientIp(request);
  const wait = await lockedFor(env.DB, ip);
  if (wait) return json({ error: `Too many failed attempts. Please try again in ${Math.ceil(wait / 60)} minute(s).` }, 429, { "retry-after": String(wait) });
  if (!(await checkPassword(body.current, env))) {
    await recordFailure(env.DB, ip);
    return json({ error: "Your current password is incorrect." }, 400);
  }
  await clearFailures(env.DB, ip);

  if (next.length < 10) return json({ error: "The new password must be at least 10 characters." }, 400);
  if (next.length > 200) return json({ error: "The new password is too long." }, 400);
  if (next === String(body.current)) return json({ error: "The new password must be different from the current one." }, 400);
  if (/^(.)\1+$/.test(next) || /^(0123456789|1234567890|password|qwerty)/i.test(next)) return json({ error: "Please choose a less predictable password." }, 400);

  await setPassword(env.DB, next);
  await endOtherSessions(request, env.DB);
  return json({ ok: true });
}
