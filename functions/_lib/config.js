// ─────────────────────────────────────────────────────────────
// 미용실 정보 · 영업시간 · 스타일리스트
// 시술 메뉴와 가격은 DB(services 테이블)에 있고 관리자 화면에서 수정합니다.
// ─────────────────────────────────────────────────────────────

// 매장이 있는 지역의 시간대(어바인 = 미국 태평양 시간). 서머타임 자동 반영
export const TIME_ZONE = "America/Los_Angeles";

export const SALON = {
  name: "Posh Salon",
  tagline: "Style at just the right temperature",
  phone: "(909) 993-3421",
  email: "booking@poshsalon.beauty",
  address: "6282 Irvine Blvd, Ste 15, Irvine, CA 92620",
  googleMaps: "https://www.google.com/maps/search/?api=1&query=6282+Irvine+Blvd+Ste+15+Irvine+CA+92620",
  instagram: "",      // 매장 Instagram 주소 (비워 두면 버튼이 숨겨짐)
  yelp: "",           // 매장 Yelp 주소 (비워 두면 버튼이 숨겨짐)
};

// 요일별 영업시간 (0=일, 1=월 … 6=토). null 이면 휴무.
// open/close 는 24시간제 "HH:MM". 시술이 close 전에 끝나는 시간까지만 예약을 받습니다.
export const HOURS = {
  0: null, // 일요일 휴무
  1: { open: "09:00", close: "18:00" },
  2: { open: "09:00", close: "18:00" },
  3: { open: "09:00", close: "18:00" },
  4: { open: "09:00", close: "18:00" },
  5: { open: "09:00", close: "18:00" },
  6: { open: "09:00", close: "18:00" },
};

// 특정 날짜 임시휴무 (YYYY-MM-DD). 하루 중 일부만 막을 때는 관리자 화면의 'Block time'을 쓰세요.
export const HOLIDAYS = ["2026-12-25", "2027-01-01"];

export const BOOKING = {
  slotMinutes: 30,        // 예약 시간 간격
  windowDays: 30,         // 오늘부터 며칠 뒤까지 예약 가능
  minLeadMinutes: 60,     // 지금으로부터 최소 몇 분 뒤부터 예약 가능
  cancelCutoffHours: 24,  // 고객 온라인 취소 마감 (예약 몇 시간 전까지). 바꾸면 이용약관·안내 문구도 같이 수정
};

// 근무 스타일리스트 (1명). 같은 시간에는 예약 1건만 받습니다.
export const STYLIST = { id: "michelle", name: "Michelle Kim", role: "Owner & Stylist" };

export const ADMIN_SESSION_HOURS = 12;   // 관리자 로그인 유지 시간
export const LOGIN_MAX_FAILURES = 5;     // 이 횟수만큼 틀리면
export const LOGIN_LOCK_MINUTES = 15;    // 이 시간 동안 로그인 차단
