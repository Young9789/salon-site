import { json } from "../../_lib/util.js";

// GET /api/admin/session — 미들웨어를 통과했다면 로그인 상태
export const onRequestGet = () => json({ ok: true });
