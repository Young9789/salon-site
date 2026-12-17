import { BOOKING, STYLIST } from "../_lib/config.js";
import { json, nowLocal, listServices, publicService } from "../_lib/util.js";
import { mailEnabled } from "../_lib/mail.js";
import { getSettings } from "../_lib/settings.js";

// 사이트 화면에서 쓰는 공개 정보 (연락처·영업시간·휴무일은 관리자에서 바꾼 값)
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
