import { esc, DAY_NAMES } from "./common.js";

const $ = (id) => document.getElementById(id);
const KEY = "salon-admin";
const store = {
  get: () => { try { return sessionStorage.getItem(KEY); } catch { return null; } },
  set: (v) => { try { sessionStorage.setItem(KEY, v); } catch {} },
  clear: () => { try { sessionStorage.removeItem(KEY); } catch {} },
};
let password = store.get();

const STATUS = { confirmed: "예약확정", done: "방문완료", noshow: "노쇼", cancelled: "취소" };

const todayKST = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const addDays = (d, n) => {
  const x = new Date(d + "T00:00:00Z");
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const dayTitle = (d) => {
  const [, m, day] = d.split("-").map(Number);
  return `${m}월 ${day}일 (${DAY_NAMES[new Date(d + "T00:00:00Z").getUTCDay()]})${d === todayKST() ? " · 오늘" : ""}`;
};
const fmtPhone = (p) => p.replace(/^(\d{3})(\d{3,4})(\d{4})$/, "$1-$2-$3");

async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: { "content-type": "application/json", authorization: "Bearer " + password, ...(opts.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    logout();
    throw new Error(data.error || "인증 실패");
  }
  if (!res.ok) throw new Error(data.error || "오류가 발생했어요.");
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
    $("login-error").textContent = "비밀번호가 올바르지 않습니다.";
  }
});
$("logout").addEventListener("click", logout);

document.querySelectorAll("[data-range]").forEach((b) =>
  b.addEventListener("click", () => {
    const t = todayKST();
    const r = { today: [t, t], tomorrow: [addDays(t, 1), addDays(t, 1)], week: [t, addDays(t, 6)] }[b.dataset.range];
    $("from").value = r[0];
    $("to").value = r[1];
    load();
  })
);
$("refresh").addEventListener("click", load);

async function load() {
  if (!$("from").value) $("from").value = $("to").value = todayKST();
  if ($("to").value < $("from").value) $("to").value = $("from").value;
  const { bookings } = await api(`/api/admin/bookings?from=${$("from").value}&to=${$("to").value}`);

  const active = bookings.filter((b) => b.status !== "cancelled");
  $("stats").innerHTML = `
    <div class="stat">예약<b>${active.length}</b></div>
    <div class="stat">방문완료<b>${bookings.filter((b) => b.status === "done").length}</b></div>
    <div class="stat">취소<b>${bookings.filter((b) => b.status === "cancelled").length}</b></div>`;

  if (!bookings.length) {
    $("list").innerHTML = `<p class="empty">이 기간에는 예약이 없어요.</p>`;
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
            <div class="time">${b.time}<small>~ ${b.endTime}</small></div>
            <div>
              <div class="who">${esc(b.name)}<a href="tel:${b.phone}">${fmtPhone(b.phone)}</a></div>
              <div class="meta">${esc(b.service_name)} · ${esc(b.designer_name)}${b.any_designer ? '<span class="tag">자동배정</span>' : ""} · #${esc(b.code)}</div>
              ${b.memo ? `<div class="memo">${esc(b.memo)}</div>` : ""}
            </div>
            <select data-id="${b.id}" aria-label="예약 상태">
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
  if (sel.value === "cancelled" && !confirm("이 예약을 취소할까요? 취소하면 해당 시간이 다시 예약 가능해집니다.")) {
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
