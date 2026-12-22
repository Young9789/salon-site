import {
  loadConfig, usd, esc, DAY_NAMES, time12, dateLabel, fmtDuration,
  formatUSPhone, normalizeUSPhone, isEmail, telHref, fillSalon, hoursHtml,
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
// Footer contact info and hours (values changed in the admin page)
fillSalon(cfg.salon);
document.querySelector("[data-hours]").innerHTML = hoursHtml(cfg.hours);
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

// ── 1. Service ── accordion that expands when a category is clicked (only one open at a time)
// services without a set duration are phone booking only
const groups = [];
cfg.services.forEach((s) => {
  let g = groups.find((x) => x.cat === s.category);
  if (!g) groups.push((g = { cat: s.category, items: [] }));
  g.items.push(s);
});
$("services").innerHTML = groups
  .map((g, i) => `
    <div class="pick-cat">
      <button type="button" class="pick-head" aria-expanded="false" aria-controls="svc-panel-${i}">
        <span class="pick-name">${esc(g.cat)}</span>
        <span class="pick-meta"><span class="pick-picked"></span><span class="pick-count">${g.items.length}</span></span>
        <span class="pick-chev" aria-hidden="true"></span>
      </button>
      <div class="pick-panel" id="svc-panel-${i}" role="region">
        <div class="pick-panel-inner"><div class="choice-grid">
          ${g.items
            .map((s) => {
              const bookable = !!s.duration;
              return `<button type="button" class="choice" aria-pressed="false" data-id="${esc(s.id)}" ${bookable ? "" : "disabled"}>
                <span class="t">${esc(s.name)}</span>
                <span class="s">${usd(s.price)} · ${bookable ? `about ${fmtDuration(s.duration)}` : "call to book"}</span>
              </button>`;
            })
            .join("")}
        </div></div>
      </div>
    </div>`)
  .join("");

const toggleCat = (cat, open) => {
  cat.classList.toggle("open", open);
  cat.querySelector(".pick-head").setAttribute("aria-expanded", String(open));
};

$("services").addEventListener("click", (e) => {
  const head = e.target.closest(".pick-head");
  if (head) {
    const cat = head.parentElement;
    const willOpen = !cat.classList.contains("open");
    $("services").querySelectorAll(".pick-cat.open").forEach((c) => c !== cat && toggleCat(c, false));
    toggleCat(cat, willOpen);
    return;
  }
  const btn = e.target.closest(".choice");
  if (!btn || btn.disabled) return;
  press($("services"), btn);
  state.service = cfg.services.find((s) => s.id === btn.dataset.id);
  // Show the selected service in the category header (visible even when collapsed)
  $("services").querySelectorAll(".pick-cat").forEach((c) => {
    const picked = c.contains(btn);
    c.classList.toggle("has-pick", picked);
    c.querySelector(".pick-picked").textContent = picked ? state.service.name : "";
  });
  unlock("step-date");
  if (state.date) loadSlots();
  else scrollTo("step-date");
  render();
});

// ── 2. Date (month calendar) ──
const MONTH_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const isOpen = (d) => !cfg.holidays.includes(d) && cfg.hours[new Date(d + "T00:00:00Z").getUTCDay()];
const firstDate = cfg.today;
const lastDate = addDays(cfg.today, cfg.booking.windowDays);
const ym = (d) => d.slice(0, 7);
const shiftMonth = (m, n) => {
  const [y, mo] = m.split("-").map(Number);
  const x = new Date(Date.UTC(y, mo - 1 + n, 1));
  return x.toISOString().slice(0, 7);
};
let viewMonth = ym(firstDate);

function renderCalendar() {
  const [y, m] = viewMonth.split("-").map(Number);
  const first = `${viewMonth}-01`;
  const lead = new Date(first + "T00:00:00Z").getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(`<span class="cal-cell" aria-hidden="true"></span>`);
  for (let day = 1; day <= days; day++) {
    const d = `${viewMonth}-${String(day).padStart(2, "0")}`;
    const inWindow = d >= firstDate && d <= lastDate;
    const ok = inWindow && isOpen(d);
    const dow = new Date(d + "T00:00:00Z").getUTCDay();
    const cls = ["cal-day", dow === 0 && "sun", dow === 6 && "sat", d === cfg.today && "today", inWindow && !ok && "closed"].filter(Boolean).join(" ");
    const note = !inWindow ? "" : ok ? "" : " (closed)";
    cells.push(`<button type="button" class="${cls}" data-date="${d}" aria-pressed="${d === state.date}" ${ok ? "" : "disabled"}
      aria-label="${dateLabel(d)}${d === cfg.today ? " (today)" : ""}${note}">${day}</button>`);
  }
  $("dates").innerHTML = `
    <div class="cal-head">
      <button type="button" class="cal-nav" data-nav="-1" aria-label="Previous month" ${viewMonth <= ym(firstDate) ? "disabled" : ""}>‹</button>
      <div class="cal-title" aria-live="polite">${MONTH_LONG[m - 1]} ${y}</div>
      <button type="button" class="cal-nav" data-nav="1" aria-label="Next month" ${viewMonth >= ym(lastDate) ? "disabled" : ""}>›</button>
    </div>
    <div class="cal-grid cal-dow" aria-hidden="true">${DAY_NAMES.map((n, i) => `<span class="${i === 0 ? "sun" : i === 6 ? "sat" : ""}">${n}</span>`).join("")}</div>
    <div class="cal-grid">${cells.join("")}</div>
    <p class="cal-note">Crossed-out dates are closed · Book up to ${cfg.booking.windowDays} days ahead</p>`;
}
renderCalendar();

$("dates").addEventListener("click", (e) => {
  const nav = e.target.closest(".cal-nav");
  if (nav && !nav.disabled) {
    viewMonth = shiftMonth(viewMonth, Number(nav.dataset.nav));
    renderCalendar();
    return;
  }
  const btn = e.target.closest(".cal-day");
  if (!btn || btn.disabled) return;
  press($("dates"), btn);
  state.date = btn.dataset.date;
  unlock("step-time");
  loadSlots();
  scrollTo("step-time");
});

// ── 3. Time ──
async function loadSlots(notice = "") {
  state.time = null;
  unlock("step-info", false);
  render();
  const req = ++slotRequest;
  $("times").innerHTML = `<p class="empty">Checking available times…</p>`;
  try {
    const q = new URLSearchParams({ date: state.date, service: state.service.id });
    const res = await fetch("/api/slots?" + q);
    const data = await res.json();
    if (req !== slotRequest) return; // ignore if there's a newer request
    if (!res.ok) throw new Error(data.error);
    const banner = notice ? `<p class="slot-notice" role="alert">${esc(notice)}</p>` : "";
    $("times").innerHTML = banner + (data.slots.length
      ? data.slots.map((s) => `<button type="button" class="time-btn" aria-pressed="false" data-time="${s.time}">${time12(s.time)}</button>`).join("")
      : `<p class="empty">No times available on this day. Please try another date.</p>`);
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

// ── Summary ──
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

// Auto-format phone number (909) 555-0123
const form = $("booking-form");
form.phone.addEventListener("input", (e) => {
  e.target.value = formatUSPhone(e.target.value);
});

// ── 4. Submit ──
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
      const msg = data.error || "Booking failed. Please try again.";
      if (res.status === 409) {
        // Someone else booked in the meantime: reload the time list and go to the time step to pick again
        // (loadSlots clears the error via render(), so call it first, then set the message)
        loadSlots(msg);
        $("step-time").scrollIntoView({ behavior: "smooth", block: "start" });
      }
      err.textContent = msg;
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
      <p class="note">${cfg.emailEnabled ? `A confirmation email is on its way to <b>${esc(b.email)}</b>.<br />` : "Please take a screenshot of this page for your records.<br />"}You can <a href="/manage?code=${encodeURIComponent(b.code)}">cancel online</a> up to ${cfg.booking.cancelCutoffHours} hours before your appointment. To change the time, please call us at <a href="${telHref(cfg.salon.phone)}">${esc(cfg.salon.phone)}</a>.</p>
      <a class="btn" href="/">Back to home</a>
    </div>`;
  window.scrollTo({ top: 0, behavior: "smooth" });
}
