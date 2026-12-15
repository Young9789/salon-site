import { SALON, HOURS, HOLIDAYS, BOOKING, SERVICES, DESIGNERS } from "../_lib/config.js";
import { json, nowLocal } from "../_lib/util.js";

// 사이트 화면에서 쓰는 공개 정보
export const onRequestGet = () =>
  json({ salon: SALON, hours: HOURS, holidays: HOLIDAYS, booking: BOOKING, services: SERVICES, designers: DESIGNERS, today: nowLocal().date });
