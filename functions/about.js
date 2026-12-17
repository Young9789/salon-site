import { renderWithImages } from "./_lib/rewrite.js";

// GET /about — About 페이지 (관리자에서 바꾼 이미지 반영)
export const onRequestGet = (context) => renderWithImages(context);
