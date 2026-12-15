// ─────────────────────────────────────────────────────────────
// 미용실 정보 · 시술 메뉴 · 디자이너 · 영업시간
// 사장님께 받은 실제 정보로 이 파일만 고치면 사이트 전체에 반영됩니다.
// 가격·디자이너·영업시간·인스타그램/Yelp 링크는 아직 예시 값입니다.
// ─────────────────────────────────────────────────────────────

// 매장이 있는 지역의 시간대(어바인 = 미국 태평양 시간). 예약 가능 시간·'오늘' 계산에 쓰입니다. (서머타임 자동 반영)
export const TIME_ZONE = "America/Los_Angeles";

export const SALON = {
  name: "Posh Salon",
  tagline: "Style at just the right temperature",
  phone: "(909) 993-3421",
  address: "6282 Irvine Blvd, Ste 15, Irvine, CA 92620",
  instagram: "https://instagram.com/",
  googleMaps: "https://www.google.com/maps/search/?api=1&query=6282+Irvine+Blvd+Ste+15+Irvine+CA+92620",
  yelp: "https://www.yelp.com/",
};

// 요일별 영업시간 (0=일, 1=월 … 6=토). null 이면 휴무.
// open/close 는 24시간제 "HH:MM". 마지막 예약은 시술이 close 전에 끝나는 시간까지만 받습니다.
export const HOURS = {
  0: { open: "10:00", close: "19:00" },
  1: null, // 월요일 정기휴무
  2: { open: "10:00", close: "20:00" },
  3: { open: "10:00", close: "20:00" },
  4: { open: "10:00", close: "20:00" },
  5: { open: "10:00", close: "20:00" },
  6: { open: "10:00", close: "19:00" },
};

// 특정 날짜 임시휴무 (YYYY-MM-DD)
export const HOLIDAYS = ["2026-12-25", "2027-01-01"];

export const BOOKING = {
  slotMinutes: 30,        // 예약 시간 간격
  windowDays: 30,         // 오늘부터 며칠 뒤까지 예약 가능
  minLeadMinutes: 60,     // 지금으로부터 최소 몇 분 뒤부터 예약 가능
};

// price: 달러(USD), duration: 예약이 차지하는 시간(분), from: true 면 "시작 가격"
export const SERVICES = [
  { id: "cut-w",    category: "Cut",       name: "Women's Haircut",          price: 75,  duration: 60,  desc: "Includes shampoo & blow-dry" },
  { id: "cut-m",    category: "Cut",       name: "Men's Haircut",            price: 45,  duration: 30,  desc: "Includes shampoo & styling" },
  { id: "perm-b",   category: "Perm",      name: "Basic Perm",               price: 150, duration: 120, desc: "Extra charge for long hair", from: true },
  { id: "perm-s",   category: "Perm",      name: "Digital / Setting Perm",   price: 250, duration: 180, desc: "Volume & soft waves", from: true },
  { id: "perm-d",   category: "Perm",      name: "Men's Down Perm",          price: 60,  duration: 30 },
  { id: "color",    category: "Color",     name: "All-Over Color",           price: 150, duration: 120, desc: "Extra charge for long hair", from: true },
  { id: "color-r",  category: "Color",     name: "Root Touch-Up",            price: 95,  duration: 90 },
  { id: "clinic",   category: "Treatment", name: "Repair Treatment",         price: 80,  duration: 60,  desc: "Intensive care for damaged hair", from: true },
];

export const DESIGNERS = [
  { id: "yuna", name: "Yuna", role: "Owner",          bio: "Natural perms and layered cuts" },
  { id: "jiho", name: "Jiho", role: "Senior Stylist", bio: "Men's cuts & down perms" },
  { id: "seri", name: "Seri", role: "Stylist",        bio: "Color & bleach specialist" },
];
