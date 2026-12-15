import { esc, dateLabel, time12, formatUSPhone, telHref } from "./common.js";

const $ = (id) => document.getElementById(id);
const KEY = "salon-admin";
const store = {
  get: () => { try { return sessionStorage.getItem(KEY); } catch { return null; } },
  set: (v) => { try { sessionStorage.setItem(KEY, v); } catch {} },
  clear: () => { try { sessionStorage.removeItem(KEY); } catch {} },
};
let password = store.get();

const STATUS = { confirmed: "Confirmed", done: "Completed", noshow: "No-show", cancelled: "Cancelled" };

// 매장 시간대(미국 태평양 시간) 기준 오늘 날짜. en-CA 형식은 YYYY-MM-DD
const todayLocal = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());
const addDays = (d, n) => {
  const x = new Date(d + "T00:00:00Z");
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const dayTitle = (d) => `${dateLabel(d)}${d === todayLocal() ? " · Today" : ""}`;

async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: { "content-type": "application/json", authorization: "Bearer " + password, ...(opts.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    logout();
    throw new Error(data.error || "Not authorized");
  }
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

function showDashboard(on) {
  $("login").hidden = on;
  $("dashboard").hidden = !on;
  $("logout").hidden = !on;
}

function logout() {
  password = null;
  store.clear();
  showDashboard(false);
}

$("login").addEventListener("submit", async (e) => {
  e.preventDefault();
  password = e.target.pw.value;
  try {
    await load();
    store.set(password);
    showDashboard(true);
  } catch (err) {
    $("login-error").textContent = "Incorrect password.";
  }
});
$("logout").addEventListener("click", logout);

document.querySelectorAll("[data-range]").forEach((b) =>
  b.addEventListener("click", () => {
    const t = todayLocal();
    const r = { today: [t, t], tomorrow: [addDays(t, 1), addDays(t, 1)], week: [t, addDays(t, 6)] }[b.dataset.range];
    $("from").value = r[0];
    $("to").value = r[1];
    load();
  })
);
$("refresh").addEventListener("click", load);

async function load() {
  if (!$("from").value) $("from").value = $("to").value = todayLocal();
  if ($("to").value < $("from").value) $("to").value = $("from").value;
  const { bookings } = await api(`/api/admin/bookings?from=${$("from").value}&to=${$("to").value}`);

  const active = bookings.filter((b) => b.status !== "cancelled");
  $("stats").innerHTML = `
    <div class="stat">Bookings<b>${active.length}</b></div>
    <div class="stat">Completed<b>${bookings.filter((b) => b.status === "done").length}</b></div>
    <div class="stat">Cancelled<b>${bookings.filter((b) => b.status === "cancelled").length}</b></div>`;

  if (!bookings.length) {
    $("list").innerHTML = `<p class="empty">No bookings in this date range.</p>`;
    return;
  }
  const byDay = {};
  bookings.forEach((b) => (byDay[b.date] ||= []).push(b));
  $("list").innerHTML = Object.entries(byDay)
    .map(
      ([d, list]) => `
      <div class="day-title">${dayTitle(d)}</div>
      <div class="bk-list">
        ${list
          .map(
            (b) => `
          <div class="bk ${b.status}">
            <div class="time">${time12(b.time)}<small>to ${time12(b.endTime)}</small></div>
            <div>
              <div class="who">${esc(b.name)}<a href="${telHref(b.phone)}">${esc(b.phone.length === 10 ? formatUSPhone(b.phone) : b.phone)}</a></div>
              <div class="meta">${esc(b.service_name)} · ${esc(b.designer_name)}${b.any_designer ? '<span class="tag">Auto-assigned</span>' : ""} · #${esc(b.code)}</div>
              ${b.memo ? `<div class="memo">${esc(b.memo)}</div>` : ""}
            </div>
            <select data-id="${b.id}" aria-label="Booking status">
              ${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === b.status ? "selected" : ""}>${v}</option>`).join("")}
            </select>
          </div>`
          )
          .join("")}
      </div>`
    )
    .join("");
}

$("list").addEventListener("change", async (e) => {
  const sel = e.target.closest("select[data-id]");
  if (!sel) return;
  if (sel.value === "cancelled" && !confirm("Cancel this booking? The time slot will become available again.")) {
    load();
    return;
  }
  try {
    await api(`/api/admin/bookings/${sel.dataset.id}`, { method: "PATCH", body: JSON.stringify({ status: sel.value }) });
  } catch (err) {
    alert(err.message);
  }
  load();
});

if (password) {
  load().then(() => showDashboard(true)).catch(() => logout());
}
