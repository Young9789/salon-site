import { renderPage } from "./_lib/rewrite.js";

// GET /privacy — Privacy Policy (reflects images and salon details changed in the admin page)
export const onRequestGet = (context) => renderPage(context);
