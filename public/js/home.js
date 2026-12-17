import { loadConfig, fillSalon, usd, esc, time12 } from "./common.js";

// 다이얼로그를 애니메이션과 함께 닫기 (Esc 키 포함)
const closeAnimated = (dlg) => {
  if (!dlg.open || dlg.classList.contains("closing")) return;
  dlg.classList.add("closing");
  const done = () => { dlg.classList.remove("closing"); dlg.close(); };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return done();
  dlg.addEventListener("animationend", function onEnd(e) {
    if (e.target !== dlg) return; // 배경 애니메이션이 끝날 때만
    dlg.removeEventListener("animationend", onEnd);
    done();
  });
  setTimeout(() => dlg.open && dlg.classList.contains("closing") && done(), 800); // 안전장치
};
const animateCancel = (dlg) => dlg.addEventListener("cancel", (e) => { e.preventDefault(); closeAnimated(dlg); });

// 영상: 재생 버튼을 누르면 전체 화면 창에서 Vimeo 재생 (그 전에는 외부 요청 없음)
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
  videoFrame.innerHTML = ""; // 닫으면 영상 정지
  document.body.classList.remove("lb-open");
  document.getElementById("play-video").focus();
});

// ── 룩북: 스크롤 등장 애니메이션 ──
const shots = [...document.querySelectorAll(".lux-shot")];
// (사진 자체는 clip-path로 완전히 가려져 있어 감지가 안 되므로, 갤러리 영역을 감지)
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

// ── 룩북: 라이트박스(스와이프 슬라이더) ──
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
// 사진 바깥(어두운 배경)을 누르면 닫기
track.addEventListener("click", (e) => { if (e.target.classList.contains("lb-slide")) closeAnimated(lb); });

const cfg = await loadConfig();
fillSalon(cfg.salon);

// 카테고리별 머리글·아이콘 (기존 사이트와 동일). 새 카테고리는 기본값 사용.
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

// 영업시간: 같은 시간대의 연속된 요일을 묶어 표시 (예: Monday - Saturday)
const LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const order = [1, 2, 3, 4, 5, 6, 0];
const key = (i) => (cfg.hours[i] ? `${cfg.hours[i].open}-${cfg.hours[i].close}` : "closed");
const runs = [];
order.forEach((i) => {
  const last = runs[runs.length - 1];
  if (last && last.key === key(i)) last.days.push(i);
  else runs.push({ key: key(i), days: [i] });
});
const t12 = (t) => time12(t).replace(/^(\d):/, "0$1:");
document.getElementById("hours").innerHTML = runs
  .map(({ days }) => {
    const label = days.length > 1 ? `${LONG[days[0]]} - ${LONG[days.at(-1)]}` : LONG[days[0]];
    const h = cfg.hours[days[0]];
    return h ? `<p>${label}<br />${t12(h.open)} - ${t12(h.close)}</p>` : `<p>${label} Closed</p>`;
  })
  .join("");
