// About: client review slider — shows 3 at a time (1 on mobile); swipe or use arrows/dots for the rest
const track = document.querySelector(".lux-quote-grid");
const nav = document.getElementById("quote-nav");
if (track && nav) {
  const cards = () => [...track.children];
  const dots = document.getElementById("quote-dots");
  const prev = document.getElementById("quote-prev");
  const next = document.getElementById("quote-next");
  const step = () => cards()[0]?.getBoundingClientRect().width || track.clientWidth;
  const perView = () => Math.max(1, Math.round(track.clientWidth / step()));
  const positions = () => Math.max(1, cards().length - perView() + 1);
  const current = () => Math.min(positions() - 1, Math.round(track.scrollLeft / step()));
  const go = (i) => track.scrollTo({ left: Math.max(0, Math.min(positions() - 1, i)) * step() });

  function build() {
    const n = positions();
    nav.hidden = n <= 1; // hide the controls if everything fits on one screen
    dots.innerHTML = Array.from({ length: n }, (_, i) => `<button type="button" role="tab" aria-label="Show review ${i + 1}"></button>`).join("");
    update();
  }
  function update() {
    const i = current();
    [...dots.children].forEach((d, k) => d.setAttribute("aria-current", String(k === i)));
    prev.disabled = i === 0;
    next.disabled = i >= positions() - 1;
  }
  prev.addEventListener("click", () => go(current() - 1));
  next.addEventListener("click", () => go(current() + 1));
  dots.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) go([...dots.children].indexOf(b));
  });
  track.addEventListener("scroll", () => requestAnimationFrame(update), { passive: true });
  addEventListener("resize", build);
  build();
}
