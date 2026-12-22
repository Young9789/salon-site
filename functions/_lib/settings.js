// Salon details that can be changed in the admin page.
// Uses the value stored in the DB (settings table) if there is one, otherwise the default from config.js.
import { SALON, HOURS, HOLIDAYS } from "./config.js";

export const DEFAULT_CONTENT = {
  homeIntro:
    "Ready to experience the best beauty services in Irvine? Book your appointment at Posh Salon today and let our experts transform your look. Whether you’re preparing for a special event or just need a routine haircut, we are here to provide exceptional service that leaves you feeling pampered and rejuvenated.",
  homeLookbook:
    "Founded on the principles of excellence and creativity, Posh Salon has been serving the Irvine community with dedication and passion. Our lead stylist, with over 15 years in the industry, brings a wealth of knowledge and skill to our salon. We believe in continuous learning and innovation, ensuring we stay ahead of the latest trends and techniques in hair and beauty.",
  homeDestination:
    "We are more than just a beauty salon. We are a community of beauty enthusiasts dedicated to making you look and feel your best. Join us in Irvine for a beauty experience like no other.",
  aboutWelcome:
    "Welcome to Posh Salon, Irvine's premier beauty shop and salon, where your transformation is our passion. With over 15 years of expert experience, our dedicated team of stylists is committed to delivering unparalleled beauty services tailored to your unique style and preferences. Located in the heart of Irvine, we are proud to be your go-to destination for all your beauty needs, consistently earning the highest reviews on Yelp for our exceptional service and expertise.",
  aboutStrands:
    "We offer a comprehensive range of services designed to cater to every beauty need. Our lead stylist's 15 years of experience ensures you receive top-notch service and the latest techniques in hair and beauty.",
};
export const CONTENT_LABELS = {
  homeIntro: "Home · “Confidence begins with a great hairstyle”",
  homeLookbook: "Home · Lookbook introduction",
  homeDestination: "Home · “Where trends are set”",
  aboutWelcome: "About · “Welcome to Posh Salon”",
  aboutStrands: "About · “Strands of Perfection”",
};

export const DEFAULT_REVIEWS = [
  { name: "Eli B", text: "I've been going to Michelle for some years now, after hopping here and there for a hairdresser that suited my style. I think she is great, never disappointed me so far. I've done haircut and perms with her. She also has a fun, positive spirit." },
  { name: "Alina A", text: "My friend introduced Michelle's new place. She is amazing hairdresser also an experienced designer who has worked in the Irvine area for more than 20 years. I have gray hairs but I don't want to cover with dark color. She solves that problem really amazing!" },
  { name: "Larissa L", text: "I am so glad to find Michelle! I have been going to LA/Buena park searching for a hair stylist who can do magic perm and hair cut without damaging your hair and I am very specific with my needs.. so I am so satisfied. I have been royal to this hair salon for 5 ys now." },
];

// Contact fields editable in the admin page
export const CONTACT_KEYS = ["phone", "email", "instagram", "yelp"];

// All public settings (never includes the password hash)
export async function getSettings(db) {
  let rows = [];
  try {
    rows = (await db.prepare("SELECT key, value FROM settings WHERE key IN ('contact','hours','holidays','content','reviews')").all()).results;
  } catch (err) {
    console.log(`[settings] using defaults: ${err}`); // e.g. when the table doesn't exist yet
  }
  const v = Object.fromEntries(rows.map((r) => [r.key, safeParse(r.value)]));
  return {
    salon: { ...SALON, ...pickContact(v.contact) },
    hours: v.hours && typeof v.hours === "object" ? v.hours : HOURS,
    holidays: Array.isArray(v.holidays) ? v.holidays : HOLIDAYS,
    content: { ...DEFAULT_CONTENT, ...(v.content && typeof v.content === "object" ? v.content : {}) },
    reviews: Array.isArray(v.reviews) ? v.reviews : DEFAULT_REVIEWS,
  };
}
const safeParse = (s) => {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
};
const pickContact = (c) => (c && typeof c === "object" ? Object.fromEntries(CONTACT_KEYS.filter((k) => typeof c[k] === "string").map((k) => [k, c[k]])) : {});

export const saveSetting = (db, key, value) =>
  db.prepare("INSERT INTO settings (key, value, updated_at) VALUES (?1, ?2, datetime('now')) ON CONFLICT(key) DO UPDATE SET value = ?2, updated_at = datetime('now')")
    .bind(key, JSON.stringify(value))
    .run();

// ── For display ──
const DAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const t12 = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${String(h % 12 || 12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};
// Starting Monday, group consecutive days with the same hours → [{ label: "Monday - Saturday", open, close } | { label, closed: true }]
export function hourRuns(hours) {
  const key = (i) => (hours[i] ? `${hours[i].open}-${hours[i].close}` : "closed");
  const runs = [];
  for (const i of [1, 2, 3, 4, 5, 6, 0]) {
    const last = runs[runs.length - 1];
    if (last && last.key === key(i)) last.days.push(i);
    else runs.push({ key: key(i), days: [i] });
  }
  return runs.map(({ days }) => {
    const label = days.length > 1 ? `${DAY_LONG[days[0]]} - ${DAY_LONG[days[days.length - 1]]}` : DAY_LONG[days[0]];
    const h = hours[days[0]];
    return h ? { label, open: t12(h.open), close: t12(h.close) } : { label, closed: true };
  });
}
