import { json, toHHMM, findService, findDesigner, availableSlots } from "../_lib/util.js";

// GET /api/slots?date=2026-12-20&service=cut-w&designer=any
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const date = url.searchParams.get("date") || "";
  const service = findService(url.searchParams.get("service"));
  const designer = url.searchParams.get("designer") || "any";
  if (!service) return json({ error: "시술을 선택해 주세요." }, 400);
  if (designer !== "any" && !findDesigner(designer)) return json({ error: "디자이너 정보가 올바르지 않습니다." }, 400);

  const slots = await availableSlots(env.DB, date, service, designer);
  return json({ date, slots: slots.map((s) => ({ time: toHHMM(s.start), designers: s.designers })) });
}
