import { loadConfig, fillSalon, usd, esc, time12, DAY_NAMES_LONG } from "./common.js";

const cfg = await loadConfig();
fillSalon(cfg.salon);

// 시술 메뉴 (카테고리별)
const groups = {};
cfg.services.forEach((s) => (groups[s.category] ||= []).push(s));
const menu = document.getElementById("menu-list");
menu.innerHTML = Object.entries(groups)
  .map(
    ([cat, items]) => `
    <div class="menu-group">
      <h3>${esc(cat)}</h3>
      ${items
        .map(
          (s) => `
        <div class="menu-item">
          <span class="name">${esc(s.name)}</span>
          <span class="dots"></span>
          <span class="price">${usd(s.price)}</span>
        </div>`
        )
        .join("")}
    </div>`
  )
  .join("");
menu.removeAttribute("aria-busy");

// 영업시간 (월요일부터 표시)
document.getElementById("hours").innerHTML = [1, 2, 3, 4, 5, 6, 0]
  .map((i) => {
    const h = cfg.hours[i];
    return `<tr><td>${DAY_NAMES_LONG[i]}</td><td class="${h ? "" : "closed"}">${h ? `${time12(h.open)} – ${time12(h.close)}` : "Closed"}</td></tr>`;
  })
  .join("");
