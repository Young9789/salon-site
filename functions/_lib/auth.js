import { ADMIN_SESSION_HOURS, LOGIN_MAX_FAILURES, LOGIN_LOCK_MINUTES } from "./config.js";
import { sha256Hex, safeEqual } from "./util.js";

// 관리자 로그인은 비밀번호를 브라우저에 저장하지 않고,
// 서버가 발급한 무작위 세션 토큰을 HttpOnly 쿠키로만 주고받습니다. (DB에는 토큰의 해시만 저장)
const COOKIE = "posh_admin";
const nowSec = () => Math.floor(Date.now() / 1000);

function readCookie(request, name) {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}

const cookieHeader = (value, maxAge) =>
  `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;

export const clientIp = (request) => request.headers.get("cf-connecting-ip") || "local";

// 최근 LOGIN_LOCK_MINUTES 동안 실패가 LOGIN_MAX_FAILURES번 이상이면 남은 대기 시간(초), 아니면 0
export async function lockedFor(db, ip) {
  const since = nowSec() - LOGIN_LOCK_MINUTES * 60;
  const row = await db
    .prepare("SELECT count(*) AS n, min(at) AS first FROM login_failures WHERE ip = ? AND at > ?")
    .bind(ip, since)
    .first();
  if (row.n < LOGIN_MAX_FAILURES) return 0;
  return Math.max(1, row.first + LOGIN_LOCK_MINUTES * 60 - nowSec());
}

export async function recordFailure(db, ip) {
  const cutoff = nowSec() - 24 * 3600;
  await db.batch([
    db.prepare("INSERT INTO login_failures (ip, at) VALUES (?, ?)").bind(ip, nowSec()),
    db.prepare("DELETE FROM login_failures WHERE at < ?").bind(cutoff), // 오래된 기록 정리
  ]);
}

export const clearFailures = (db, ip) => db.prepare("DELETE FROM login_failures WHERE ip = ?").bind(ip).run();

export const checkPassword = (given, env) => (env.ADMIN_PASSWORD ? safeEqual(String(given || ""), env.ADMIN_PASSWORD) : false);

// 새 세션을 만들고 Set-Cookie 헤더 값을 돌려줌
export async function createSession(db) {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const maxAge = ADMIN_SESSION_HOURS * 3600;
  await db.batch([
    db.prepare("INSERT INTO admin_sessions (token_hash, expires_at) VALUES (?, ?)").bind(await sha256Hex(token), nowSec() + maxAge),
    db.prepare("DELETE FROM admin_sessions WHERE expires_at < ?").bind(nowSec()), // 만료된 세션 정리
  ]);
  return cookieHeader(token, maxAge);
}

// 유효한 세션이면 true
export async function hasSession(request, db) {
  const token = readCookie(request, COOKIE);
  if (!token) return false;
  const row = await db
    .prepare("SELECT 1 AS ok FROM admin_sessions WHERE token_hash = ? AND expires_at > ?")
    .bind(await sha256Hex(token), nowSec())
    .first();
  return !!row;
}

// 세션 삭제 후 쿠키를 지우는 Set-Cookie 헤더 값을 돌려줌
export async function destroySession(request, db) {
  const token = readCookie(request, COOKIE);
  if (token) await db.prepare("DELETE FROM admin_sessions WHERE token_hash = ?").bind(await sha256Hex(token)).run();
  return cookieHeader("", 0);
}
