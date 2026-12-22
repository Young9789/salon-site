import { ADMIN_SESSION_HOURS, LOGIN_MAX_FAILURES, LOGIN_LOCK_MINUTES } from "./config.js";
import { sha256Hex, safeEqual } from "./util.js";

// Admin login never stores the password in the browser;
// only a random session token issued by the server is exchanged, via an HttpOnly cookie. (The DB stores only the token's hash)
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

// Seconds left to wait if there were LOGIN_MAX_FAILURES or more failures in the last LOGIN_LOCK_MINUTES, otherwise 0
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
    db.prepare("DELETE FROM login_failures WHERE at < ?").bind(cutoff), // clean up old records
  ]);
}

export const clearFailures = (db, ip) => db.prepare("DELETE FROM login_failures WHERE ip = ?").bind(ip).run();

// ── Password ──
// When the password is changed in the admin page, it is stored in the DB (settings.admin_password) as a PBKDF2 hash and used from then on.
// If it has never been changed, the Cloudflare secret ADMIN_PASSWORD is used.
const PBKDF2_ITER = 100000; // maximum iteration count allowed in Workers
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function pbkdf2(password, salt, iter) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256);
}

async function storedHash(db) {
  try {
    const row = await db.prepare("SELECT value FROM settings WHERE key = 'admin_password'").first();
    return row ? JSON.parse(row.value) : null;
  } catch {
    return null; // when the settings table doesn't exist yet
  }
}

// Whether any password is set (DB hash or secret)
export const passwordConfigured = async (env) => !!env.ADMIN_PASSWORD || !!(await storedHash(env.DB));

export async function checkPassword(given, env) {
  const pw = String(given || "");
  const stored = await storedHash(env.DB);
  if (stored) {
    const hash = await pbkdf2(pw, unb64(stored.salt), stored.iter);
    return safeEqual(b64(hash), stored.hash);
  }
  return env.ADMIN_PASSWORD ? safeEqual(pw, env.ADMIN_PASSWORD) : false;
}

export async function setPassword(db, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, salt, PBKDF2_ITER);
  const value = JSON.stringify({ alg: "pbkdf2-sha256", iter: PBKDF2_ITER, salt: b64(salt), hash: b64(hash) });
  await db
    .prepare("INSERT INTO settings (key, value, updated_at) VALUES ('admin_password', ?1, datetime('now')) ON CONFLICT(key) DO UPDATE SET value = ?1, updated_at = datetime('now')")
    .bind(value)
    .run();
}

// Keep only the current session and sign out all other devices (after a password change)
export async function endOtherSessions(request, db) {
  const token = readCookie(request, COOKIE);
  const keep = token ? await sha256Hex(token) : "";
  await db.prepare("DELETE FROM admin_sessions WHERE token_hash != ?").bind(keep).run();
}

// Create a new session and return the Set-Cookie header value
export async function createSession(db) {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const maxAge = ADMIN_SESSION_HOURS * 3600;
  await db.batch([
    db.prepare("INSERT INTO admin_sessions (token_hash, expires_at) VALUES (?, ?)").bind(await sha256Hex(token), nowSec() + maxAge),
    db.prepare("DELETE FROM admin_sessions WHERE expires_at < ?").bind(nowSec()), // clean up expired sessions
  ]);
  return cookieHeader(token, maxAge);
}

// true if the session is valid
export async function hasSession(request, db) {
  const token = readCookie(request, COOKIE);
  if (!token) return false;
  const row = await db
    .prepare("SELECT 1 AS ok FROM admin_sessions WHERE token_hash = ? AND expires_at > ?")
    .bind(await sha256Hex(token), nowSec())
    .first();
  return !!row;
}

// Delete the session and return a Set-Cookie header value that clears the cookie
export async function destroySession(request, db) {
  const token = readCookie(request, COOKIE);
  if (token) await db.prepare("DELETE FROM admin_sessions WHERE token_hash = ?").bind(await sha256Hex(token)).run();
  return cookieHeader("", 0);
}
