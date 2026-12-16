import { SALON, HOURS, HOLIDAYS, BOOKING, STYLIST } from "../_lib/config.js";
import { json, nowLocal, listServices, publicService } from "../_lib/util.js";
import { mailEnabled } from "../_lib/mail.js";

// 사이트 화면에서 쓰는 공개 정보
export async function onRequestGet({ env }) {
  const services = (await listServices(env.DB)).map(publicService);
  return json({ salon: SALON, hours: HOURS, holidays: HOLIDAYS, booking: BOOKING, stylist: STYLIST, services, emailEnabled: mailEnabled(env), today: nowLocal().date });
}
