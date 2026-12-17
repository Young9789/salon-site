import { renderPage } from "./_lib/rewrite.js";

// GET /privacy — 개인정보처리방침 (관리자에서 바꾼 이미지·매장 정보 반영)
export const onRequestGet = (context) => renderPage(context);
