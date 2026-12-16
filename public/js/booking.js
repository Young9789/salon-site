import {
  loadConfig, usd, esc, DAY_NAMES, time12, dateLabel, monthShort, fmtDuration,
  formatUSPhone, normalizeUSPhone, isEmail, telHref,
} from "./common.js";

const $ = (id) => document.getElementById(id);
let cfg;
try {
  cfg = await loadConfig();
} catch {
  $("services").innerHTML = "";
  throw new Error("config");
}
const state = { service: null, date: null, time: null };
let slotRequest = 0;

$("call-btn").href = telHref(cfg.salon.phone);
$("sum-stylist").textContent = cfg.stylist.name;

const unlock = (id, on = true) => $(id).classList.toggle("locked", !on);
const scrollTo = (id) => {
  if (window.matchMedia("(max-width: 900px)").matches) $(id).scrollIntoView({ behavior: "smooth", block: "start" });
};
const press = (container, btn) => {
  container.querySelectorAll("[aria-pressed]").forEach((b) => b.setAttribute("aria-pressed", "false"));
  btn?.setAttribute("aria-pressed", "true");
};
const addDays = (d, n) => {
  const x = new Date(d + "T00:00:00Z");
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

// ── 1. 시술 ── (소요 시간이 정해지지 않은 시술은 전화 예약만)
let lastCat = null;
$("services").innerHTML = cfg.services
  .map((s) => {
    const head = s.category !== lastCat ? `<div class="cat-label">${esc(s.category)}</div>` : "";
    lastCat = s.category;
    const bookable = !!s.duration;
    return `${head}<button type="button" class="choice" aria-pressed="false" data-id="${esc(s.id)}" ${bookable ? "" : "disabled"}>
      <span class="t">${esc(s.name)}</span>
      <span class="s">${usd(s.price)} · ${bookable ? `about ${fmtDuration(s.duration)}` : "call to book"}</span>
    </button>`;
  })
  .join("");

$("services").addEventListener("click", (e) => {
  const btn = e.target.closest(".choice");
  if (!btn || btn.disabled) return;
  press($("services"), btn);
  state.service = cfg.services.find((s) => s.id === btn.dataset.id);
  unlock("step-date");
  if (state.date) loadSlots();
  else scrollTo("step-date");
  render();
});

// ── 2. 날짜 ──
const isOpen = (d) => !cfg.holidays.includes(d) && cfg.hours[new Date(d + "T00:00:00Z").getUTCDay()];
const dates = Array.from({ length: cfg.booking.windowDays + 1 }, (_, i) => addDays(cfg.today, i));
$("dates").innerHTML = dates
  .map((d) => {
    const dow = new Date(d + "T00:00:00Z").getUTCDay();
    const [, m, day] = d.split("-").map(Number);
    const cls = dow === 0 ? "sun" : dow === 6 ? "sat" : "";
    return `<button type="button" class="date-btn ${cls}" aria-pressed="false" data-date="${d}" ${isOpen(d) ? "" : "disabled"}
              aria-label="${dateLabel(d)}${isOpen(d) ? "" : " (closed)"}">
      <span class="dw">${d === cfg.today ? "Today" : DAY_NAMES[dow]}</span><span class="dd">${day}</span><span class="dm">${monthShort(m)}</span>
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

// ── 3. 시간 ──
async function loadSlots() {
  state.time = null;
  unlock("step-info", false);
  render();
  const req = ++slotRequest;
  $("times").innerHTML = `<p class="empty">Checking available times…</p>`;
  try {
    const q = new URLSearchParams({ date: state.date, service: state.service.id });
    const res = await fetch("/api/slots?" + q);
    const data = await res.json();
    if (req !== slotRequest) return; // 더 최근 요청이 있으면 무시
    if (!res.ok) throw new Error(data.error);
    $("times").innerHTML = data.slots.length
      ? data.slots.map((s) => `<button type="button" class="time-btn" aria-pressed="false" data-time="${s.time}">${time12(s.time)}</button>`).join("")
      : `<p class="empty">No times available on this day. Please try another date.</p>`;
  } catch {
    if (req !== slotRequest) return;
    $("times").innerHTML = `<p class="empty">Couldn't load available times. Please try again in a moment, or call us at <a href="${telHref(cfg.salon.phone)}">${esc(cfg.salon.phone)}</a>.</p>`;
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
    $(id).textContent = text || "Not selected";
    $(id).classList.toggle("muted", !text);
  };
  const s = state.service;
  set("sum-service", s?.name);
  set("sum-when", state.date && (state.time ? `${dateLabel(state.date)}, ${time12(state.time)}` : dateLabel(state.date)));
  $("sum-price").textContent = s ? usd(s.price) : "—";
  $("sum-price").classList.toggle("muted", !s);
  $("submit").disabled = !(state.service && state.date && state.time);
  $("error").textContent = "";
}

// 전화번호 자동 서식 (909) 555-0123
const form = $("booking-form");
form.phone.addEventListener("input", (e) => {
  e.target.value = formatUSPhone(e.target.value);
});

// ── 4. 제출 ──
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const err = $("error");
  if (!form.name.value.trim()) return (err.textContent = "Please enter your name."), form.name.focus();
  if (!normalizeUSPhone(form.phone.value)) return (err.textContent = "Please enter a valid U.S. phone number, e.g. (909) 555-0123."), form.phone.focus();
  if (!isEmail(form.email.value)) return (err.textContent = "Please enter a valid email address."), form.email.focus();
  if (!form.agree.checked) return (err.textContent = "Please agree to the Terms and Privacy Policy.");

  const btn = $("submit");
  btn.disabled = true;
  btn.textContent = "Booking…";
  try {
    const res = await fetch("/api/bookings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        service: state.service.id,
        date: state.date,
        time: state.time,
        name: form.name.value,
        phone: form.phone.value,
        email: form.email.value,
        memo: form.memo.value,
        agree: form.agree.checked,
        website: form.website.value,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      err.textContent = data.error || "Booking failed. Please try again.";
      if (res.status === 409) loadSlots();
      return;
    }
    showDone(data.booking);
  } catch {
    err.textContent = "Network error. Please try again.";
  } finally {
    btn.textContent = "Confirm booking";
    btn.disabled = !state.time;
  }
});

function showDone(b) {
  $("booking-root").innerHTML = `
    <div class="done-card">
      <div class="check">✓</div>
      <h1>You're booked!</h1>
      <p class="muted-text">Confirmation number</p>
      <div class="code">${esc(b.code)}</div>
      <dl>
        <dt>Name</dt><dd>${esc(b.name)}</dd>
        <dt>Service</dt><dd>${esc(b.service)}</dd>
        <dt>Stylist</dt><dd>${esc(b.stylist)}</dd>
        <dt>When</dt><dd>${dateLabel(b.date)}, ${time12(b.time)}</dd>
      </dl>
      <p class="note">${cfg.emailEnabled ? `A confirmation email is on its way to <b>${esc(b.email)}</b>.<br />` : "Please take a screenshot of this page for your records.<br />"}To change or cancel, please call us at <a href="${telHref(cfg.salon.phone)}">${esc(cfg.salon.phone)}</a>.</p>
      <a class="btn" href="/">Back to home</a>
    </div>`;
  window.scrollTo({ top: 0, behavior: "smooth" });
}
