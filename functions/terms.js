import { renderPage } from "./_lib/rewrite.js";

// GET /terms — 이용약관 (관리자에서 바꾼 이미지·매장 정보 반영)
export const onRequestGet = (context) => renderPage(context);
