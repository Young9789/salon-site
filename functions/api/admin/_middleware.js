import { json } from "../../_lib/util.js";
import { hasSession } from "../../_lib/auth.js";

// /api/admin/* /api/admin/* requires a login session (except login itself)
export async function onRequest({ request, env, next }) {
  const path = new URL(request.url).pathname;
  if (path === "/api/admin/login") return next();

  // Block requests sent from other sites (a second check on top of the SameSite cookie)
  // Plain HTML forms can't send JSON or image/*, so only these two are allowed (images only at the upload URL)
  const type = String(request.headers.get("content-type") || "").toLowerCase();
  const isImageUpload = request.method === "POST" && path === "/api/admin/images" && /^image\/(jpeg|png|webp)\b/.test(type);
  if (request.method !== "GET" && !type.includes("application/json") && !isImageUpload) {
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
