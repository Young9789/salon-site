// When serving public pages, insert the images, contact info, hours, intro text and reviews changed in the admin page into the HTML up front
// → no flash of default content being swapped out, and search engines see the updated content
import { loadSiteImages } from "./media.js";
import { getSettings, hourRuns } from "./settings.js";

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const cssUrl = (src) => `url('${String(src).replace(/['\\()\s]/g, "")}')`;

// Size adjustments that were applied to some default brand logos because of their shape
const BRAND_CLASS = { "/images/brands/3.png": "brand-tall", "/images/brands/5.png": "brand-small" };

const lookbookHtml = (items) =>
  items
    .map(
      (it, i) =>
        `<button type="button" class="lux-shot g${(i % 4) + 1}" data-index="${i}" aria-label="View photo ${i + 1} of ${items.length}${it.alt ? `: ${esc(it.alt)}` : ""}">` +
        `<img src="${esc(it.src)}" alt="${esc(it.alt)}"${it.width ? ` width="${it.width}" height="${it.height}"` : ""} loading="lazy" /></button>`
    )
    .join("");

// line breaks become <br>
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

// Footer hours: "Monday - Saturday / 09:00 AM - 06:00 PM", "Sunday Closed"
const hoursHtml = (hours) =>
  hourRuns(hours)
    .map((r) => (r.closed ? `<p>${r.label} Closed</p>` : `<p>${r.label}<br />${r.open} - ${r.close}</p>`))
    .join("");

// About hours box: if all open days have the same hours, a large time + weekdays; otherwise a per-day list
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
  // On a conditional request (304) we couldn't send HTML with the updated images, so always fetch the original fresh
  const plain = new Request(request.url, { method: "GET", headers: { accept: request.headers.get("accept") || "text/html" } });
  const res = await next(plain);
  if (!res.ok || !String(res.headers.get("content-type") || "").includes("text/html")) return res;

  let data, settings;
  try {
    [data, settings] = await Promise.all([loadSiteImages(env.DB), getSettings(env.DB)]);
  } catch (err) {
    console.log(`[rewrite] could not load site data: ${err}`);
    return res; // even if the DB has a problem, show the page with default content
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
        else el.remove(); // hide social buttons that have no URL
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
