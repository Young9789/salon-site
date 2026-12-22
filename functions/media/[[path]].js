// GET /media/<key> — serve images uploaded by the admin from R2
// File keys are newly generated on every upload, so long browser/CDN caching is safe
export async function onRequestGet({ request, env, params }) {
  const key = (Array.isArray(params.path) ? params.path : [params.path]).join("/");
  if (!/^site\/[a-z0-9-]+\.(jpg|png|webp)$/.test(key) || !env.MEDIA) return new Response("Not found", { status: 404 });

  const obj = await env.MEDIA.get(key, { onlyIf: request.headers });
  if (!obj) return new Response("Not found", { status: 404 });

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("etag", obj.httpEtag);
  headers.set("cache-control", "public, max-age=31536000, immutable");
  headers.set("x-content-type-options", "nosniff");
  // if an onlyIf condition (If-None-Match etc.) matched and there's no body, 304
  if (!("body" in obj) || !obj.body) return new Response(null, { status: 304, headers });
  return new Response(obj.body, { headers });
}
