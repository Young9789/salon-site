// Definitions and shared handling for the website images that can be replaced in the admin page

// Single-image spots. kind: img = <img data-slot>, bg = background image (data-slot-bg)
export const SLOTS = {
  "home.hero":        { page: "Home",  label: "Hero (top banner)",            kind: "img", src: "/images/home/hero.jpg",        w: 1456, h: 816 },
  "home.destination": { page: "Home",  label: "Your style destination",       kind: "img", src: "/images/home/destination.jpg", w: 800,  h: 1600 },
  "home.video":       { page: "Home",  label: "Video cover",                  kind: "img", src: "/images/home/video-bg.jpg",    w: 1800, h: 900 },
  "home.book":        { page: "Home",  label: "Book appointment photo",       kind: "img", src: "/images/home/book.jpg",        w: 1200, h: 750 },
  "home.cta":         { page: "Home",  label: "Bottom banner background",     kind: "bg",  src: "/images/home/cta-bg.jpg",      w: 1920, h: 1200 },
  "about.banner":     { page: "About", label: "About Us banner",              kind: "bg",  src: "/images/about/banner.jpg",     w: 1920, h: 1280 },
  "about.welcome1":   { page: "About", label: "Welcome photo (left)",         kind: "img", src: "/images/about/welcome-1.jpg",  w: 750,  h: 1125 },
  "about.welcome2":   { page: "About", label: "Welcome photo (right)",        kind: "img", src: "/images/about/welcome-2.jpg",  w: 750,  h: 1124 },
  "about.strands":    { page: "About", label: "Strands of Perfection background", kind: "bg", src: "/images/about/strands.jpg", w: 1920, h: 1200 },
  "about.hours":      { page: "About", label: "Opening hours background",     kind: "bg",  src: "/images/about/hours-bg.jpg",   w: 1920, h: 800 },
};
// Multi-image lists
export const LISTS = {
  lookbook: { label: "Lookbook", max: 24 },
  brands: { label: "Brand logos", max: 12 },
};
export const isSlot = (s) => Object.hasOwn(SLOTS, s);
export const isList = (s) => Object.hasOwn(LISTS, s);

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // limit for the file as uploaded after being shrunk in the browser
export const MAX_DIMENSION = 6000;
export const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

// Detect the real format from the start of the file (magic number) — the extension and Content-Type are not trusted
export function sniffType(bytes) {
  const b = bytes;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return "image/png";
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "image/webp";
  return null;
}
const ascii = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n));

// Read width and height (also filters out broken files)
export function imageSize(b, type) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  try {
    if (type === "image/png") {
      if (ascii(b, 12, 4) !== "IHDR") return null;
      return { width: dv.getUint32(16), height: dv.getUint32(20) };
    }
    if (type === "image/webp") {
      const chunk = ascii(b, 12, 4);
      if (chunk === "VP8 ") return { width: dv.getUint16(26, true) & 0x3fff, height: dv.getUint16(28, true) & 0x3fff };
      if (chunk === "VP8L") {
        const bits = dv.getUint32(21, true);
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
      }
      if (chunk === "VP8X") {
        const u24 = (o) => b[o] | (b[o + 1] << 8) | (b[o + 2] << 16);
        return { width: u24(24) + 1, height: u24(27) + 1 };
      }
      return null;
    }
    if (type === "image/jpeg") {
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 0xff) { i++; continue; }
        const marker = b[i + 1];
        if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
        const len = dv.getUint16(i + 2);
        // SOF0–SOF15 (excluding DHT, JPG, DAC)
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return { width: dv.getUint16(i + 7), height: dv.getUint16(i + 5) };
        }
        i += 2 + len;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export const randomKey = (ext) => {
  const r = crypto.getRandomValues(new Uint8Array(12));
  return `site/${Date.now().toString(36)}-${[...r].map((x) => x.toString(16).padStart(2, "0")).join("")}.${ext}`;
};
export const mediaUrl = (key) => `/media/${key}`;

// Current images for public pages { slots: {slot: row}, lists: {lookbook: [rows], brands: [rows]} }
export async function loadSiteImages(db) {
  const { results } = await db.prepare("SELECT id, slot, src, alt, width, height, sort FROM site_images ORDER BY slot, sort, id").all();
  const slots = {};
  const lists = { lookbook: [], brands: [] };
  for (const r of results) {
    if (isList(r.slot)) lists[r.slot].push(r);
    else if (isSlot(r.slot)) slots[r.slot] = r;
  }
  return { slots, lists };
}

// Delete an R2 file (failure doesn't affect the site)
export async function removeObject(env, key) {
  if (!key || !env.MEDIA) return;
  try {
    await env.MEDIA.delete(key);
  } catch (err) {
    console.log(`[media] delete ${key} failed: ${err}`);
  }
}
