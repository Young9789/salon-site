import { loadConfig, fillSalon, usd, esc, time12, DAY_NAMES_LONG } from "./common.js";

const cfg = await loadConfig();
fillSalon(cfg.salon);

// 시술 메뉴
const groups = {};
cfg.services.forEach((s) => (groups[s.category] ||= []).push(s));
document.getElementById("menu-list").innerHTML = Object.entries(groups)
  .map(
    ([cat, items]) => `
    <div class="menu-group">
      <h3>${esc(cat)}</h3>
      ${items
        .map(
          (s) => `
        <div class="menu-item">
          <span class="name">${esc(s.name)}${s.desc ? `<span class="desc">${esc(s.desc)}</span>` : ""}</span>
          <span class="dots"></span>
          <span class="price">${usd(s.price)}${s.from ? "+" : ""}</span>
        </div>`
        )
        .join("")}
    </div>`
  )
  .join("");

// 디자이너
document.getElementById("designer-list").innerHTML = cfg.designers
  .map(
    (d) => `
    <div class="designer">
      <div class="photo" data-label="${esc(d.name)} — photo"></div>
      <h3>${esc(d.name)}<span>${esc(d.role)}</span></h3>
      <p>${esc(d.bio)}</p>
    </div>`
  )
  .join("");

// 영업시간 (월요일부터 표시)
document.getElementById("hours").innerHTML = [1, 2, 3, 4, 5, 6, 0]
  .map((i) => {
    const h = cfg.hours[i];
    return `<tr><td>${DAY_NAMES_LONG[i]}</td><td class="${h ? "" : "closed"}">${h ? `${time12(h.open)} – ${time12(h.close)}` : "Closed"}</td></tr>`;
  })
  .join("");
