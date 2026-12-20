import { renderPage } from "./_lib/rewrite.js";

// GET /manage — 고객 예약 확인·취소 (관리자에서 바꾼 매장 정보 반영)
export const onRequestGet = (context) => renderPage(context);
