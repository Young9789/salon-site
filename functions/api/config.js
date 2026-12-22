import { BOOKING, STYLIST } from "../_lib/config.js";
import { json, nowLocal, listServices, publicService } from "../_lib/util.js";
import { mailEnabled } from "../_lib/mail.js";
import { getSettings } from "../_lib/settings.js";

// Public info used by the site (contact, hours and closed dates are the values changed in the admin page)
export async function onRequestGet({ env }) {
  const [services, s] = await Promise.all([listServices(env.DB), getSettings(env.DB)]);
  return json({
    salon: s.salon,
    hours: s.hours,
    holidays: s.holidays,
    booking: BOOKING,
    stylist: STYLIST,
    services: services.map(publicService),
    emailEnabled: mailEnabled(env),
    today: nowLocal().date,
  });
}
