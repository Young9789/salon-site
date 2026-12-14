export const won = (n) => n.toLocaleString("ko-KR") + "원";
export const DAY_NAMES = ["일", "월", "화", "수", "목", "금", "토"];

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
    if (el.hasAttribute("data-tel")) el.href = "tel:" + value.replace(/[^0-9]/g, "");
  });
  document.querySelectorAll("[data-salon-href]").forEach((el) => {
    const v = salon[el.dataset.salonHref];
    if (v) el.href = v;
  });
}

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
