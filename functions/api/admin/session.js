import { json } from "../../_lib/util.js";

// GET /api/admin/session — if the middleware let us through, we're logged in
export const onRequestGet = () => json({ ok: true });
