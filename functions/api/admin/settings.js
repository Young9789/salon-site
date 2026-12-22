import { json, readJson, isHHMM, toMin, toHHMM, isValidDate, nowLocal, normalizeUSPhone, formatUSPhone, normalizeEmail, openHours } from "../../_lib/util.js";
import { getSettings, saveSetting, DEFAULT_CONTENT, CONTENT_LABELS } from "../../_lib/settings.js";

// GET /api/admin/settings — salon details for the admin page
export async function onRequestGet({ env }) {
  const s = await getSettings(env.DB);
  return json({
    contact: { phone: s.salon.phone, email: s.salon.email, instagram: s.salon.instagram, yelp: s.salon.yelp },
    hours: s.hours,
    holidays: s.holidays,
    content: s.content,
    contentLabels: CONTENT_LABELS,
    reviews: s.reviews,
    today: nowLocal().date,
  });
}

// PATCH /api/admin/settings — saves only the fields sent { contact?, hours?, holidays?, content?, reviews? }
export async function onRequestPatch({ request, env }) {
  const body = await readJson(request);
  if (!body || typeof body !== "object") return json({ error: "Invalid request." }, 400);

  const updates = {};
  if ("contact" in body) {
    const r = validateContact(body.contact);
    if (r.error) return json({ error: r.error }, 400);
    updates.contact = r.value;
  }
  if ("hours" in body) {
    const r = validateHours(body.hours);
    if (r.error) return json({ error: r.error }, 400);
    updates.hours = r.value;
  }
  if ("holidays" in body) {
    const r = validateHolidays(body.holidays);
    if (r.error) return json({ error: r.error }, 400);
    updates.holidays = r.value;
  }
  if ("content" in body) {
    const r = validateContent(body.content);
    if (r.error) return json({ error: r.error }, 400);
    updates.content = r.value;
  }
  if ("reviews" in body) {
    const r = validateReviews(body.reviews);
    if (r.error) return json({ error: r.error }, 400);
    updates.reviews = r.value;
  }
  if (!Object.keys(updates).length) return json({ error: "Nothing to save." }, 400);

  for (const [key, value] of Object.entries(updates)) await saveSetting(env.DB, key, value);

  // If hours or closed dates changed: report existing bookings outside the new hours (the bookings are kept)
  let outside = [];
  if (updates.hours || updates.holidays) {
    const s = await getSettings(env.DB);
    const { results } = await env.DB.prepare(
      "SELECT date, start_min, end_min, name, code FROM bookings WHERE status = 'confirmed' AND date >= ? ORDER BY date, start_min LIMIT 500"
    ).bind(nowLocal().date).all();
    outside = results
      .filter((b) => {
        const h = openHours(b.date, s);
        return !h || b.start_min < h.open || b.end_min > h.close;
      })
      .map((b) => ({ date: b.date, time: toHHMM(b.start_min), name: b.name, code: b.code }));
  }
  return json({ ok: true, outside });
}

function validateContact(c) {
  if (!c || typeof c !== "object") return { error: "Invalid contact details." };
  const phone = normalizeUSPhone(c.phone);
  if (!phone) return { error: "Please enter a valid U.S. phone number, e.g. (909) 555-0123." };
  const email = normalizeEmail(c.email);
  if (!email) return { error: "Please enter a valid email address." };
  const instagram = socialUrl(c.instagram, "instagram");
  if (instagram === false) return { error: "Instagram must be an instagram.com link or @username." };
  const yelp = socialUrl(c.yelp, "yelp");
  if (yelp === false) return { error: "Yelp must be a yelp.com link." };
  return { value: { phone: formatUSPhone(phone), email, instagram, yelp } };
}

// Empty = hide the button. instagram also accepts @handle. false if the URL is invalid
function socialUrl(input, site) {
  let v = String(input ?? "").trim();
  if (!v) return "";
  if (site === "instagram" && /^@?[A-Za-z0-9._]{1,30}$/.test(v) && !v.includes("instagram")) {
    return `https://www.instagram.com/${v.replace(/^@/, "")}/`;
  }
  if (!/^https?:\/\//i.test(v)) v = "https://" + v;
  let u;
  try {
    u = new URL(v);
  } catch {
    return false;
  }
  const host = u.hostname.toLowerCase();
  const ok = site === "instagram" ? host === "instagram.com" || host.endsWith(".instagram.com") : host === "yelp.com" || host.endsWith(".yelp.com");
  if (!ok || u.username || u.password) return false;
  u.protocol = "https:";
  return u.toString().slice(0, 300);
}

function validateHours(h) {
  if (!h || typeof h !== "object") return { error: "Invalid opening hours." };
  const out = {};
  let openDays = 0;
  for (let d = 0; d <= 6; d++) {
    const v = h[d] ?? h[String(d)];
    if (v === null || v === undefined || v === false) {
      out[d] = null;
      continue;
    }
    if (!isHHMM(v.open) || !isHHMM(v.close)) return { error: "Please enter opening and closing times for each open day." };
    if (toMin(v.open) >= toMin(v.close)) return { error: "Closing time must be after opening time." };
    if (toMin(v.close) - toMin(v.open) < 30) return { error: "Each open day needs at least 30 minutes of opening hours." };
    out[d] = { open: v.open, close: v.close };
    openDays++;
  }
  if (!openDays) return { error: "At least one day must be open." };
  return { value: out };
}

function validateHolidays(list) {
  if (!Array.isArray(list)) return { error: "Invalid closed dates." };
  if (list.length > 200) return { error: "Too many closed dates." };
  const set = new Set();
  for (const d of list) {
    if (!isValidDate(d)) return { error: `"${String(d).slice(0, 20)}" isn't a valid date.` };
    set.add(d);
  }
  return { value: [...set].sort() };
}

function validateContent(c) {
  if (!c || typeof c !== "object") return { error: "Invalid text." };
  const out = {};
  for (const key of Object.keys(DEFAULT_CONTENT)) {
    const v = String(c[key] ?? "").replace(/\r\n/g, "\n").trim();
    if (!v) return { error: `"${CONTENT_LABELS[key]}" can't be empty.` };
    if (v.length > 2000) return { error: `"${CONTENT_LABELS[key]}" is too long (max 2,000 characters).` };
    out[key] = v;
  }
  return { value: out };
}

function validateReviews(list) {
  if (!Array.isArray(list)) return { error: "Invalid reviews." };
  if (list.length > 12) return { error: "You can show up to 12 reviews." };
  const out = [];
  for (const r of list) {
    const name = String(r?.name ?? "").trim();
    const text = String(r?.text ?? "").replace(/\r\n/g, "\n").trim();
    if (!name || !text) return { error: "Each review needs a name and the review text." };
    if (name.length > 60) return { error: "Reviewer names can be at most 60 characters." };
    if (text.length > 1000) return { error: "Reviews can be at most 1,000 characters." };
    out.push({ name, text });
  }
  return { value: out };
}
