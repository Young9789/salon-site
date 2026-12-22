import { BOOKING } from "./config.js";
import { getSettings } from "./settings.js";
import { toHHMM, formatUSPhone } from "./util.js";

// Sending email (Resend: https://resend.com)
// Required secrets:  RESEND_API_KEY  — Resend API key
//                MAIL_FROM       — sender address, e.g. Posh Salon <booking@poshsalon.beauty>  (domain must be verified in Resend)
//                STORE_EMAIL     — salon email that receives new-booking alerts
// If these are missing, sending is skipped and the booking is still processed normally.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function whenText(date, startMin) {
  const d = new Date(date + "T00:00:00Z");
  const h = Math.floor(startMin / 60), m = startMin % 60;
  const t = `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  return `${DAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()} at ${t}`;
}

export const mailEnabled = (env) => !!(env.RESEND_API_KEY && env.MAIL_FROM);

// Salon details used in emails (reflects the phone/email changed in the admin page)
const salonOf = async (env) => (await getSettings(env.DB)).salon;

async function send(env, { to, subject, lines, replyTo }, SALON) {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM || !to) {
    console.log(`[mail] skipped (not configured): ${subject}`);
    return;
  }
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#2a221d;max-width:520px">
    ${lines.map((l) => (l === "" ? "<br>" : `<p style="margin:0">${l}</p>`)).join("")}
    <hr style="border:0;border-top:1px solid #ddd;margin:20px 0">
    <p style="margin:0;color:#6b5f56;font-size:13px">${esc(SALON.name)} · ${esc(SALON.address)} · ${esc(SALON.phone)}</p></div>`;
  const text = lines.map((l) => l.replace(/<[^>]+>/g, "")).join("\n");
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, html, text, ...(replyTo ? { reply_to: replyTo } : {}) }),
    });
    if (!res.ok) console.log(`[mail] failed ${res.status}: ${await res.text()}`);
  } catch (err) {
    console.log(`[mail] error: ${err}`);
  }
}

const detailLines = (b) => [
  `<b>Service:</b> ${esc(b.service_name)}`,
  `<b>When:</b> ${esc(whenText(b.date, b.start_min))}`,
  `<b>Stylist:</b> ${esc(b.designer_name)}`,
  `<b>Confirmation #:</b> ${esc(b.code)}`,
];
const storeReply = (env, SALON) => env.STORE_EMAIL || SALON.email || undefined;

// Online cancellation notice (manageUrl: address of the manage/cancel booking page)
const manageLines = (b, SALON) =>
  b.manageUrl
    ? [`To cancel, visit <a href="${esc(b.manageUrl)}">${esc(b.manageUrl)}</a> up to ${BOOKING.cancelCutoffHours} hours before your appointment.`, `To change the time, or to cancel later than that, please call us at ${esc(SALON.phone)}.`]
    : [`To change or cancel, please call us at ${esc(SALON.phone)}.`];
export const manageUrl = (request, code) => `${new URL(request.url).origin}/manage?code=${encodeURIComponent(code)}`;

// Client: booking confirmed
export const mailBookingConfirmed = async (env, b) => {
  const SALON = await salonOf(env);
  return send(env, {
    to: b.email,
    replyTo: storeReply(env, SALON),
    subject: `Your appointment at ${SALON.name} is confirmed`,
    lines: [`Hi ${esc(b.name)},`, "", `Thank you for booking with ${esc(SALON.name)}. Here are your appointment details:`, "", ...detailLines(b), "", ...manageLines(b, SALON), "We look forward to seeing you!"],
  }, SALON);
};

// Client: time changed
export const mailBookingRescheduled = async (env, b) => {
  const SALON = await salonOf(env);
  return send(env, {
    to: b.email,
    replyTo: storeReply(env, SALON),
    subject: `Your appointment at ${SALON.name} has been rescheduled`,
    lines: [`Hi ${esc(b.name)},`, "", "Your appointment has been moved to a new time:", "", ...detailLines(b), "", `If this doesn't work for you, please call us at ${esc(SALON.phone)}.`],
  }, SALON);
};

// Client: cancelled
export const mailBookingCancelled = async (env, b) => {
  const SALON = await salonOf(env);
  return send(env, {
    to: b.email,
    replyTo: storeReply(env, SALON),
    subject: `Your appointment at ${SALON.name} has been cancelled`,
    lines: [`Hi ${esc(b.name)},`, "", "Your appointment below has been cancelled:", "", ...detailLines(b), "", `To book a new time, visit our website or call ${esc(SALON.phone)}.`],
  }, SALON);
};

// Salon: client cancelled online
export const mailStoreCancelled = async (env, b) =>
  send(env, {
    to: env.STORE_EMAIL,
    replyTo: b.email || undefined,
    subject: `Cancelled by client: ${b.name} – ${whenText(b.date, b.start_min)}`,
    lines: ["A client cancelled their booking online. The time is open again.", "", `<b>Name:</b> ${esc(b.name)}`, `<b>Phone:</b> ${esc(formatUSPhone(b.phone))}`, ...detailLines(b)],
  }, await salonOf(env));

// Salon: new online booking alert
export const mailStoreNewBooking = async (env, b) =>
  send(env, {
    to: env.STORE_EMAIL,
    replyTo: b.email || undefined,
    subject: `New booking: ${b.name} – ${whenText(b.date, b.start_min)}`,
    lines: [
      "A new online booking has come in.",
      "",
      `<b>Name:</b> ${esc(b.name)}`,
      `<b>Phone:</b> ${esc(formatUSPhone(b.phone))}`,
      `<b>Email:</b> ${esc(b.email || "-")}`,
      ...detailLines(b),
      `<b>Ends:</b> ${toHHMM(b.end_min)}`,
      ...(b.memo ? [`<b>Notes:</b> ${esc(b.memo)}`] : []),
    ],
  }, await salonOf(env));
