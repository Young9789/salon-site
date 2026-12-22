import { renderPage } from "./_lib/rewrite.js";

// GET /manage — client manage/cancel booking (reflects salon details changed in the admin page)
export const onRequestGet = (context) => renderPage(context);
