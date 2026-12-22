import { loadConfig, fillSalon, usd, esc, hoursHtml } from "./common.js";

// Close a dialog with an animation (including the Esc key)
const closeAnimated = (dlg) => {
  if (!dlg.open || dlg.classList.contains("closing")) return;
  dlg.classList.add("closing");
  const done = () => { dlg.classList.remove("closing"); dlg.close(); };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return done();
  dlg.addEventListener("animationend", function onEnd(e) {
    if (e.target !== dlg) return; // only when the backdrop animation ends
    dlg.removeEventListener("animationend", onEnd);
    done();
  });
  setTimeout(() => dlg.open && dlg.classList.contains("closing") && done(), 800); // fallback
};
const animateCancel = (dlg) => dlg.addEventListener("cancel", (e) => { e.preventDefault(); closeAnimated(dlg); });

// Video: the play button opens Vimeo in a fullscreen dialog (no external requests before that)
const videoLb = document.getElementById("video-lb");
const videoFrame = document.getElementById("video-frame");
document.getElementById("play-video")?.addEventListener("click", () => {
  videoFrame.innerHTML =
    `<iframe src="https://player.vimeo.com/video/437329908?dnt=1&amp;autoplay=1&amp;title=0&amp;byline=0&amp;portrait=0" title="Posh Salon video" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>`;
  videoLb.showModal();
  document.body.classList.add("lb-open");
});
document.getElementById("video-close").addEventListener("click", () => closeAnimated(videoLb));
animateCancel(videoLb);
videoLb.addEventListener("click", (e) => { if (e.target === videoLb) closeAnimated(videoLb); });
videoLb.addEventListener("close", () => {
  videoFrame.innerHTML = ""; // closing stops the video
  document.body.classList.remove("lb-open");
  document.getElementById("play-video").focus();
});

// ── Lookbook: scroll-in animation ──
const shots = [...document.querySelectorAll(".lux-shot")];
// (the photos themselves are fully hidden by clip-path and can't be detected, so observe the gallery area)
const grid = document.getElementById("lookbook-grid");
if ("IntersectionObserver" in window && grid) {
  document.documentElement.classList.add("js-reveal");
  shots.forEach((el, i) => el.style.setProperty("--i", i));
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      shots.forEach((el) => el.classList.add("in"));
      io.disconnect();
    },
    { threshold: 0.15 }
  );
  io.observe(grid);
}

// ── Lookbook: lightbox (swipe slider) ──
const lb = document.getElementById("lightbox");
const track = document.getElementById("lb-track");
const photos = shots.map((b) => b.querySelector("img"));
track.innerHTML = photos
  .map((img) => `<div class="lb-slide"><img src="${img.getAttribute("src")}" alt="${img.alt}" loading="lazy" /></div>`)
  .join("");
let current = 0;
const go = (i, smooth = true) => {
  current = Math.max(0, Math.min(photos.length - 1, i));
  track.scrollTo({ left: current * track.clientWidth, behavior: smooth ? "smooth" : "instant" });
  update();
};
const update = () => {
  document.getElementById("lb-count").textContent = `${current + 1} / ${photos.length}`;
  document.getElementById("lb-prev").disabled = current === 0;
  document.getElementById("lb-next").disabled = current === photos.length - 1;
};
track.addEventListener("scroll", () => {
  const i = Math.round(track.scrollLeft / track.clientWidth);
  if (i !== current) { current = i; update(); }
}, { passive: true });
shots.forEach((b, i) => b.addEventListener("click", () => {
  lb.showModal();
  document.body.classList.add("lb-open");
  requestAnimationFrame(() => go(i, false));
}));
document.getElementById("lb-prev").addEventListener("click", () => go(current - 1));
document.getElementById("lb-next").addEventListener("click", () => go(current + 1));
document.getElementById("lb-close").addEventListener("click", () => closeAnimated(lb));
animateCancel(lb);
lb.addEventListener("close", () => {
  document.body.classList.remove("lb-open");
  shots[current]?.focus();
});
lb.addEventListener("keydown", (e) => {
  if (e.key === "ArrowRight") { e.preventDefault(); go(current + 1); }
  if (e.key === "ArrowLeft") { e.preventDefault(); go(current - 1); }
});
// Clicking outside the photo (dark background) closes it
track.addEventListener("click", (e) => { if (e.target.classList.contains("lb-slide")) closeAnimated(lb); });

const cfg = await loadConfig();
fillSalon(cfg.salon);

// Per-category headings and icons (same as the original site). New categories use the default.
const CAT_STYLE = {
  "Cut": { eyebrow: "Cutting", title: "Hair Cutting", icon: "icon-cut.png" },
  "Perm": { eyebrow: "Styling", title: "Hair Perm", icon: "icon-pins.png" },
  "Color": { eyebrow: "Coloring", title: "Hair Color", icon: "icon-pins.png" },
  "Styling": { eyebrow: "Styling", title: "Styling", icon: "icon-pins.png" },
  "Makeup & Hair": { eyebrow: "Styling", title: "Makeup / Hair Style", icon: "icon-pins.png" },
  "Treatment": { eyebrow: "Caring", title: "Hair Treatment", icon: "icon-cream.png" },
};

const groups = {};
cfg.services.forEach((s) => (groups[s.category] ||= []).push(s));
const menu = document.getElementById("menu-list");
menu.innerHTML = Object.entries(groups)
  .map(([cat, items]) => {
    const st = CAT_STYLE[cat] || { eyebrow: "", title: cat, icon: "icon-pins.png" };
    return `
    <div class="lux-cat">
      <div class="lux-cat-head">
        <img src="/images/home/${st.icon}" alt="" loading="lazy" />
        <div>${st.eyebrow ? `<p class="lux-eyebrow">${esc(st.eyebrow)}</p>` : ""}<h3>${esc(st.title)}</h3></div>
      </div>
      <div class="lux-items">
        ${[items.slice(0, Math.ceil(items.length / 2)), items.slice(Math.ceil(items.length / 2))]
          .map((col) => `<div class="lux-col">${col.map((s) => `<div class="lux-item"><span class="n">${esc(s.name)}</span><span class="d"></span><span class="p">${usd(s.price)}</span></div>`).join("")}</div>`)
          .join("")}
      </div>
    </div>`;
  })
  .join("");
menu.removeAttribute("aria-busy");

// Hours (already inserted by the server, but adjusted once more in case the values changed after the page opened)
document.getElementById("hours").innerHTML = hoursHtml(cfg.hours);
