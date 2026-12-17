import { esc, dateLabel, time12, minToHHMM, usd, fmtDuration, formatUSPhone, telHref } from "./common.js";

const $ = (id) => document.getElementById(id);
const STATUS = { confirmed: "Confirmed", done: "Completed", noshow: "No-show", cancelled: "Cancelled" };

// 매장 시간대(미국 태평양 시간) 기준 오늘 날짜. en-CA 형식은 YYYY-MM-DD
const todayLocal = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());
const addDays = (d, n) => {
  const x = new Date(d + "T00:00:00Z");
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const showPhone = (p) => (/^\d{10}$/.test(p) ? formatUSPhone(p) : p);

// ── 서버 요청 ── 로그인은 서버가 발급한 HttpOnly 세션 쿠키로만 유지 (비밀번호는 저장하지 않음)
class AuthError extends Error {}
async function api(path, { method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: body !== undefined || method !== "GET" ? { "content-type": "application/json" } : {},
      body: body !== undefined ? JSON.stringify(body) : method !== "GET" ? "{}" : undefined,
    });
  } catch {
    throw new Error("Can't reach the server. Check your connection and try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    showLogin("Your session has expired. Please log in again.");
    throw new AuthError(data.error || "Not logged in");
  }
  if (!res.ok) throw new Error(data.error || `Server error (${res.status}). Please try again.`);
  return data;
}

function banner(id, text, kind = "error") {
  const el = $(id);
  el.textContent = text || "";
  el.className = `banner ${kind}`;
  el.hidden = !text;
}

// ── 화면 전환 ──
function showLogin(notice) {
  $("checking").hidden = true;
  $("login").hidden = false;
  $("tabs").hidden = true;
  $("logout").hidden = true;
  $("tab-bookings").hidden = $("tab-menu").hidden = true;
  $("login-notice").textContent = notice || "";
  $("login-notice").hidden = !notice;
  $("login").pw.value = "";
}
function showApp() {
  $("checking").hidden = true;
  $("login").hidden = true;
  $("tabs").hidden = false;
  $("logout").hidden = false;
  switchTab("bookings");
}
function switchTab(name) {
  document.querySelectorAll("#tabs .tab").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.tab === name)));
  $("tab-bookings").hidden = name !== "bookings";
  $("tab-menu").hidden = name !== "menu";
  if (name === "bookings") loadBookings();
  else loadServices();
}
document.querySelectorAll("#tabs .tab").forEach((t) => t.addEventListener("click", () => switchTab(t.dataset.tab)));

// ── 로그인 ──
$("login").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector("button");
  $("login-error").textContent = "";
  btn.disabled = true;
  try {
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: e.target.pw.value }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) return showApp();
    // 401 = 비밀번호 틀림, 429 = 시도 횟수 초과, 그 밖 = 서버 문제
    $("login-error").textContent = data.error || `Server error (${res.status}). Please try again.`;
  } catch {
    $("login-error").textContent = "Can't reach the server. Check your connection and try again.";
  } finally {
    btn.disabled = false;
  }
});

$("logout").addEventListener("click", async () => {
  try {
    await api("/api/admin/logout", { method: "POST" });
  } catch {}
  showLogin("You've been logged out.");
});

// ── 예약 목록 ──
document.querySelectorAll("[data-range]").forEach((b) =>
  b.addEventListener("click", () => {
    const t = todayLocal();
    const r = { today: [t, t], tomorrow: [addDays(t, 1), addDays(t, 1)], week: [t, addDays(t, 6)] }[b.dataset.range];
    $("from").value = r[0];
    $("to").value = r[1];
    loadBookings();
  })
);
$("refresh").addEventListener("click", () => loadBookings());

let bookingsById = new Map();
let loadSeq = 0;
async function loadBookings() {
  if (!$("from").value) {
    // 기본 범위: 오늘부터 7일
    $("from").value = todayLocal();
    $("to").value = addDays($("from").value, 6);
  }
  if (!$("to").value || $("to").value < $("from").value) $("to").value = $("from").value;
  const seq = ++loadSeq;
  banner("bk-banner", "");
  $("list").setAttribute("aria-busy", "true");
  try {
    const data = await api(`/api/admin/bookings?from=${$("from").value}&to=${$("to").value}`);
    if (seq !== loadSeq) return;
    renderBookings(data);
  } catch (err) {
    if (seq !== loadSeq || err instanceof AuthError) return;
    // 실패하면 이전 목록을 지워서 잘못된 정보를 보지 않게 함
    $("stats").innerHTML = "";
    $("list").innerHTML = "";
    bookingsById = new Map();
    banner("bk-banner", `Couldn't load bookings: ${err.message}`);
  } finally {
    if (seq === loadSeq) $("list").removeAttribute("aria-busy");
  }
}

function renderBookings({ bookings, blocks }) {
  bookingsById = new Map(bookings.map((b) => [b.id, b]));
  const active = bookings.filter((b) => b.status !== "cancelled");
  $("stats").innerHTML = `
    <div class="stat">Bookings<b>${active.length}</b></div>
    <div class="stat">Completed<b>${bookings.filter((b) => b.status === "done").length}</b></div>
    <div class="stat">Cancelled<b>${bookings.filter((b) => b.status === "cancelled").length}</b></div>
    <div class="stat">Blocked<b>${blocks.length}</b></div>`;

  if (!bookings.length && !blocks.length) {
    $("list").innerHTML = `<p class="empty">No bookings or blocked times in this date range.</p>`;
    return;
  }
  const byDay = {};
  bookings.forEach((b) => (byDay[b.date] ||= []).push({ kind: "booking", ...b }));
  blocks.forEach((k) => (byDay[k.date] ||= []).push({ kind: "block", ...k }));
  $("list").innerHTML = Object.keys(byDay)
    .sort()
    .map((d) => {
      const items = byDay[d].sort((a, b) => a.start_min - b.start_min);
      return `
      <div class="day-title">${dateLabel(d)}${d === todayLocal() ? " · Today" : ""}</div>
      <div class="bk-list">${items.map((x) => (x.kind === "block" ? blockRow(x) : bookingRow(x))).join("")}</div>`;
    })
    .join("");
}

const allDay = (k) => k.start_min === 0 && k.end_min === 1440;
const blockRow = (k) => `
  <div class="bk block">
    <div class="time">${allDay(k) ? "All day" : `${time12(k.time)}<small>to ${time12(k.endTime)}</small>`}</div>
    <div><div class="who">Blocked</div>${k.reason ? `<div class="meta">${esc(k.reason)}</div>` : ""}</div>
    <div class="bk-actions"><button class="btn sm ghost" type="button" data-unblock="${k.id}">Unblock</button></div>
  </div>`;

const bookingRow = (b) => `
  <div class="bk ${b.status}">
    <div class="time">${time12(b.time)}<small>to ${time12(b.endTime)}</small></div>
    <div>
      <div class="who">${esc(b.name)}<a href="${telHref(b.phone)}">${esc(showPhone(b.phone))}</a></div>
      <div class="meta">${esc(b.service_name)} · #${esc(b.code)}${b.source === "phone" ? '<span class="tag">Phone</span>' : '<span class="tag">Online</span>'}${b.email ? ` · <a href="mailto:${esc(b.email)}">${esc(b.email)}</a>` : ""}</div>
      ${b.memo ? `<div class="memo">${esc(b.memo)}</div>` : ""}
    </div>
    <div class="bk-actions">
      ${b.status !== "cancelled" ? `<button class="btn sm ghost" type="button" data-move="${b.id}">Change time</button>` : ""}
      <div class="status-dd">
        <button type="button" class="status-btn st-${b.status}" data-status-toggle="${b.id}" aria-haspopup="menu" aria-expanded="false" aria-label="Booking status: ${STATUS[b.status]}">
          <span class="dot"></span>${STATUS[b.status]}<span class="chev" aria-hidden="true"></span>
        </button>
        <div class="status-menu" role="menu" hidden>
          ${Object.entries(STATUS).map(([k, v]) => `<button type="button" role="menuitemradio" aria-checked="${k === b.status}" class="st-${k}" data-set-status="${k}" data-id="${b.id}"><span class="dot"></span>${v}</button>`).join("")}
        </div>
      </div>
    </div>
  </div>`;

// 상태 변경: 휴대폰에서도 같은 모양으로 보이도록 기본 select 대신 직접 만든 드롭다운 사용
const closeStatusMenus = (except) =>
  document.querySelectorAll(".status-dd.open").forEach((dd) => {
    if (dd === except) return;
    dd.classList.remove("open", "up");
    dd.querySelector(".status-menu").hidden = true;
    dd.querySelector(".status-btn").setAttribute("aria-expanded", "false");
  });
document.addEventListener("click", (e) => { if (!e.target.closest(".status-dd")) closeStatusMenus(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeStatusMenus(); });

async function changeStatus(b, value, dd) {
  closeStatusMenus();
  if (value === b.status) return;
  if (value === "cancelled" && !confirm(`Cancel ${b.name}'s booking? The time slot will open up again.${b.email ? " The customer will be emailed." : ""}`)) return;
  const btn = dd.querySelector(".status-btn");
  btn.disabled = true;
  try {
    const r = await api(`/api/admin/bookings/${b.id}`, { method: "PATCH", body: { status: value } });
    if (r.emailed) banner("bk-banner", "Cancellation email sent to the customer.", "ok");
    await loadBookings();
  } catch (err) {
    if (err instanceof AuthError) return;
    btn.disabled = false;
    banner("bk-banner", err.message);
  }
}

$("list").addEventListener("click", (e) => {
  const toggle = e.target.closest("[data-status-toggle]");
  if (toggle) {
    const dd = toggle.parentElement;
    const open = !dd.classList.contains("open");
    closeStatusMenus(dd);
    dd.classList.toggle("open", open);
    dd.querySelector(".status-menu").hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open) {
      // 화면 아래쪽 공간이 부족하면 위로 펼침
      const menu = dd.querySelector(".status-menu");
      dd.classList.toggle("up", toggle.getBoundingClientRect().bottom + menu.offsetHeight + 12 > innerHeight);
      menu.querySelector('[aria-checked="true"]')?.focus();
    }
    return;
  }
  const opt = e.target.closest("[data-set-status]");
  if (opt) changeStatus(bookingsById.get(Number(opt.dataset.id)), opt.dataset.setStatus, opt.closest(".status-dd"));
});

// 시간 변경 / 막은 시간 풀기
$("list").addEventListener("click", async (e) => {
  const move = e.target.closest("[data-move]");
  if (move) return openMove(bookingsById.get(Number(move.dataset.move)));
  const unblock = e.target.closest("[data-unblock]");
  if (unblock) {
    if (!confirm("Unblock this time? Customers will be able to book it again.")) return;
    try {
      await api(`/api/admin/blocks/${unblock.dataset.unblock}`, { method: "DELETE" });
      await loadBookings();
    } catch (err) {
      if (!(err instanceof AuthError)) banner("bk-banner", err.message);
    }
  }
});

// ── 대화상자 공통: 저장 성공 시에만 닫힘 ──
function wireDialog(dlg, onSave) {
  const form = dlg.querySelector("form");
  form.addEventListener("submit", async (e) => {
    if (e.submitter?.value === "cancel") return; // 기본 동작으로 닫힘
    e.preventDefault();
    const err = form.querySelector(".error");
    err.textContent = "";
    const btn = e.submitter;
    btn.disabled = true;
    try {
      await onSave(form);
      dlg.close();
    } catch (ex) {
      if (ex instanceof AuthError) dlg.close();
      else err.textContent = ex.message;
    } finally {
      btn.disabled = false;
    }
  });
}

// 전화 예약
let services = [];
async function ensureServices() {
  if (!services.length) services = (await api("/api/admin/services")).services;
  return services;
}
$("new-booking").addEventListener("click", async () => {
  const dlg = $("dlg-booking");
  const f = $("form-booking");
  try {
    await ensureServices();
  } catch (err) {
    if (!(err instanceof AuthError)) banner("bk-banner", `Couldn't load services: ${err.message}`);
    return;
  }
  f.reset();
  f.querySelector(".error").textContent = "";
  f.service.innerHTML =
    `<option value="">Choose a service…</option>` +
    services
      .filter((s) => s.active)
      .map((s) => `<option value="${esc(s.id)}">${esc(s.category)} · ${esc(s.name)} — ${usd(s.price)}${s.duration ? ` (${fmtDuration(s.duration)})` : ""}</option>`)
      .join("");
  f.date.value = $("from").value || todayLocal();
  dlg.showModal();
});
$("form-booking").service.addEventListener("change", (e) => {
  const s = services.find((x) => x.id === e.target.value);
  e.target.form.duration.value = s?.duration || "";
});
$("form-booking").phone.addEventListener("input", (e) => (e.target.value = formatUSPhone(e.target.value)));
wireDialog($("dlg-booking"), async (f) => {
  const r = await api("/api/admin/bookings", {
    method: "POST",
    body: {
      name: f.name.value, phone: f.phone.value, email: f.email.value, service: f.service.value,
      date: f.date.value, time: f.time.value, duration: Number(f.duration.value), memo: f.memo.value,
    },
  });
  $("from").value = $("to").value = f.date.value;
  await loadBookings();
  banner("bk-banner", `Booking #${r.code} saved.`, "ok");
});

// 시간 변경
let moving = null;
function openMove(b) {
  moving = b;
  const f = $("form-move");
  f.querySelector(".error").textContent = "";
  $("move-who").textContent = `${b.name} · ${b.service_name} (${fmtDuration(b.end_min - b.start_min)})`;
  f.date.value = b.date;
  f.time.value = minToHHMM(b.start_min);
  $("dlg-move").showModal();
}
wireDialog($("dlg-move"), async (f) => {
  const r = await api(`/api/admin/bookings/${moving.id}`, { method: "PATCH", body: { date: f.date.value, time: f.time.value } });
  await loadBookings();
  banner("bk-banner", `Moved to ${dateLabel(f.date.value)}, ${time12(f.time.value)}.${r.emailed ? " The customer was emailed." : ""}`, "ok");
});

// 시간 막기
$("new-block").addEventListener("click", () => {
  const f = $("form-block");
  f.reset();
  f.querySelector(".error").textContent = "";
  f.date.value = $("from").value || todayLocal();
  $("block-times").hidden = false;
  $("dlg-block").showModal();
});
$("form-block").allDay.addEventListener("change", (e) => ($("block-times").hidden = e.target.checked));
wireDialog($("dlg-block"), async (f) => {
  const r = await api("/api/admin/blocks", {
    method: "POST",
    body: { date: f.date.value, allDay: f.allDay.checked, start: f.start.value, end: f.end.value, reason: f.reason.value },
  });
  $("from").value = $("to").value = f.date.value;
  await loadBookings();
  banner(
    "bk-banner",
    r.overlappingBookings
      ? `Time blocked. Note: ${r.overlappingBookings} existing booking(s) fall in this time — they were not cancelled.`
      : "Time blocked.",
    r.overlappingBookings ? "warn" : "ok"
  );
});

// ── 메뉴 & 가격 ──
async function loadServices() {
  banner("svc-banner", "");
  try {
    services = (await api("/api/admin/services")).services;
    renderServices();
  } catch (err) {
    if (err instanceof AuthError) return;
    $("svc-list").innerHTML = "";
    banner("svc-banner", `Couldn't load the menu: ${err.message}`);
  }
}

function renderServices() {
  const cats = [...new Set(services.map((s) => s.category))];
  $("categories").innerHTML = cats.map((c) => `<option value="${esc(c)}">`).join("");
  $("svc-list").innerHTML = cats
    .map(
      (c) => `
    <h3 class="svc-cat">${esc(c)}</h3>
    <div class="svc-table">
      ${services
        .filter((s) => s.category === c)
        .map(
          (s) => `
        <form class="svc-row ${s.active ? "" : "hidden-svc"}" data-id="${esc(s.id)}">
          <input name="category" value="${esc(s.category)}" list="categories" aria-label="Category" required />
          <input name="name" value="${esc(s.name)}" aria-label="Service name" required />
          <label class="money">$<input name="price" type="number" min="0" step="1" value="${s.price}" aria-label="Price" required /></label>
          <input name="duration" type="number" min="5" step="5" value="${s.duration ?? ""}" placeholder="call" aria-label="Minutes" />
          <label class="chk" title="Price or time still being confirmed (staff only)"><input type="checkbox" name="pending" ${s.pending ? "checked" : ""} /> To confirm</label>
          <label class="chk" title="Show on the website"><input type="checkbox" name="active" ${s.active ? "checked" : ""} /> Visible</label>
          <button class="btn sm" type="submit">Save</button>
          <button class="btn sm ghost" type="button" data-del>Delete</button>
        </form>`
        )
        .join("")}
    </div>`
    )
    .join("");
}

const svcBody = (f) => ({
  category: f.category.value, name: f.name.value, price: Number(f.price.value),
  duration: f.duration.value === "" ? null : Number(f.duration.value),
  pending: f.pending?.checked ?? false, active: f.active ? f.active.checked : true,
});

$("svc-list").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  try {
    await api(`/api/admin/services/${encodeURIComponent(f.dataset.id)}`, { method: "PATCH", body: svcBody(f) });
    banner("svc-banner", `Saved “${f.name.value}”.`, "ok");
    await loadServices();
  } catch (err) {
    if (!(err instanceof AuthError)) banner("svc-banner", err.message);
  }
});
$("svc-list").addEventListener("click", async (e) => {
  if (!e.target.closest("[data-del]")) return;
  const f = e.target.closest("form");
  if (!confirm(`Delete “${f.name.value}” from the menu? Existing bookings keep the service name. (To hide it temporarily, untick Visible instead.)`)) return;
  try {
    await api(`/api/admin/services/${encodeURIComponent(f.dataset.id)}`, { method: "DELETE" });
    banner("svc-banner", `Deleted “${f.name.value}”.`, "ok");
    await loadServices();
  } catch (err) {
    if (!(err instanceof AuthError)) banner("svc-banner", err.message);
  }
});
$("svc-add").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  try {
    await api("/api/admin/services", { method: "POST", body: svcBody(f) });
    banner("svc-banner", `Added “${f.name.value}”.`, "ok");
    f.reset();
    await loadServices();
  } catch (err) {
    if (!(err instanceof AuthError)) banner("svc-banner", err.message);
  }
});

// ── 시작: 세션 확인 ──
try {
  const res = await fetch("/api/admin/session");
  if (res.ok) showApp();
  else if (res.status === 401) showLogin();
  else showLogin(`Server error (${res.status}). You can still try logging in.`);
} catch {
  showLogin("Can't reach the server. Check your connection and try again.");
}
