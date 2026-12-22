import { esc, dateLabel, time12, minToHHMM, usd, fmtDuration, formatUSPhone, telHref } from "./common.js";

const $ = (id) => document.getElementById(id);
const STATUS = { confirmed: "Confirmed", done: "Completed", noshow: "No-show", cancelled: "Cancelled" };

// Today's date in the salon time zone (US Pacific Time). en-CA format is YYYY-MM-DD
const todayLocal = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());
const addDays = (d, n) => {
  const x = new Date(d + "T00:00:00Z");
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const showPhone = (p) => (/^\d{10}$/.test(p) ? formatUSPhone(p) : p);

// ── Server requests ── Login is kept only via the HttpOnly session cookie issued by the server (the password is never stored)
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

// ── View switching ──
function showLogin(notice) {
  $("checking").hidden = true;
  $("login").hidden = false;
  $("tabs").hidden = true;
  $("logout").hidden = true;
  $("tab-bookings").hidden = $("tab-menu").hidden = $("tab-images").hidden = $("tab-info").hidden = true;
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
  $("tab-images").hidden = name !== "images";
  $("tab-info").hidden = name !== "info";
  if (name === "bookings") loadBookings();
  else if (name === "menu") loadServices();
  else if (name === "images") loadImages();
  else loadInfo();
}
document.querySelectorAll("#tabs .tab").forEach((t) => t.addEventListener("click", () => switchTab(t.dataset.tab)));

// ── Login ──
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
    // 401 = wrong password, 429 = too many attempts, anything else = server problem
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

// ── Booking list ──
// Days ahead from today (a month covers the full 30-day online booking window)
const RANGE_DAYS = { today: 0, week: 6, month: 30 };
const setRange = (name) => {
  $("from").value = todayLocal();
  $("to").value = addDays(todayLocal(), RANGE_DAYS[name]);
};
// Highlight the button for the current range (all cleared if dates were picked manually)
const markRange = () =>
  document.querySelectorAll("[data-range]").forEach((b) =>
    b.setAttribute("aria-pressed", String($("from").value === todayLocal() && $("to").value === addDays(todayLocal(), RANGE_DAYS[b.dataset.range])))
  );
document.querySelectorAll("[data-range]").forEach((b) =>
  b.addEventListener("click", () => {
    setRange(b.dataset.range);
    loadBookings();
  })
);
$("refresh").addEventListener("click", () => loadBookings());

let bookingsById = new Map();
let loadSeq = 0;
async function loadBookings() {
  if (!$("from").value) setRange("week"); // default range: one week
  if (!$("to").value || $("to").value < $("from").value) $("to").value = $("from").value;
  markRange();
  const seq = ++loadSeq;
  banner("bk-banner", "");
  $("list").setAttribute("aria-busy", "true");
  try {
    const data = await api(`/api/admin/bookings?from=${$("from").value}&to=${$("to").value}`);
    if (seq !== loadSeq) return;
    renderBookings(data);
  } catch (err) {
    if (seq !== loadSeq || err instanceof AuthError) return;
    // on failure, clear the old list so stale information isn't shown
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

const CANCELLED_BY = { customer: "Cancelled by client (online)", customer_request: "Cancelled by client", staff: "Cancelled by salon" };

const bookingRow = (b) => `
  <div class="bk ${b.status}">
    <div class="time">${time12(b.time)}<small>to ${time12(b.endTime)}</small></div>
    <div>
      <div class="who">${esc(b.name)}<a href="${telHref(b.phone)}">${esc(showPhone(b.phone))}</a></div>
      <div class="meta">${esc(b.service_name)} · #${esc(b.code)}${b.source === "phone" ? '<span class="tag">Phone</span>' : '<span class="tag">Online</span>'}${b.status === "cancelled" && CANCELLED_BY[b.cancelled_by] ? `<span class="tag tag-cancel">${CANCELLED_BY[b.cancelled_by]}</span>` : ""}${b.email ? ` · <a href="mailto:${esc(b.email)}">${esc(b.email)}</a>` : ""}</div>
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

// Status change: uses a custom dropdown instead of the native select so it looks the same on phones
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
  if (value === "cancelled") return openCancel(b);
  if (value === b.status) return;
  const btn = dd.querySelector(".status-btn");
  btn.disabled = true;
  try {
    await api(`/api/admin/bookings/${b.id}`, { method: "PATCH", body: { status: value } });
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
      // open upward if there isn't enough room below
      const menu = dd.querySelector(".status-menu");
      dd.classList.toggle("up", toggle.getBoundingClientRect().bottom + menu.offsetHeight + 12 > innerHeight);
      menu.querySelector('[aria-checked="true"]')?.focus();
    }
    return;
  }
  const opt = e.target.closest("[data-set-status]");
  if (opt) changeStatus(bookingsById.get(Number(opt.dataset.id)), opt.dataset.setStatus, opt.closest(".status-dd"));
});

// Reschedule / unblock time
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

// ── Shared dialog handling: closes only when saving succeeds ──
function wireDialog(dlg, onSave) {
  const form = dlg.querySelector("form");
  form.addEventListener("submit", async (e) => {
    if (e.submitter?.value === "cancel") return; // closes via the default behavior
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

// Cancel booking: choose client request or salon reasons. If already cancelled, only that choice is updated
let cancelTarget = null;
function openCancel(b) {
  if (b.status === "cancelled" && b.cancelled_by === "customer") return toast("The client cancelled this booking online.");
  cancelTarget = b;
  const again = b.status === "cancelled";
  const f = $("form-cancel");
  f.reset();
  f.querySelector(".error").textContent = "";
  if (again && b.cancelled_by) f.by.value = b.cancelled_by;
  $("cancel-title").textContent = again ? "Who cancelled?" : "Cancel booking";
  $("cancel-who").textContent = `${b.name} · ${b.service_name} · ${dateLabel(b.date)}, ${time12(b.time)}`;
  $("cancel-note").textContent = again ? "" : `The time slot will open up again.${b.email ? " If email is set up, the client will be notified." : ""}`;
  f.querySelector("[value=save]").textContent = again ? "Save" : "Cancel booking";
  $("dlg-cancel").showModal();
}
wireDialog($("dlg-cancel"), async (f) => {
  if (!f.by.value) throw new Error("Please choose who cancelled.");
  const r = await api(`/api/admin/bookings/${cancelTarget.id}`, { method: "PATCH", body: { status: "cancelled", by: f.by.value } });
  await loadBookings();
  toast(r.emailed ? "Booking cancelled. The client was emailed." : cancelTarget.status === "cancelled" ? "Saved." : "Booking cancelled.");
});

// Phone booking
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

// Reschedule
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

// Block time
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

// ── Menu & prices ──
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

// Brief notice at the bottom of the screen (visible regardless of scroll position)
let toastTimer;
function toast(text, kind = "ok") {
  let el = $("toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "toast";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.className = `toast ${kind} show`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), kind === "ok" ? 2600 : 5000);
}

// Show a row's save result on the button and row color
function rowState(f, state, text) {
  const btn = f.querySelector("button[type=submit]");
  f.classList.remove("saving", "saved", "failed");
  if (state) f.classList.add(state);
  btn.textContent = text || "Save";
  btn.disabled = state === "saving";
  clearTimeout(f._t);
  if (state === "saved") f._t = setTimeout(() => rowState(f, null), 2200);
}

// Mark the row as unsaved when a value is edited
$("svc-list").addEventListener("input", (e) => {
  const f = e.target.closest(".svc-row");
  if (f) {
    rowState(f, null);
    f.classList.add("dirty");
  }
});

$("svc-list").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const id = f.dataset.id;
  const body = svcBody(f);
  rowState(f, "saving", "Saving…");
  try {
    await api(`/api/admin/services/${encodeURIComponent(id)}`, { method: "PATCH", body });
    banner("svc-banner", "");
    toast(`Saved “${body.name.trim()}”.`);
    const old = services.find((s) => s.id === id);
    if (old && old.category === body.category.trim()) {
      // same category: don't re-render, just mark this row as saved
      Object.assign(old, body, { name: body.name.trim(), category: body.category.trim(), pending: body.pending ? 1 : 0, active: body.active ? 1 : 0 });
      f.classList.remove("dirty");
      f.classList.toggle("hidden-svc", !body.active);
      rowState(f, "saved", "Saved ✓");
    } else {
      // changing the category moves the row to another group, so reload and show that row
      await loadServices();
      const moved = document.querySelector(`.svc-row[data-id="${CSS.escape(id)}"]`);
      if (moved) {
        moved.scrollIntoView({ behavior: "smooth", block: "center" });
        rowState(moved, "saved", "Saved ✓");
      }
    }
  } catch (err) {
    if (err instanceof AuthError) return;
    rowState(f, "failed", "Retry");
    toast(`Not saved: ${err.message}`, "error");
  }
});
$("svc-list").addEventListener("click", async (e) => {
  if (!e.target.closest("[data-del]")) return;
  const f = e.target.closest("form");
  if (!confirm(`Delete “${f.name.value}” from the menu? Existing bookings keep the service name. (To hide it temporarily, untick Visible instead.)`)) return;
  try {
    await api(`/api/admin/services/${encodeURIComponent(f.dataset.id)}`, { method: "DELETE" });
    toast(`Deleted “${f.name.value}”.`);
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
    toast(`Added “${f.name.value}”.`);
    f.reset();
    await loadServices();
  } catch (err) {
    if (!(err instanceof AuthError)) banner("svc-banner", err.message);
  }
});

// ── Website images ──
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_ORIGINAL_BYTES = 15 * 1024 * 1024; // limit for the original file picked (server limit after shrinking is 5MB)
let imgData = null;
let pending = null; // { slot, replaceId, files: [{ blob, url, width, height, origBytes, name }] }

const kb = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

async function loadImages() {
  banner("img-banner", "");
  $("img-root").setAttribute("aria-busy", "true");
  try {
    imgData = await api("/api/admin/images");
    renderImages();
  } catch (err) {
    if (err instanceof AuthError) return;
    imgData = null;
    $("img-root").innerHTML = "";
    banner("img-banner", `Couldn't load images: ${err.message}`);
  } finally {
    $("img-root").removeAttribute("aria-busy");
  }
}

function renderImages() {
  const d = imgData;
  if (!d.storage) banner("img-banner", "Image storage isn't connected yet, so uploads won't work.", "warn");
  const slotCard = (s) => `
    <div class="img-card">
      <div class="img-thumb ${s.kind === "bg" ? "wide" : ""}"><img src="${esc(s.current?.src || s.defaultSrc)}" alt="" loading="lazy" /></div>
      <div class="img-info">
        <b>${esc(s.label)}</b>
        <span class="tag ${s.current ? "tag-custom" : ""}">${s.current ? "Custom" : "Original"}</span>
      </div>
      <div class="img-btns">
        <button class="btn sm" type="button" data-pick-slot="${s.slot}">Replace</button>
        ${s.current ? `<button class="btn sm ghost" type="button" data-reset="${s.current.id}" data-label="${esc(s.label)}">Use original</button>` : ""}
      </div>
    </div>`;
  const listBlock = (name, list) => `
    <div class="img-group">
      <div class="img-group-head">
        <h2>${esc(list.label)} <small>${list.items.length} / ${list.max}</small></h2>
        <button class="btn sm" type="button" data-add="${name}" ${list.items.length >= list.max ? "disabled" : ""}>+ Add ${name === "brands" ? "logos" : "photos"}</button>
      </div>
      ${list.items.length ? "" : `<p class="empty">No images yet — this section is hidden on the website until you add one.</p>`}
      <div class="img-list ${name === "brands" ? "logos" : ""}">
        ${list.items
          .map(
            (it, i) => `
          <div class="img-item">
            <div class="img-thumb"><img src="${esc(it.src)}" alt="" loading="lazy" /><span class="img-num">${i + 1}</span></div>
            <input class="img-alt" value="${esc(it.alt)}" placeholder="Description" maxlength="150" aria-label="Description for image ${i + 1}" data-alt="${it.id}" />
            <div class="img-item-btns">
              <button class="icon-btn" type="button" data-move-img="${name}:${it.id}:-1" aria-label="Move earlier" ${i === 0 ? "disabled" : ""}>←</button>
              <button class="icon-btn" type="button" data-move-img="${name}:${it.id}:1" aria-label="Move later" ${i === list.items.length - 1 ? "disabled" : ""}>→</button>
              <button class="icon-btn" type="button" data-replace-item="${name}:${it.id}" aria-label="Replace image ${i + 1}">⟳</button>
              <button class="icon-btn danger" type="button" data-del-img="${it.id}" aria-label="Delete image ${i + 1}">✕</button>
            </div>
          </div>`
          )
          .join("")}
      </div>
    </div>`;
  const byPage = (page) => d.slots.filter((s) => s.page === page).map(slotCard).join("");
  $("img-root").innerHTML = `
    <div class="img-group"><h2>Home page</h2><div class="img-grid">${byPage("Home")}</div></div>
    ${listBlock("lookbook", d.lists.lookbook)}
    ${listBlock("brands", d.lists.brands)}
    <div class="img-group"><h2>About page</h2><div class="img-grid">${byPage("About")}</div></div>`;
}

// Pick file → shrink → preview
function pickFiles(slot, { replaceId = null, multiple = false } = {}) {
  pending = { slot, replaceId, multiple, files: [] };
  const input = $("img-file");
  input.multiple = multiple;
  input.value = "";
  input.click();
}

// Shrink large photos by the long edge and compress to WebP (or JPEG/PNG if unsupported)
async function shrink(file, { maxEdge, keepAlpha }) {
  let bmp;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error(`"${file.name}" couldn't be opened. Please choose a JPG, PNG or WebP image.`);
  }
  const scale = Math.min(1, maxEdge / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const toBlob = (type, q) => new Promise((r) => canvas.toBlob(r, type, q));
  for (const q of [0.86, 0.75, 0.62]) {
    let blob = await toBlob("image/webp", q);
    // browsers that can't encode WebP (some Safari) return PNG, so try another format
    if (!blob || blob.type !== "image/webp") blob = keepAlpha ? await toBlob("image/png") : await toBlob("image/jpeg", q);
    if (blob && blob.size <= imgData.maxBytes) return { blob, width: w, height: h };
  }
  throw new Error(`"${file.name}" is still too large after resizing. Please choose a smaller image.`);
}

$("img-file").addEventListener("change", async (e) => {
  const files = [...e.target.files];
  if (!files.length || !pending) return;
  const list = imgData.lists[pending.slot];
  if (list && !pending.replaceId && list.items.length + files.length > list.max) {
    banner("img-banner", `You can add ${list.max - list.items.length} more image(s) to ${list.label.toLowerCase()}.`);
    return;
  }
  banner("img-banner", "Preparing preview…", "ok");
  const isLogo = pending.slot === "brands";
  try {
    for (const f of files) {
      if (!ALLOWED_TYPES.includes(f.type)) throw new Error(`"${f.name}" isn't a JPG, PNG or WebP image.`);
      if (f.size > MAX_ORIGINAL_BYTES) throw new Error(`"${f.name}" is ${kb(f.size)}. Please choose a file under ${kb(MAX_ORIGINAL_BYTES)}.`);
      const r = await shrink(f, { maxEdge: isLogo ? 1000 : 2000, keepAlpha: isLogo || f.type === "image/png" });
      pending.files.push({ ...r, url: URL.createObjectURL(r.blob), origBytes: f.size, name: f.name, alt: "" });
    }
  } catch (err) {
    pending.files.forEach((x) => URL.revokeObjectURL(x.url));
    banner("img-banner", err.message);
    return;
  }
  banner("img-banner", "");
  openPreview();
});

function openPreview() {
  const slotDef = imgData.slots.find((s) => s.slot === pending.slot);
  const list = imgData.lists[pending.slot];
  const current = slotDef
    ? slotDef.current?.src || slotDef.defaultSrc
    : pending.replaceId
      ? list.items.find((i) => i.id === pending.replaceId)?.src
      : null;
  const currentAlt = pending.replaceId ? list?.items.find((i) => i.id === pending.replaceId)?.alt || "" : slotDef?.current?.alt || "";
  $("img-dlg-title").textContent = slotDef ? `Replace: ${slotDef.label}` : pending.replaceId ? `Replace image in ${list.label}` : `Add to ${list.label}`;
  $("img-dlg-sub").textContent = "Check the preview. Nothing changes on the website until you press Save.";
  $("img-previews").innerHTML = pending.files
    .map(
      (f, i) => `
    <div class="img-preview">
      ${current ? `<figure><img src="${esc(current)}" alt="" /><figcaption>Now</figcaption></figure><span class="arrow" aria-hidden="true">→</span>` : ""}
      <figure><img src="${f.url}" alt="" /><figcaption>New · ${f.width}×${f.height} · ${kb(f.blob.size)}${f.origBytes > f.blob.size ? ` <s>${kb(f.origBytes)}</s>` : ""}</figcaption></figure>
      <label class="field"><span>Description <small class="field-note">(for screen readers &amp; search)</small></span>
        <input data-pv-alt="${i}" maxlength="150" value="${esc(pending.files.length === 1 ? currentAlt : "")}" placeholder="e.g. Soft balayage waves" /></label>
    </div>`
    )
    .join("");
  $("img-save").textContent = pending.files.length > 1 ? `Save ${pending.files.length} images` : "Save";
  $("dlg-image").showModal();
}
$("dlg-image").addEventListener("close", () => {
  pending?.files.forEach((f) => URL.revokeObjectURL(f.url));
  pending = null;
});

async function uploadImage(blob, params) {
  let res;
  try {
    res = await fetch(`/api/admin/images?${new URLSearchParams(params)}`, { method: "POST", headers: { "content-type": blob.type }, body: blob });
  } catch {
    throw new Error("Can't reach the server. Check your connection and try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    showLogin("Your session has expired. Please log in again.");
    throw new AuthError(data.error || "Not logged in");
  }
  if (!res.ok) throw new Error(data.error || `Upload failed (${res.status}).`);
  return data;
}

wireDialog($("dlg-image"), async (form) => {
  const files = pending.files;
  const btn = $("img-save");
  for (let i = 0; i < files.length; i++) {
    if (files[i].done) continue; // avoid duplicate uploads when re-saving after some of several files failed
    if (files.length > 1) btn.textContent = `Uploading ${i + 1} of ${files.length}…`;
    const alt = form.querySelector(`[data-pv-alt="${i}"]`).value.trim();
    const params = { slot: pending.slot, alt };
    if (pending.replaceId) params.replace = pending.replaceId;
    await uploadImage(files[i].blob, params);
    files[i].done = true;
  }
  const n = files.length;
  await loadImages();
  banner("img-banner", n > 1 ? `${n} images saved. The website is updated.` : "Saved. The website now shows the new image.", "ok");
});

// Button actions
$("img-root").addEventListener("click", async (e) => {
  const t = e.target.closest("button");
  if (!t || t.disabled) return;
  if (t.dataset.pickSlot) return pickFiles(t.dataset.pickSlot);
  if (t.dataset.add) return pickFiles(t.dataset.add, { multiple: true });
  if (t.dataset.replaceItem) {
    const [list, id] = t.dataset.replaceItem.split(":");
    return pickFiles(list, { replaceId: Number(id) });
  }
  try {
    if (t.dataset.reset) {
      if (!confirm(`Go back to the original image for "${t.dataset.label}"?`)) return;
      await api(`/api/admin/images/${t.dataset.reset}`, { method: "DELETE" });
      await loadImages();
      banner("img-banner", "Back to the original image.", "ok");
    } else if (t.dataset.delImg) {
      if (!confirm("Delete this image from the website?")) return;
      await api(`/api/admin/images/${t.dataset.delImg}`, { method: "DELETE" });
      await loadImages();
      banner("img-banner", "Image deleted.", "ok");
    } else if (t.dataset.moveImg) {
      const [list, id, dir] = t.dataset.moveImg.split(":");
      const ids = imgData.lists[list].items.map((x) => x.id);
      const i = ids.indexOf(Number(id));
      const j = i + Number(dir);
      if (i < 0 || j < 0 || j >= ids.length) return;
      [ids[i], ids[j]] = [ids[j], ids[i]];
      t.disabled = true;
      await api("/api/admin/images/reorder", { method: "POST", body: { list, ids } });
      await loadImages();
    }
  } catch (err) {
    if (!(err instanceof AuthError)) banner("img-banner", err.message);
    else return;
    t.disabled = false;
  }
});

// The description (alt text) is saved when the input loses focus
$("img-root").addEventListener("change", async (e) => {
  const input = e.target.closest("[data-alt]");
  if (!input) return;
  try {
    await api(`/api/admin/images/${input.dataset.alt}`, { method: "PATCH", body: { alt: input.value } });
    banner("img-banner", "Description saved.", "ok");
  } catch (err) {
    if (!(err instanceof AuthError)) banner("img-banner", err.message);
  }
});

// ── Salon info ──
const DAY_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
let info = null;

async function loadInfo() {
  banner("info-banner", "");
  try {
    info = await api("/api/admin/settings");
    renderInfo();
  } catch (err) {
    if (err instanceof AuthError) return;
    info = null;
    $("info-root").innerHTML = "";
    banner("info-banner", `Couldn't load salon info: ${err.message}`);
  }
}

const saveRow = (label = "Save") => `<div class="info-actions"><span class="save-msg" role="status"></span><button class="btn sm" type="submit">${label}</button></div>`;

function renderInfo() {
  const c = info.contact;
  const holidayChips = info.holidays.length
    ? info.holidays.map((d) => `<span class="chip ${d < info.today ? "past" : ""}">${dateLabel(d)}, ${d.slice(0, 4)}<button type="button" data-del-holiday="${d}" aria-label="Remove ${d}">✕</button></span>`).join("")
    : `<span class="info-note">No closed dates.</span>`;
  $("info-root").innerHTML = `
    <form class="info-card" id="form-contact">
      <h2>Contact</h2>
      <div class="info-fields two">
        <label class="field"><span>Phone</span><input name="phone" type="tel" value="${esc(c.phone)}" required /></label>
        <label class="field"><span>Email</span><input name="email" type="email" value="${esc(c.email)}" required /></label>
        <label class="field"><span>Instagram <small class="field-note">(link or @username — leave empty to hide)</small></span><input name="instagram" value="${esc(c.instagram)}" placeholder="https://www.instagram.com/poshsalon/" /></label>
        <label class="field"><span>Yelp <small class="field-note">(link — leave empty to hide)</small></span><input name="yelp" value="${esc(c.yelp)}" placeholder="https://www.yelp.com/biz/..." /></label>
      </div>
      ${saveRow("Save contact")}
    </form>

    <form class="info-card" id="form-hours">
      <h2>Opening hours</h2>
      <p class="info-note">Online booking follows these hours. Existing bookings are not changed — you'll be told if any fall outside the new hours.</p>
      <div class="hours-edit">
        ${[1, 2, 3, 4, 5, 6, 0]
          .map((d) => {
            const h = info.hours[d];
            return `<div class="hours-row ${h ? "" : "closed"}" data-day="${d}">
              <span class="day">${DAY_FULL[d]}</span>
              <label class="switch"><input type="checkbox" data-open ${h ? "checked" : ""} /> <span>${h ? "Open" : "Closed"}</span></label>
              <input type="time" step="900" data-from value="${h?.open || "09:00"}" aria-label="${DAY_FULL[d]} opens" ${h ? "" : "disabled"} />
              <span class="dash">–</span>
              <input type="time" step="900" data-to value="${h?.close || "18:00"}" aria-label="${DAY_FULL[d]} closes" ${h ? "" : "disabled"} />
            </div>`;
          })
          .join("")}
      </div>
      ${saveRow("Save hours")}
    </form>

    <div class="info-card" id="card-holidays">
      <h2>Closed dates</h2>
      <p class="info-note">The salon is closed all day on these dates (holidays, vacation). To block only part of a day, use <b>Block time</b> on the Bookings tab.</p>
      <div class="holiday-add">
        <input type="date" id="holiday-date" min="${info.today}" aria-label="Closed date" />
        <button class="btn sm" type="button" id="holiday-add">Add date</button>
        <span class="save-msg" id="holiday-msg" role="status"></span>
      </div>
      <div class="chips">${holidayChips}</div>
    </div>

    <form class="info-card" id="form-content">
      <h2>Website text</h2>
      ${Object.entries(info.contentLabels)
        .map(([k, label]) => `<label class="field"><span>${esc(label)}</span><textarea name="${k}" rows="4" maxlength="2000" required>${esc(info.content[k])}</textarea></label>`)
        .join("")}
      ${saveRow("Save text")}
    </form>

    <form class="info-card" id="form-reviews">
      <h2>Client reviews <small>(About page)</small></h2>
      <div id="reviews-edit"></div>
      <button class="btn sm ghost" type="button" id="review-add">+ Add review</button>
      ${saveRow("Save reviews")}
    </form>`;
  renderReviewsEdit(info.reviews);
}

function renderReviewsEdit(list) {
  $("reviews-edit").innerHTML = list.length
    ? list
        .map(
          (r, i) => `
      <div class="review-edit" data-i="${i}">
        <div class="review-edit-head">
          <input data-r-name value="${esc(r.name)}" placeholder="Name (e.g. Alina A)" maxlength="60" aria-label="Reviewer name ${i + 1}" />
          <button class="icon-btn" type="button" data-r-move="-1" aria-label="Move up" ${i === 0 ? "disabled" : ""}>↑</button>
          <button class="icon-btn" type="button" data-r-move="1" aria-label="Move down" ${i === list.length - 1 ? "disabled" : ""}>↓</button>
          <button class="icon-btn danger" type="button" data-r-del aria-label="Remove review ${i + 1}">✕</button>
        </div>
        <textarea data-r-text rows="3" maxlength="1000" placeholder="What the client said" aria-label="Review text ${i + 1}">${esc(r.text)}</textarea>
      </div>`
        )
        .join("")
    : `<p class="info-note">No reviews — the testimonials section is hidden on the About page.</p>`;
}
const readReviews = () =>
  [...document.querySelectorAll(".review-edit")].map((el) => ({ name: el.querySelector("[data-r-name]").value, text: el.querySelector("[data-r-text]").value }));

// Shared save handling: lock the button + result message
async function saveSection(form, body, okText) {
  const msg = form.querySelector(".save-msg");
  const btn = form.querySelector("button[type=submit]");
  msg.className = "save-msg";
  msg.textContent = "Saving…";
  btn.disabled = true;
  try {
    const r = await api("/api/admin/settings", { method: "PATCH", body });
    msg.className = "save-msg ok";
    msg.textContent = okText;
    if (r.outside?.length) {
      banner(
        "info-banner",
        `Saved. Note: ${r.outside.length} existing booking(s) are now outside opening hours and were kept — please contact these clients: ` +
          r.outside.slice(0, 8).map((b) => `${b.name} (${dateLabel(b.date)} ${time12(b.time)}, #${b.code})`).join(", ") +
          (r.outside.length > 8 ? "…" : ""),
        "warn"
      );
    }
    return r;
  } catch (err) {
    if (err instanceof AuthError) return;
    msg.className = "save-msg err";
    msg.textContent = err.message;
    throw err;
  } finally {
    btn.disabled = false;
  }
}

$("info-root").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  try {
    if (f.id === "form-contact") {
      await saveSection(f, { contact: { phone: f.phone.value, email: f.email.value, instagram: f.instagram.value, yelp: f.yelp.value } }, "Saved.");
      info = await api("/api/admin/settings"); // redisplay with the values normalized by the server (phone format etc.)
      renderInfo();
      $("form-contact").querySelector(".save-msg").className = "save-msg ok";
      $("form-contact").querySelector(".save-msg").textContent = "Saved.";
    } else if (f.id === "form-hours") {
      const hours = {};
      f.querySelectorAll(".hours-row").forEach((row) => {
        hours[row.dataset.day] = row.querySelector("[data-open]").checked
          ? { open: row.querySelector("[data-from]").value, close: row.querySelector("[data-to]").value }
          : null;
      });
      await saveSection(f, { hours }, "Saved.");
      info.hours = hours;
    } else if (f.id === "form-content") {
      const content = Object.fromEntries(Object.keys(info.contentLabels).map((k) => [k, f[k].value]));
      await saveSection(f, { content }, "Saved.");
    } else if (f.id === "form-reviews") {
      const reviews = readReviews();
      await saveSection(f, { reviews }, "Saved.");
      info.reviews = reviews;
    }
  } catch {
    /* message is shown in saveSection */
  }
});

// Toggle open days
$("info-root").addEventListener("change", (e) => {
  const cb = e.target.closest("[data-open]");
  if (!cb) return;
  const row = cb.closest(".hours-row");
  row.classList.toggle("closed", !cb.checked);
  row.querySelectorAll("input[type=time]").forEach((i) => (i.disabled = !cb.checked));
  cb.nextElementSibling.textContent = cb.checked ? "Open" : "Closed";
});

// Add/remove closed dates (saved immediately)
async function saveHolidays(list, okText) {
  const msg = $("holiday-msg");
  msg.className = "save-msg";
  msg.textContent = "Saving…";
  try {
    const r = await api("/api/admin/settings", { method: "PATCH", body: { holidays: list } });
    info.holidays = [...new Set(list)].sort();
    renderInfo();
    $("holiday-msg").className = "save-msg ok";
    $("holiday-msg").textContent = okText;
    if (r.outside?.length) {
      banner("info-banner", `Note: ${r.outside.length} existing booking(s) fall on closed dates or outside hours and were kept: ` +
        r.outside.slice(0, 8).map((b) => `${b.name} (${dateLabel(b.date)} ${time12(b.time)}, #${b.code})`).join(", "), "warn");
    }
  } catch (err) {
    if (err instanceof AuthError) return;
    msg.className = "save-msg err";
    msg.textContent = err.message;
  }
}

$("info-root").addEventListener("click", (e) => {
  const t = e.target.closest("button");
  if (!t || t.disabled) return;
  if (t.id === "holiday-add") {
    const d = $("holiday-date").value;
    if (!d) return ($("holiday-msg").className = "save-msg err"), ($("holiday-msg").textContent = "Choose a date first.");
    if (info.holidays.includes(d)) return ($("holiday-msg").className = "save-msg err"), ($("holiday-msg").textContent = "That date is already closed.");
    return saveHolidays([...info.holidays, d], `${dateLabel(d)} added.`);
  }
  if (t.dataset.delHoliday) return saveHolidays(info.holidays.filter((d) => d !== t.dataset.delHoliday), "Removed.");
  if (t.id === "review-add") {
    const list = readReviews();
    if (list.length >= 12) return;
    list.push({ name: "", text: "" });
    renderReviewsEdit(list);
    document.querySelector(".review-edit:last-child [data-r-name]").focus();
    return;
  }
  const item = t.closest(".review-edit");
  if (item) {
    const list = readReviews();
    const i = Number(item.dataset.i);
    if (t.hasAttribute("data-r-del")) list.splice(i, 1);
    else if (t.dataset.rMove) {
      const j = i + Number(t.dataset.rMove);
      [list[i], list[j]] = [list[j], list[i]];
    }
    renderReviewsEdit(list);
    const msg = $("form-reviews").querySelector(".save-msg");
    msg.className = "save-msg warn";
    msg.textContent = "Not saved yet.";
  }
});

// Change password
$("form-password").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const msg = f.querySelector(".save-msg");
  msg.className = "save-msg err";
  if (f.next.value !== f.confirm.value) return (msg.textContent = "The new passwords don't match.");
  if (f.next.value.length < 10) return (msg.textContent = "Use at least 10 characters.");
  const btn = f.querySelector("button[type=submit]");
  btn.disabled = true;
  msg.className = "save-msg";
  msg.textContent = "Saving…";
  try {
    await api("/api/admin/password", { method: "POST", body: { current: f.current.value, next: f.next.value } });
    f.reset();
    msg.className = "save-msg ok";
    msg.textContent = "Password changed. Other devices have been logged out.";
  } catch (err) {
    if (err instanceof AuthError) return;
    msg.className = "save-msg err";
    msg.textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});

// ── Start: check session ──
try {
  const res = await fetch("/api/admin/session");
  if (res.ok) showApp();
  else if (res.status === 401) showLogin();
  else showLogin(`Server error (${res.status}). You can still try logging in.`);
} catch {
  showLogin("Can't reach the server. Check your connection and try again.");
}
