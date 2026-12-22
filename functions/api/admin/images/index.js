import { json } from "../../../_lib/util.js";
import {
  SLOTS, LISTS, isSlot, isList, TYPES, MAX_UPLOAD_BYTES, MAX_DIMENSION,
  sniffType, imageSize, randomKey, mediaUrl, removeObject,
} from "../../../_lib/media.js";

// GET /api/admin/images — current image for each spot, plus the lookbook and brand lists
export async function onRequestGet({ env }) {
  const { results } = await env.DB.prepare("SELECT * FROM site_images ORDER BY slot, sort, id").all();
  const slots = Object.entries(SLOTS).map(([slot, d]) => {
    const row = results.find((r) => r.slot === slot);
    return { slot, page: d.page, label: d.label, kind: d.kind, defaultSrc: d.src, current: row ? pick(row) : null };
  });
  const lists = Object.fromEntries(
    Object.entries(LISTS).map(([name, d]) => [name, { label: d.label, max: d.max, items: results.filter((r) => r.slot === name).map(pick) }])
  );
  return json({ slots, lists, maxBytes: MAX_UPLOAD_BYTES, storage: !!env.MEDIA });
}
const pick = ({ id, slot, src, alt, width, height, sort, r2_key }) => ({ id, slot, src, alt, width, height, sort, uploaded: !!r2_key });

// POST /api/admin/images?slot=home.hero&alt=...&replace=<id>
// Body: the raw image file (Content-Type: image/jpeg | image/png | image/webp)
export async function onRequestPost({ request, env }) {
  if (!env.MEDIA) return json({ error: "Image storage isn't set up yet." }, 503);
  const url = new URL(request.url);
  const slot = url.searchParams.get("slot") || "";
  const alt = (url.searchParams.get("alt") || "").trim().slice(0, 150);
  const replaceId = url.searchParams.get("replace");
  if (!isSlot(slot) && !isList(slot)) return json({ error: "Unknown image spot." }, 400);

  // Check format and size (verified again on the server)
  const declared = String(request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!TYPES[declared]) return json({ error: "Only JPG, PNG or WebP images are allowed." }, 415);
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_UPLOAD_BYTES) return json({ error: tooBig() }, 413);
  const buf = new Uint8Array(await request.arrayBuffer());
  if (!buf.length) return json({ error: "The file is empty." }, 400);
  if (buf.length > MAX_UPLOAD_BYTES) return json({ error: tooBig() }, 413);
  const type = sniffType(buf);
  if (!type) return json({ error: "That file isn't a JPG, PNG or WebP image." }, 415);
  if (type !== declared) return json({ error: "The file type doesn't match its contents." }, 415);
  const size = imageSize(buf, type);
  if (!size || !size.width || !size.height) return json({ error: "The image file looks damaged. Please try another file." }, 422);
  if (size.width > MAX_DIMENSION || size.height > MAX_DIMENSION) return json({ error: `Images can be at most ${MAX_DIMENSION}px on each side.` }, 422);

  // List size limit / check the spot being replaced
  let target = null;
  if (replaceId) {
    target = await env.DB.prepare("SELECT * FROM site_images WHERE id = ? AND slot = ?").bind(replaceId, slot).first();
    if (!target) return json({ error: "That image no longer exists. Please refresh." }, 404);
  } else if (isSlot(slot)) {
    target = await env.DB.prepare("SELECT * FROM site_images WHERE slot = ?").bind(slot).first();
  } else {
    const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM site_images WHERE slot = ?").bind(slot).first();
    if (n >= LISTS[slot].max) return json({ error: `You can have up to ${LISTS[slot].max} images here. Delete one first.` }, 409);
  }

  const key = randomKey(TYPES[type]);
  await env.MEDIA.put(key, buf, { httpMetadata: { contentType: type } });
  const src = mediaUrl(key);

  try {
    if (target) {
      await env.DB.prepare("UPDATE site_images SET src = ?, r2_key = ?, alt = ?, width = ?, height = ? WHERE id = ?")
        .bind(src, key, alt || target.alt, size.width, size.height, target.id).run();
      await removeObject(env, target.r2_key);
      return json({ ok: true, id: target.id, src });
    }
    const res = await env.DB.prepare(
      `INSERT INTO site_images (slot, src, r2_key, alt, width, height, sort)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, (SELECT COALESCE(MAX(sort), 0) + 1 FROM site_images WHERE slot = ?1))`
    ).bind(slot, src, key, alt, size.width, size.height).run();
    return json({ ok: true, id: res.meta.last_row_id, src }, 201);
  } catch (err) {
    await removeObject(env, key); // if saving to the DB fails, also clean up the uploaded file
    throw err;
  }
}
const tooBig = () => `The image is too large (max ${MAX_UPLOAD_BYTES / 1024 / 1024} MB).`;
