import { TIME_ZONE, HOURS, HOLIDAYS, BOOKING, SERVICES, DESIGNERS } from "./config.js";

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

export const toMin = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
export const toHHMM = (min) =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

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

export const isValidDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s + "T00:00:00Z"));

// 해당 날짜의 영업시간. 휴무·예약 불가 범위면 null
export function hoursFor(dateStr) {
  if (!isValidDate(dateStr) || HOLIDAYS.includes(dateStr)) return null;
  const today = nowLocal().date;
  if (dateStr < today || dateStr > addDays(today, BOOKING.windowDays)) return null;
  const h = HOURS[new Date(dateStr + "T00:00:00Z").getUTCDay()];
  return h ? { open: toMin(h.open), close: toMin(h.close) } : null;
}

// 미국 전화번호: 10자리(앞에 국가번호 1은 허용). 지역번호·국번 첫 자리는 2~9.
// 올바르면 숫자 10자리, 아니면 null
export function normalizeUSPhone(input) {
  let d = String(input || "").replace(/\D/g, "");
  if (d.length === 11 && d[0] === "1") d = d.slice(1);
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(d) ? d : null;
}

export const findService = (id) => SERVICES.find((s) => s.id === id);
export const findDesigner = (id) => DESIGNERS.find((d) => d.id === id);

// 날짜·시술·디자이너("any" 가능)에 대해 예약 가능한 시작 시간 목록
// 반환: [{ start: 600, designers: ["yuna", ...] }]
export async function availableSlots(db, dateStr, service, designerId) {
  const hours = hoursFor(dateStr);
  if (!hours) return [];

  const { results } = await db
    .prepare("SELECT designer_id, start_min, end_min FROM bookings WHERE date = ? AND status != 'cancelled'")
    .bind(dateStr)
    .all();

  const candidates = designerId === "any" ? DESIGNERS.map((d) => d.id) : [designerId];
  const now = nowLocal();
  const earliest = dateStr === now.date ? now.minutes + BOOKING.minLeadMinutes : -1;

  const slots = [];
  for (let t = hours.open; t + service.duration <= hours.close; t += BOOKING.slotMinutes) {
    if (t < earliest) continue;
    const free = candidates.filter(
      (id) => !results.some((b) => b.designer_id === id && t < b.end_min && b.start_min < t + service.duration)
    );
    if (free.length) slots.push({ start: t, designers: free });
  }
  return slots;
}

export function randomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

// 관리자 비밀번호 확인 (Authorization: Bearer <비밀번호>)
export async function isAdmin(request, env) {
  const expected = env.ADMIN_PASSWORD;
  if (!expected) return false;
  const given = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(given)),
    crypto.subtle.digest("SHA-256", enc.encode(expected)),
  ]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
