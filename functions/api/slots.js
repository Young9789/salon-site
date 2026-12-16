import { json, toHHMM, getService, availableStarts } from "../_lib/util.js";

// GET /api/slots?date=2026-12-21&service=womens-cut
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const date = url.searchParams.get("date") || "";
  const service = await getService(env.DB, url.searchParams.get("service"));
  if (!service || !service.active) return json({ error: "Please choose a service." }, 400);
  if (!service.duration) return json({ error: "Please call us to book this service." }, 400);

  const starts = await availableStarts(env.DB, date, service.duration);
  return json({ date, slots: starts.map((t) => ({ time: toHHMM(t) })) });
}
