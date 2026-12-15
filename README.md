# Posh Salon · 미용실 웹사이트 + 온라인 예약

미국 캘리포니아 어바인(Irvine) 매장용 영문 사이트입니다. Cloudflare Pages(정적 사이트) + Pages Functions(API) + D1(데이터베이스)로 만든 미용실 사이트입니다. 서버를 따로 운영할 필요가 없고, 소규모 매장 트래픽이면 무료 플랜으로 충분합니다.

## 기능

- **메인 페이지** (`/`): 소개, 시술 메뉴·가격, 디자이너, 영업시간, 오시는 길
- **온라인 예약** (`/booking`): 시술 → 디자이너(또는 '상관없음') → 날짜 → 빈 시간 → 예약자 정보 순으로 예약
  - 시술마다 걸리는 시간을 반영해 빈 시간만 보여 줌
  - 같은 디자이너의 시간이 겹치는 예약은 동시에 들어와도 하나만 저장됨
  - 휴무일·임시휴무·영업 종료 시간·당일 최소 1시간 전 규칙 적용
  - 날짜·시간은 매장 시간대(`America/Los_Angeles`, 서머타임 자동 반영) 기준
  - 전화번호는 미국 번호(10자리, 앞의 `+1` 허용)만 받고 `(213) 555-0123` 형식으로 자동 서식
  - 개인정보 수집·이용 동의, 스팸 방지 숨김 필드
- **관리자 페이지** (`/admin`): 비밀번호 로그인, 기간별 예약 목록, 상태 변경(예약확정 · 방문완료 · 노쇼 · 취소). 취소하면 그 시간이 다시 열림

## 미용실 정보 바꾸기

`functions/_lib/config.js` 한 파일만 고치면 됩니다.

- `TIME_ZONE`: 매장 시간대
- `SALON`: 상호, 전화번호, 주소, 인스타그램, Google 지도·Yelp 링크
- `HOURS`: 요일별 영업시간 (`null` = 휴무)
- `HOLIDAYS`: 임시휴무일
- `SERVICES`: 시술 이름, 가격(달러), 소요 시간(분)
- `DESIGNERS`: 디자이너

로고·문구는 `public/index.html`, 색상은 `public/css/style.css` 맨 위의 `:root` 변수에서 바꿀 수 있습니다. 사진 자리(`.photo`)는 지금 그라데이션으로 채워져 있으니 실제 사진을 받으면 `public/images/`에 넣고 교체하세요.

## 배포하기 (처음 한 번)

Node.js 18 이상이 필요합니다.

```bash
npm install
npx wrangler login                      # 브라우저에서 Cloudflare 로그인

# 1. 예약 DB 만들기
npx wrangler d1 create posh-salon-bookings --location wnam
#   → 출력된 database_id 를 wrangler.toml 의 database_id 에 붙여넣기

# 2. 테이블 만들기
npm run db:remote

# 3. Pages 프로젝트 만들고 배포
npx wrangler pages project create salon-site --production-branch main
npm run deploy

# 4. 관리자 비밀번호 설정 (설정 후 한 번 더 배포)
npx wrangler pages secret put ADMIN_PASSWORD --project-name salon-site
npm run deploy
```

배포가 끝나면 `https://salon-site.pages.dev` 같은 주소가 나옵니다. 사장님께는 이 주소를 보여 드리면 됩니다.

### GitHub 연동으로 자동 배포 (선택)

GitHub에 올린 뒤 Cloudflare 대시보드 → Workers & Pages → 프로젝트 → Settings → Builds 에서 GitHub 레포를 연결하면 `main`에 push할 때마다 자동 배포됩니다. 이 경우 빌드 명령은 비워 두고, 출력 디렉터리는 `public`으로 설정하세요. D1 바인딩과 `ADMIN_PASSWORD`는 `wrangler.toml`과 대시보드 설정이 그대로 사용됩니다.

## 로컬에서 실행

```bash
echo "ADMIN_PASSWORD=test1234" > .dev.vars
npm run db:local
npm run dev        # http://localhost:8788
```

## 다음에 추가하면 좋은 것

- 예약이 들어오면 사장님께 알림 (SMS(Twilio), 이메일 등)
- 고객이 예약번호 + 전화번호로 직접 예약 확인·취소
- 디자이너별 휴무일, 점심시간 막기
- 커스텀 도메인 연결 (Cloudflare 대시보드 → Custom domains)
