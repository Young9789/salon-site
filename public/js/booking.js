import { loadConfig, won, esc, DAY_NAMES } from "./common.js";

const cfg = await loadConfig();
const $ = (id) => document.getElementById(id);
const state = { service: null, designer: null, date: null, time: null };
let slotRequest = 0;

const callBtn = $("call-btn");
callBtn.href = "tel:" + cfg.salon.phone.replace(/[^0-9]/g, "");

const unlock = (id, on = true) => $(id).classList.toggle("locked", !on);
const scrollTo = (id) => {
  if (window.matchMedia("(max-width: 900px)").matches) $(id).scrollIntoView({ behavior: "smooth", block: "start" });
};
const press = (container, btn) => {
  container.querySelectorAll("[aria-pressed]").forEach((b) => b.setAttribute("aria-pressed", "false"));
  btn?.setAttribute("aria-pressed", "true");
};

// 날짜 라벨: 12월 20일 (토)
const dateLabel = (d) => {
  const [, m, day] = d.split("-").map(Number);
  return `${m}월 ${day}일 (${DAY_NAMES[new Date(d + "T00:00:00Z").getUTCDay()]})`;
};
const addDays = (d, n) => {
  const x = new Date(d + "T00:00:00Z");
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const fmtDuration = (m) => (m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ""}` : `${m}분`);

// ── 1. 시술 ──
let lastCat = null;
$("services").innerHTML = cfg.services
  .map((s) => {
    const head = s.category !== lastCat ? `<div class="cat-label">${esc(s.category)}</div>` : "";
    lastCat = s.category;
    return `${head}<button type="button" class="choice" aria-pressed="false" data-id="${s.id}">
      <span class="t">${esc(s.name)}</span>
      <span class="s">${won(s.price)}${s.from ? " ~" : ""} · 약 ${fmtDuration(s.duration)}</span>
    </button>`;
  })
  .join("");

$("services").addEventListener("click", (e) => {
  const btn = e.target.closest(".choice");
  if (!btn) return;
  press($("services"), btn);
  state.service = cfg.services.find((s) => s.id === btn.dataset.id);
  unlock("step-designer");
  if (state.designer && state.date) loadSlots();
  else scrollTo("step-designer");
  render();
});

// ── 2. 디자이너 ──
$("designers").innerHTML =
  `<button type="button" class="choice" aria-pressed="false" data-id="any">
     <span class="t">상관없음</span><span class="s">가장 빠른 시간으로 배정</span>
   </button>` +
  cfg.designers
    .map(
      (d) => `<button type="button" class="choice" aria-pressed="false" data-id="${d.id}">
        <span class="t">${esc(d.name)} ${esc(d.role)}</span><span class="s">${esc(d.bio)}</span>
      </button>`
    )
    .join("");

$("designers").addEventListener("click", (e) => {
  const btn = e.target.closest(".choice");
  if (!btn) return;
  press($("designers"), btn);
  state.designer = btn.dataset.id;
  unlock("step-date");
  if (state.date) loadSlots();
  else scrollTo("step-date");
  render();
});

// ── 3. 날짜 ──
const isOpen = (d) => !cfg.holidays.includes(d) && cfg.hours[new Date(d + "T00:00:00Z").getUTCDay()];
const dates = Array.from({ length: cfg.booking.windowDays + 1 }, (_, i) => addDays(cfg.today, i));
$("dates").innerHTML = dates
  .map((d) => {
    const dow = new Date(d + "T00:00:00Z").getUTCDay();
    const [, m, day] = d.split("-").map(Number);
    const cls = dow === 0 ? "sun" : dow === 6 ? "sat" : "";
    return `<button type="button" class="date-btn ${cls}" aria-pressed="false" data-date="${d}" ${isOpen(d) ? "" : "disabled"}
              aria-label="${dateLabel(d)}${isOpen(d) ? "" : " 휴무"}">
      <span class="dw">${d === cfg.today ? "오늘" : DAY_NAMES[dow]}</span><span class="dd">${day}</span><span class="dm">${m}월</span>
    </button>`;
  })
  .join("");

$("dates").addEventListener("click", (e) => {
  const btn = e.target.closest(".date-btn");
  if (!btn || btn.disabled) return;
  press($("dates"), btn);
  state.date = btn.dataset.date;
  unlock("step-time");
  loadSlots();
  scrollTo("step-time");
});

// ── 4. 시간 ──
async function loadSlots() {
  state.time = null;
  unlock("step-info", false);
  render();
  const req = ++slotRequest;
  $("times").innerHTML = `<p class="empty">빈 시간을 확인하는 중…</p>`;
  try {
    const q = new URLSearchParams({ date: state.date, service: state.service.id, designer: state.designer });
    const res = await fetch("/api/slots?" + q);
    const data = await res.json();
    if (req !== slotRequest) return; // 더 최근 요청이 있으면 무시
    if (!res.ok) throw new Error(data.error);
    $("times").innerHTML = data.slots.length
      ? data.slots.map((s) => `<button type="button" class="time-btn" aria-pressed="false" data-time="${s.time}">${s.time}</button>`).join("")
      : `<p class="empty">이 날은 예약 가능한 시간이 없어요. 다른 날짜나 디자이너를 골라 주세요.</p>`;
  } catch (err) {
    if (req !== slotRequest) return;
    $("times").innerHTML = `<p class="empty">시간을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p>`;
  }
}

$("times").addEventListener("click", (e) => {
  const btn = e.target.closest(".time-btn");
  if (!btn) return;
  press($("times"), btn);
  state.time = btn.dataset.time;
  unlock("step-info");
  scrollTo("step-info");
  render();
});

// ── 요약 ──
function render() {
  const set = (id, text) => {
    $(id).textContent = text || "선택 전";
    $(id).classList.toggle("muted", !text);
  };
  const s = state.service;
  set("sum-service", s?.name);
  const d = state.designer === "any" ? "상관없음" : cfg.designers.find((x) => x.id === state.designer);
  set("sum-designer", typeof d === "string" ? d : d && `${d.name} ${d.role}`);
  set("sum-when", state.date && (state.time ? `${dateLabel(state.date)} ${state.time}` : dateLabel(state.date)));
  $("sum-price").textContent = s ? won(s.price) + (s.from ? " ~" : "") : "-";
  $("submit").disabled = !(state.service && state.designer && state.date && state.time);
  $("error").textContent = "";
}

// 휴대폰 번호 자동 하이픈
const form = $("booking-form");
form.phone.addEventListener("input", (e) => {
  const v = e.target.value.replace(/[^0-9]/g, "").slice(0, 11);
  e.target.value = v.length < 4 ? v : v.length < 8 ? `${v.slice(0, 3)}-${v.slice(3)}` : `${v.slice(0, 3)}-${v.slice(3, v.length - 4)}-${v.slice(-4)}`;
});

// ── 5. 제출 ──
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const err = $("error");
  if (!form.name.value.trim()) return (err.textContent = "이름을 입력해 주세요."), form.name.focus();
  if (!/^01[016789]\d{7,8}$/.test(form.phone.value.replace(/[^0-9]/g, ""))) return (err.textContent = "휴대폰 번호를 정확히 입력해 주세요."), form.phone.focus();
  if (!form.agree.checked) return (err.textContent = "개인정보 수집·이용에 동의해 주세요.");

  const btn = $("submit");
  btn.disabled = true;
  btn.textContent = "예약 중…";
  try {
    const res = await fetch("/api/bookings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        service: state.service.id,
        designer: state.designer,
        date: state.date,
        time: state.time,
        name: form.name.value,
        phone: form.phone.value,
        memo: form.memo.value,
        agree: form.agree.checked,
        website: form.website.value,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      err.textContent = data.error || "예약에 실패했어요.";
      if (res.status === 409) loadSlots();
      return;
    }
    showDone(data.booking);
  } catch {
    err.textContent = "네트워크 오류가 발생했어요. 다시 시도해 주세요.";
  } finally {
    btn.textContent = "예약 확정하기";
    btn.disabled = !state.time;
  }
});

function showDone(b) {
  $("booking-root").innerHTML = `
    <div class="done-card">
      <div class="check">✓</div>
      <h1>예약이 완료되었어요</h1>
      <p style="color:var(--ink-2);margin:0">예약번호</p>
      <div class="code">${esc(b.code)}</div>
      <dl>
        <dt>예약자</dt><dd>${esc(b.name)}</dd>
        <dt>시술</dt><dd>${esc(b.service)}</dd>
        <dt>디자이너</dt><dd>${esc(b.designer)}</dd>
        <dt>일시</dt><dd>${dateLabel(b.date)} ${esc(b.time)}</dd>
      </dl>
      <p class="note">예약 변경·취소는 <a href="tel:${cfg.salon.phone.replace(/[^0-9]/g, "")}">${esc(cfg.salon.phone)}</a>로 연락 주세요.<br />이 화면을 캡처해 두시면 편해요.</p>
      <a class="btn" href="/">홈으로</a>
    </div>`;
  window.scrollTo({ top: 0, behavior: "smooth" });
}
