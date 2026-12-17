import { renderWithImages } from "./_lib/rewrite.js";

// GET / — 메인 페이지 (관리자에서 바꾼 이미지 반영)
export const onRequestGet = (context) => renderWithImages(context);
