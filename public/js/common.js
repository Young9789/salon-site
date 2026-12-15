export const usd = (n) => "$" + n.toLocaleString("en-US");
export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const DAY_NAMES_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "14:30" → "2:30 PM"
export function time12(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

// "2026-12-20" → "Sun, Dec 20"
export function dateLabel(d) {
  const [, m, day] = d.split("-").map(Number);
  return `${DAY_NAMES[new Date(d + "T00:00:00Z").getUTCDay()]}, ${MONTHS[m - 1]} ${day}`;
}
export const monthShort = (m) => MONTHS[m - 1];

// 미국 전화번호: 입력 중 자동 서식 "(213) 555-0123"
export function formatUSPhone(value) {
  let d = String(value).replace(/\D/g, "");
  if (d.length > 10 && d[0] === "1") d = d.slice(1);
  d = d.slice(0, 10);
  if (d.length < 4) return d;
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}
// 올바른 미국 번호면 숫자 10자리, 아니면 null (서버와 같은 규칙)
export function normalizeUSPhone(value) {
  let d = String(value || "").replace(/\D/g, "");
  if (d.length === 11 && d[0] === "1") d = d.slice(1);
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(d) ? d : null;
}
export const telHref = (phone) => {
  const d = String(phone).replace(/\D/g, "");
  return "tel:+" + (d.length === 10 ? "1" + d : d);
};

export async function loadConfig() {
  const res = await fetch("/api/config");
  if (!res.ok) throw new Error("config");
  return res.json();
}

// data-salon="필드" 요소에 미용실 정보를 채워 넣음
export function fillSalon(salon) {
  document.querySelectorAll("[data-salon]").forEach((el) => {
    const key = el.dataset.salon;
    const value = salon[key];
    if (value == null) return;
    if (el.classList.contains("logo")) return; // 로고는 HTML 그대로
    el.textContent = value;
    if (el.hasAttribute("data-tel")) el.href = telHref(value);
  });
  document.querySelectorAll("[data-salon-href]").forEach((el) => {
    const v = salon[el.dataset.salonHref];
    if (v) el.href = v;
  });
}

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
