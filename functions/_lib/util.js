import { TIME_ZONE, BOOKING } from "./config.js";
import { getSettings } from "./settings.js";

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export const toMin = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
export const toHHMM = (min) =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
export const isHHMM = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || ""));

// 매장 시간대(TIME_ZONE) 기준 현재 날짜(YYYY-MM-DD)와 0시부터의 분. 서머타임 자동 반영
const nowFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
export function nowLocal() {
  const p = Object.fromEntries(nowFmt.formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

export function addDays(dateStr, n) {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const isValidDate = (s) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s + "T00:00:00Z")) && new Date(s + "T00:00:00Z").toISOString().startsWith(s);

// 그 날짜의 영업시간 (휴무면 null). 예약 가능 기간은 따지지 않음
// settings: getSettings() 결과 (관리자에서 바꾼 영업시간·휴무일)
export function openHours(dateStr, settings) {
  if (!isValidDate(dateStr) || settings.holidays.includes(dateStr)) return null;
  const h = settings.hours[new Date(dateStr + "T00:00:00Z").getUTCDay()];
  return h ? { open: toMin(h.open), close: toMin(h.close) } : null;
}

// 고객 온라인 예약용: 휴무·예약 가능 기간 밖이면 null
export function bookableHours(dateStr, settings) {
  const today = nowLocal().date;
  if (!isValidDate(dateStr) || dateStr < today || dateStr > addDays(today, BOOKING.windowDays)) return null;
  return openHours(dateStr, settings);
}

// 미국 전화번호: 10자리(앞에 국가번호 1은 허용). 지역번호·국번 첫 자리는 2~9.
export function normalizeUSPhone(input) {
  let d = String(input || "").replace(/\D/g, "");
  if (d.length === 11 && d[0] === "1") d = d.slice(1);
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(d) ? d : null;
}
export const formatUSPhone = (d) => (/^\d{10}$/.test(d) ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : d);

export function normalizeEmail(input) {
  const e = String(input || "").trim().toLowerCase();
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : null;
}

// ── 시술 메뉴 (DB) ──
export async function listServices(db, { includeHidden = false } = {}) {
  const { results } = await db
    .prepare(`SELECT * FROM services ${includeHidden ? "" : "WHERE active = 1"} ORDER BY sort, name`)
    .all();
  return results;
}
export const getService = (db, id) => db.prepare("SELECT * FROM services WHERE id = ?").bind(String(id || "")).first();

// 공개용: 관리자 전용 필드(pending) 제외
export const publicService = ({ id, category, name, price, duration }) => ({ id, category, name, price, duration });

// ── 시간 겹침 ──
// 그 날짜의 예약(취소 제외)과 막힌 시간
export async function busyRanges(db, dateStr, excludeBookingId = null) {
  const [b, k] = await db.batch([
    db.prepare("SELECT start_min, end_min FROM bookings WHERE date = ? AND status != 'cancelled' AND id IS NOT ?").bind(dateStr, excludeBookingId),
    db.prepare("SELECT start_min, end_min FROM blocks WHERE date = ?").bind(dateStr),
  ]);
  return [...b.results, ...k.results];
}
export const overlaps = (ranges, start, end) => ranges.some((r) => start < r.end_min && r.start_min < end);

// 고객에게 보여 줄 예약 가능 시작 시간 (분 단위 배열)
export async function availableStarts(db, dateStr, duration) {
  const hours = bookableHours(dateStr, await getSettings(db));
  if (!hours || !duration) return [];
  const busy = await busyRanges(db, dateStr);
  const now = nowLocal();
  const earliest = dateStr === now.date ? now.minutes + BOOKING.minLeadMinutes : -1;
  const out = [];
  for (let t = hours.open; t + duration <= hours.close; t += BOOKING.slotMinutes) {
    if (t >= earliest && !overlaps(busy, t, t + duration)) out.push(t);
  }
  return out;
}

// 다른 예약·막힌 시간과 겹치지 않을 때만 실행되도록 붙이는 SQL 조건.
// 동시에 두 요청이 와도 D1은 쓰기를 한 번에 하나씩 처리하므로 하나만 성공함
// 인자는 바인딩 번호: d = 날짜, s = 시작, e = 끝, x = 제외할 예약 id(없으면 NULL)
export const noConflictSql = (d, s, e, x) => `
  NOT EXISTS (SELECT 1 FROM bookings WHERE date = ?${d} AND status != 'cancelled' AND id IS NOT ?${x} AND start_min < ?${e} AND end_min > ?${s})
  AND NOT EXISTS (SELECT 1 FROM blocks WHERE date = ?${d} AND start_min < ?${e} AND end_min > ?${s})`;

export function randomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// 길이가 같은 해시끼리 시간 차이 없이 비교
export async function safeEqual(a, b) {
  const [x, y] = await Promise.all([sha256Hex(a), sha256Hex(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}
