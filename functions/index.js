import { renderPage } from "./_lib/rewrite.js";

// GET / — home page (reflects images and salon details changed in the admin page)
export const onRequestGet = (context) => renderPage(context);
