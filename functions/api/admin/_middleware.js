import { json } from "../../_lib/util.js";
import { hasSession } from "../../_lib/auth.js";

// /api/admin/* 는 로그인 세션이 있어야 사용 가능 (로그인 자체는 제외)
export async function onRequest({ request, env, next }) {
  const path = new URL(request.url).pathname;
  if (path === "/api/admin/login") return next();

  // 다른 사이트에서 보낸 요청 차단 (SameSite 쿠키에 더한 이중 확인)
  if (request.method !== "GET" && !String(request.headers.get("content-type") || "").includes("application/json")) {
    return json({ error: "Invalid request." }, 400);
  }
  try {
    if (!(await hasSession(request, env.DB))) return json({ error: "Your session has expired. Please log in again." }, 401);
    return await next();
  } catch (err) {
    console.log(`[admin] ${request.method} ${path} failed: ${err?.stack || err}`);
    return json({ error: "Server error. Please try again in a moment." }, 500);
  }
}
