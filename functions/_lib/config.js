// ─────────────────────────────────────────────────────────────
// 미용실 정보 · 시술 메뉴 · 디자이너 · 영업시간
// 사장님께 받은 실제 정보로 이 파일만 고치면 사이트 전체에 반영됩니다.
// ─────────────────────────────────────────────────────────────

export const SALON = {
  name: "헤어살롱 온",
  nameEn: "HAIR SALON ON",
  tagline: "당신에게 꼭 맞는 온도의 스타일",
  phone: "02-000-0000",
  address: "서울특별시 ○○구 ○○로 00, 2층",
  instagram: "https://instagram.com/",
  naverMap: "https://map.naver.com/",
  kakaoMap: "https://map.kakao.com/",
  parking: "건물 뒤편 주차장 1시간 무료",
};

// 요일별 영업시간 (0=일, 1=월 … 6=토). null 이면 휴무.
// open/close 는 "HH:MM". 마지막 예약은 시술이 close 전에 끝나는 시간까지만 받습니다.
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

// duration: 예약이 차지하는 시간(분)
export const SERVICES = [
  { id: "cut-w",    category: "커트",   name: "여성 커트",         price: 30000,  duration: 60,  desc: "샴푸 · 드라이 포함" },
  { id: "cut-m",    category: "커트",   name: "남성 커트",         price: 22000,  duration: 30,  desc: "샴푸 · 스타일링 포함" },
  { id: "perm-b",   category: "펌",     name: "베이직 펌",         price: 80000,  duration: 120, desc: "기장 추가 있음", from: true },
  { id: "perm-s",   category: "펌",     name: "셋팅 · 디지털 펌",  price: 150000, duration: 180, desc: "볼륨 · 웨이브", from: true },
  { id: "perm-d",   category: "펌",     name: "남성 다운펌",       price: 30000,  duration: 30 },
  { id: "color",    category: "컬러",   name: "전체 염색",         price: 90000,  duration: 120, desc: "기장 추가 있음", from: true },
  { id: "color-r",  category: "컬러",   name: "뿌리 염색",         price: 60000,  duration: 90 },
  { id: "clinic",   category: "클리닉", name: "케어 클리닉",       price: 50000,  duration: 60,  desc: "손상모 집중 케어", from: true },
];

export const DESIGNERS = [
  { id: "yuna", name: "유나", role: "원장",     bio: "자연스러운 펌과 레이어드 커트" },
  { id: "jiho", name: "지호", role: "실장",     bio: "남성 커트 · 다운펌" },
  { id: "seri", name: "세리", role: "디자이너", bio: "컬러 · 탈색 전문" },
];
