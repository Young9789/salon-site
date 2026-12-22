export const usd = (n) => "$" + Number(n).toLocaleString("en-US");
export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const DAY_NAMES_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "14:30" → "2:30 PM"
export function time12(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
export const minToHHMM = (min) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

// "2026-12-20" → "Sun, Dec 20"
export function dateLabel(d) {
  const [, m, day] = d.split("-").map(Number);
  return `${DAY_NAMES[new Date(d + "T00:00:00Z").getUTCDay()]}, ${MONTHS[m - 1]} ${day}`;
}
export const monthShort = (m) => MONTHS[m - 1];
export const fmtDuration = (m) => (m >= 60 ? `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`);

// US phone number: auto-format while typing "(909) 555-0123"
export function formatUSPhone(value) {
  let d = String(value).replace(/\D/g, "");
  if (d.length > 10 && d[0] === "1") d = d.slice(1);
  d = d.slice(0, 10);
  if (d.length < 4) return d;
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}
// 10 digits if it's a valid US number, otherwise null (same rule as the server)
export function normalizeUSPhone(value) {
  let d = String(value || "").replace(/\D/g, "");
  if (d.length === 11 && d[0] === "1") d = d.slice(1);
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(d) ? d : null;
}
export const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || "").trim());
export const telHref = (phone) => {
  const d = String(phone).replace(/\D/g, "");
  return "tel:+" + (d.length === 10 ? "1" + d : d);
};

// If salon info can't be loaded, show a notice and stop
export async function loadConfig() {
  try {
    const res = await fetch("/api/config");
    if (!res.ok) throw new Error(String(res.status));
    return await res.json();
  } catch {
    showLoadError();
    throw new Error("config");
  }
}
function showLoadError() {
  const box = document.createElement("div");
  box.className = "load-error";
  box.setAttribute("role", "alert");
  box.innerHTML = `<p><b>We couldn't load salon information.</b><br>Please check your connection and try again, or call us at
    <a href="tel:+19099933421">(909) 993-3421</a>.</p><button class="btn sm" type="button">Try again</button>`;
  box.querySelector("button").addEventListener("click", () => location.reload());
  (document.querySelector("main") || document.body).prepend(box);
}

// Fill elements with data-salon="field" with salon info. data-salon-href is hidden if there's no value
export function fillSalon(salon) {
  document.querySelectorAll("[data-salon]").forEach((el) => {
    const value = salon[el.dataset.salon];
    if (value == null || value === "") return;
    el.textContent = value;
    if (el.hasAttribute("data-tel")) el.href = telHref(value);
    if (el.hasAttribute("data-mailto")) el.href = "mailto:" + value;
  });
  document.querySelectorAll("[data-salon-href]").forEach((el) => {
    const v = salon[el.dataset.salonHref];
    if (v) el.href = v;
    else el.hidden = true;
  });
}

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Footer hours: group consecutive days with the same hours (e.g. Monday - Saturday / 09:00 AM - 06:00 PM)
export function hoursHtml(hours) {
  const key = (i) => (hours[i] ? `${hours[i].open}-${hours[i].close}` : "closed");
  const runs = [];
  [1, 2, 3, 4, 5, 6, 0].forEach((i) => {
    const last = runs[runs.length - 1];
    if (last && last.key === key(i)) last.days.push(i);
    else runs.push({ key: key(i), days: [i] });
  });
  const t12 = (t) => time12(t).replace(/^(\d):/, "0$1:");
  return runs
    .map(({ days }) => {
      const label = days.length > 1 ? `${DAY_NAMES_LONG[days[0]]} - ${DAY_NAMES_LONG[days.at(-1)]}` : DAY_NAMES_LONG[days[0]];
      const h = hours[days[0]];
      return h ? `<p>${label}<br />${t12(h.open)} - ${t12(h.close)}</p>` : `<p>${label} Closed</p>`;
    })
    .join("");
}
