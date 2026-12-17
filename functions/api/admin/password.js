import { json, readJson } from "../../_lib/util.js";
import { clientIp, lockedFor, recordFailure, clearFailures, checkPassword, setPassword, endOtherSessions } from "../../_lib/auth.js";

// POST /api/admin/password { current, next } — 관리자 비밀번호 변경
// 현재 비밀번호를 다시 확인하고(틀리면 로그인과 같은 횟수 제한 적용), 바꾼 뒤 다른 기기의 로그인은 모두 끊음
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
