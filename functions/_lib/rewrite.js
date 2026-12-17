// 공개 페이지(메인·About)를 내보낼 때 관리자에서 바꾼 이미지를 HTML에 미리 끼워 넣음
// → 기본 이미지가 잠깐 보였다 바뀌는 깜빡임이 없고, 검색엔진도 바뀐 이미지를 봄
import { loadSiteImages } from "./media.js";

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const cssUrl = (src) => `url('${String(src).replace(/['\\()\s]/g, "")}')`;

// 기본 브랜드 로고 중 모양 때문에 크기를 보정하던 것
const BRAND_CLASS = { "/images/brands/3.png": "brand-tall", "/images/brands/5.png": "brand-small" };

const lookbookHtml = (items) =>
  items
    .map(
      (it, i) =>
        `<button type="button" class="lux-shot g${(i % 4) + 1}" data-index="${i}" aria-label="View photo ${i + 1} of ${items.length}${it.alt ? `: ${esc(it.alt)}` : ""}">` +
        `<img src="${esc(it.src)}" alt="${esc(it.alt)}"${it.width ? ` width="${it.width}" height="${it.height}"` : ""} loading="lazy" /></button>`
    )
    .join("");

const brandsHtml = (items) =>
  items
    .map(
      (it) =>
        `<img${BRAND_CLASS[it.src] ? ` class="${BRAND_CLASS[it.src]}"` : ""} src="${esc(it.src)}" alt="${esc(it.alt)}"${it.width ? ` width="${it.width}" height="${it.height}"` : ""} loading="lazy" />`
    )
    .join("");

export async function renderWithImages({ request, env, next }) {
  // 조건부 요청(304)을 받으면 이미지가 바뀐 HTML을 못 보내므로 항상 원본을 새로 받음
  const plain = new Request(request.url, { method: "GET", headers: { accept: request.headers.get("accept") || "text/html" } });
  const res = await next(plain);
  if (!res.ok || !String(res.headers.get("content-type") || "").includes("text/html")) return res;

  let data;
  try {
    data = await loadSiteImages(env.DB);
  } catch (err) {
    console.log(`[rewrite] could not load images: ${err}`);
    return res; // DB 문제가 있어도 기본 이미지로 페이지는 보여줌
  }
  const { slots, lists } = data;

  const rewriter = new HTMLRewriter()
    .on("img[data-slot]", {
      element(el) {
        const row = slots[el.getAttribute("data-slot")];
        if (!row) return;
        el.setAttribute("src", row.src);
        el.removeAttribute("srcset");
        if (row.width && row.height) {
          el.setAttribute("width", String(row.width));
          el.setAttribute("height", String(row.height));
        }
      },
    })
    .on("[data-slot-bg]", {
      element(el) {
        const row = slots[el.getAttribute("data-slot-bg")];
        if (row) el.setAttribute("style", `background-image:${cssUrl(row.src)}`);
      },
    })
    .on('meta[property="og:image"]', {
      element(el) {
        if (slots["home.hero"]) el.setAttribute("content", slots["home.hero"].src);
      },
    })
    .on('[data-list="lookbook"]', {
      element(el) {
        el.setInnerContent(lookbookHtml(lists.lookbook), { html: true });
      },
    })
    .on('[data-list="brands"]', {
      element(el) {
        el.setAttribute("style", `--cols:${Math.max(1, Math.min(lists.brands.length, 6))}`);
        el.setInnerContent(brandsHtml(lists.brands), { html: true });
      },
    })
    .on("[data-hide-empty]", {
      element(el) {
        if (!lists[el.getAttribute("data-hide-empty")]?.length) el.remove();
      },
    });

  const out = rewriter.transform(res);
  const headers = new Headers(out.headers);
  headers.delete("etag");
  headers.delete("last-modified");
  headers.set("cache-control", "public, max-age=0, must-revalidate");
  return new Response(out.body, { status: out.status, headers });
}
