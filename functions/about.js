import { renderPage } from "./_lib/rewrite.js";

// GET /about — About page (reflects images and salon details changed in the admin page)
export const onRequestGet = (context) => renderPage(context);
