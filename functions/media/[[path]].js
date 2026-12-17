// GET /media/<key> — 관리자가 올린 이미지를 R2에서 꺼내 보여줌
// 파일 키는 올릴 때마다 새로 만들어지므로 브라우저·CDN에 오래 캐시해도 안전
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
  // onlyIf 조건(If-None-Match 등)에 맞아 본문이 없으면 304
  if (!("body" in obj) || !obj.body) return new Response(null, { status: 304, headers });
  return new Response(obj.body, { headers });
}
