// 공개 페이지를 내보낼 때 관리자에서 바꾼 이미지·연락처·영업시간·소개글·후기를 HTML에 미리 끼워 넣음
// → 기본 값이 잠깐 보였다 바뀌는 깜빡임이 없고, 검색엔진도 바뀐 내용을 봄
import { loadSiteImages } from "./media.js";
import { getSettings, hourRuns } from "./settings.js";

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

// 줄바꿈은 <br>로
const textHtml = (s) => esc(s).replace(/\n/g, "<br />");
const telHref = (phone) => `tel:+1${String(phone).replace(/\D/g, "").slice(-10)}`;

const reviewsHtml = (items) =>
  items
    .map(
      (r) =>
        `<figure><blockquote>${textHtml(r.text)}</blockquote><figcaption>${esc(r.name)}</figcaption>` +
        `<span class="lux-stars" aria-label="5 out of 5 stars">★★★★★</span></figure>`
    )
    .join("");

// 푸터 영업시간: "Monday - Saturday / 09:00 AM - 06:00 PM", "Sunday Closed"
const hoursHtml = (hours) =>
  hourRuns(hours)
    .map((r) => (r.closed ? `<p>${r.label} Closed</p>` : `<p>${r.label}<br />${r.open} - ${r.close}</p>`))
    .join("");

// About 영업시간 박스: 여는 날 시간이 모두 같으면 큰 시간 + 요일, 다르면 요일별 목록
function hoursBoxHtml(hours) {
  const runs = hourRuns(hours);
  const open = runs.filter((r) => !r.closed);
  const same = open.every((r) => r.open === open[0].open && r.close === open[0].close);
  if (open.length && same) {
    const [ot, op] = open[0].open.split(" ");
    const [ct, cp] = open[0].close.split(" ");
    const days = runs.map((r) => (r.closed ? `${r.label} - Closed` : r.label)).join("<br />");
    return `<p class="lux-open-time"><b>${ot.replace(/^0/, "")}</b><small>${op}</small><span>-</span><b>${ct}</b><small>${cp}</small></p><p class="lux-open-days">${days}</p>`;
  }
  return `<p class="lux-open-days lux-open-list">${runs.map((r) => (r.closed ? `${r.label} - Closed` : `${r.label}: ${r.open} - ${r.close}`)).join("<br />")}</p>`;
}

const brandsHtml = (items) =>
  items
    .map(
      (it) =>
        `<img${BRAND_CLASS[it.src] ? ` class="${BRAND_CLASS[it.src]}"` : ""} src="${esc(it.src)}" alt="${esc(it.alt)}"${it.width ? ` width="${it.width}" height="${it.height}"` : ""} loading="lazy" />`
    )
    .join("");

export async function renderPage({ request, env, next }) {
  // 조건부 요청(304)을 받으면 이미지가 바뀐 HTML을 못 보내므로 항상 원본을 새로 받음
  const plain = new Request(request.url, { method: "GET", headers: { accept: request.headers.get("accept") || "text/html" } });
  const res = await next(plain);
  if (!res.ok || !String(res.headers.get("content-type") || "").includes("text/html")) return res;

  let data, settings;
  try {
    [data, settings] = await Promise.all([loadSiteImages(env.DB), getSettings(env.DB)]);
  } catch (err) {
    console.log(`[rewrite] could not load site data: ${err}`);
    return res; // DB 문제가 있어도 기본 내용으로 페이지는 보여줌
  }
  const { slots } = data;
  const lists = { ...data.lists, reviews: settings.reviews };
  const salon = settings.salon;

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
    .on("[data-text]", {
      element(el) {
        const v = settings.content[el.getAttribute("data-text")];
        if (v) el.setInnerContent(textHtml(v), { html: true });
      },
    })
    .on("[data-salon]", {
      element(el) {
        const v = salon[el.getAttribute("data-salon")];
        if (!v) return;
        el.setInnerContent(v);
        if (el.hasAttribute("data-tel")) el.setAttribute("href", telHref(v));
        if (el.hasAttribute("data-mailto")) el.setAttribute("href", `mailto:${v}`);
      },
    })
    .on("[data-salon-href]", {
      element(el) {
        const v = salon[el.getAttribute("data-salon-href")];
        if (v) el.setAttribute("href", v);
        else el.remove(); // 주소가 없는 SNS 버튼은 숨김
      },
    })
    .on("[data-hours]", {
      element(el) {
        el.setInnerContent(hoursHtml(settings.hours), { html: true });
      },
    })
    .on("[data-hours-box]", {
      element(el) {
        el.setInnerContent(hoursBoxHtml(settings.hours), { html: true });
      },
    })
    .on('[data-list="reviews"]', {
      element(el) {
        el.setInnerContent(reviewsHtml(settings.reviews), { html: true });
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
