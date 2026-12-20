import { esc, time12, dateLabel, normalizeUSPhone, formatUSPhone, telHref } from "./common.js";

// 고객이 전화번호나 예약번호 중 하나로 예약을 확인하고 취소하는 페이지
const $ = (id) => document.getElementById(id);
const form = $("find-form");
const result = $("result");
const salonPhone = document.querySelector("[data-salon=phone]").textContent;
const callLink = `<a href="${telHref(salonPhone)}">${esc(salonPhone)}</a>`;
let bookings = [];

async function send(body) {
  let res;
  try {
    res = await fetch("/api/manage", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new Error("Network error. Please check your connection and try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Something went wrong. Please try again."), { booking: data.booking });
  return data;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const err = $("find-error");
  err.textContent = "";
  const q = form.q.value.trim();
  if (!q) return (err.textContent = "Please enter your phone number or confirmation number."), form.q.focus();
  const digits = normalizeUSPhone(q);
  if (digits) form.q.value = formatUSPhone(digits);
  const btn = form.querySelector("button");
  btn.disabled = true;
  btn.textContent = "Looking…";
  result.hidden = true;
  try {
    bookings = (await send({ action: "lookup", query: q })).bookings;
    result.innerHTML = bookings.map((b, i) => `<section class="step manage-result" data-i="${i}">${card(b)}</section>`).join("");
    result.hidden = false;
    result.scrollIntoView({ behavior: "smooth", block: "start" });
    result.focus({ preventScroll: true });
  } catch (ex) {
    err.textContent = ex.message;
  } finally {
    btn.disabled = false;
    btn.textContent = "Find my booking";
  }
});

const LABEL = { open: "Confirmed", late: "Confirmed", past: "Past", cancelled: "Cancelled", closed: "Closed" };
const when = (d, t) => `${dateLabel(d)}, ${time12(t)}`;

function card(b, { justCancelled = false, asking = false, error = "" } = {}) {
  const actions = {
    open: asking
      ? `<div class="manage-confirm"><p>Cancel your ${esc(b.service)} on ${when(b.date, b.time)}?</p>
          <div><button class="btn ghost" type="button" data-act="keep">Keep it</button><button class="btn danger" type="button" data-act="yes">Yes, cancel</button></div></div>`
      : `<p class="note">You can cancel online until <b>${when(b.deadline.date, b.deadline.time)}</b>.</p>
          <button class="btn ghost" type="button" data-act="ask">Cancel this booking</button>`,
    late: `<p class="note">It's less than 24 hours until your appointment, so it can't be cancelled online. Please call us at ${callLink}.</p>`,
    past: `<p class="note">This appointment has already passed.</p><a class="btn" href="/booking">Book again</a>`,
    cancelled: `<p class="note">${justCancelled ? "Your booking has been cancelled. We hope to see you another time." : "This booking is cancelled."}</p><a class="btn" href="/booking">Book a new time</a>`,
    closed: `<p class="note">This booking can't be changed online. Please call us at ${callLink} if you have any questions.</p>`,
  }[b.state];
  return `
    <h2>${bookings.length > 1 ? dateLabel(b.date) : "Your booking"}<span class="tag">${LABEL[b.state]}</span></h2>
    <dl>
      <dt>When</dt><dd>${when(b.date, b.time)}</dd>
      <dt>Service</dt><dd>${esc(b.service)}</dd>
      <dt>Stylist</dt><dd>${esc(b.stylist)}</dd>
      <dt>Name</dt><dd>${esc(b.name)}</dd>
      <dt>Confirmation</dt><dd>${esc(b.code)}</dd>
    </dl>
    ${error ? `<p class="error" role="alert">${esc(error)}</p>` : ""}${actions}`;
}

result.addEventListener("click", async (e) => {
  const act = e.target.closest("[data-act]")?.dataset.act;
  if (!act) return;
  const el = e.target.closest("[data-i]");
  const i = Number(el.dataset.i);
  const draw = (opt) => (el.innerHTML = card(bookings[i], opt));
  if (act === "ask") {
    draw({ asking: true });
    el.querySelector("[data-act=keep]").focus();
  } else if (act === "keep") {
    draw();
    el.querySelector("[data-act=ask]").focus();
  } else {
    el.querySelectorAll("button").forEach((b) => (b.disabled = true));
    e.target.textContent = "Cancelling…";
    const { code, date, time } = bookings[i];
    try {
      bookings[i] = (await send({ action: "cancel", code, date, time })).booking;
      draw({ justCancelled: true });
    } catch (ex) {
      if (ex.booking) bookings[i] = ex.booking; // 그사이 바뀐 내용으로 다시 표시
      draw({ error: ex.message });
    }
    result.focus({ preventScroll: true });
  }
});

// 예약 완료 화면·이메일의 링크로 들어오면 바로 조회
const linked = new URLSearchParams(location.search).get("code");
if (linked) {
  form.q.value = linked;
  form.requestSubmit();
}
