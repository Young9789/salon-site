# Posh Salon · 미용실 웹사이트 + 온라인 예약

미국 캘리포니아 어바인(Irvine) 매장용 영문 사이트입니다. Cloudflare Pages(정적 사이트) + Pages Functions(API) + D1(데이터베이스)로 만든 미용실 사이트입니다. 서버를 따로 운영할 필요가 없고, 소규모 매장 트래픽이면 무료 플랜으로 충분합니다.

## 기능

- **메인 페이지** (`/`): 소개, 시술 메뉴·가격, 룩북, 고객 후기, 사용 브랜드, 영상, 영업시간·오시는 길
- **온라인 예약** (`/booking`): 시술 → 날짜 → 빈 시간 → 예약자 정보(이름·미국 전화번호·이메일)
  - 스타일리스트 1명(Michelle Kim) 기준: 같은 시간에는 예약 1건만 (동시에 들어와도 하나만 저장)
  - 시술 소요 시간·영업시간(월~토 9AM~6PM)·휴무일·관리자가 막은 시간·당일 최소 1시간 전 규칙 적용
  - 소요 시간이 정해지지 않은 시술은 "call to book"으로 표시되고 온라인 예약 불가
  - 날짜·시간은 매장 시간대(`America/Los_Angeles`, 서머타임 자동 반영) 기준
- **예약 확인·취소** (`/manage`): 고객이 전화번호나 예약번호 중 하나로 조회해 예약 24시간 전까지 직접 취소 (`BOOKING.cancelCutoffHours`)
  - 15분 안에 5번 틀리면 15분 차단. 관리자 목록에는 "Cancelled by client (online)"으로 표시되고(관리자가 취소할 때는 고객 요청·매장 사정 중 선택), 이메일을 설정하면 매장에도 알림
- **이메일 알림** (Resend): 고객에게 예약 확인·시간 변경·취소 메일, 매장에 새 예약 알림 (설정 방법은 아래)
- **관리자 페이지** (`/admin`)
  - 만료되는 로그인 세션(12시간, HttpOnly 쿠키). 비밀번호는 브라우저에 저장하지 않음
  - 로그인 5회 실패 시 15분 차단
  - 예약 목록·상태 변경, 전화 예약 등록, 시간 변경, 특정 시간 막기
  - 메뉴 & 가격: 시술 추가·수정·숨김·삭제 (DB에 저장되어 바로 사이트에 반영)
  - 매장 정보(Salon info): 연락처(전화·이메일·Instagram·Yelp), 요일별 영업시간, 휴무일, 소개글, 고객 후기, 관리자 비밀번호
    - D1 `settings` 테이블에 저장. 값이 없으면 `functions/_lib/config.js`·`settings.js`의 기본값 사용
    - 영업시간·휴무일을 바꾸면 이미 잡힌 예약 중 새 시간 밖에 있는 예약을 알려 줌 (예약은 그대로 유지)
    - 비밀번호를 한 번 바꾸면 PBKDF2 해시로 DB에 저장되고, 그때부터 `ADMIN_PASSWORD` 비밀값 대신 사용. 바꾸면 다른 기기 로그인은 해제
  - 웹사이트 이미지: 메인·About 사진 교체, 룩북·브랜드 로고 추가·삭제·순서 변경
    - 브라우저에서 큰 사진을 자동 축소(긴 변 2000px, 로고 1000px)·WebP 압축 후 미리보기 → 저장
    - JPG·PNG·WebP만 허용. 서버에서 파일 내용(매직 넘버)·크기(5MB)·해상도(6000px)를 다시 검사
    - 파일은 R2 버킷 `posh-salon-media`(바인딩 `MEDIA`)에, 어느 자리에 쓰는지는 D1 `site_images`에 저장
    - 메인·About 페이지는 서버에서 HTML에 바뀐 이미지를 끼워 넣어 보냄 (`functions/index.js`, `functions/about.js`)
- **이용약관** (`/terms`), **개인정보처리방침** (`/privacy`), **404 페이지**

## 미용실 정보 바꾸기

- 상호·전화·주소·이메일·SNS 링크·영업시간·임시휴무·스타일리스트: `functions/_lib/config.js`
  - `instagram`, `yelp` 를 비워 두면 해당 버튼이 숨겨집니다.
- 시술 메뉴와 가격: 관리자 페이지 → **Menu & prices**
- 문구: `public/index.html`, 이미지: `public/images/`

## 배포하기 (처음 한 번)

Node.js 18 이상이 필요합니다.

```bash
npm install
npx wrangler login                      # 브라우저에서 Cloudflare 로그인

# 1. 예약 DB 만들기
npx wrangler d1 create posh-salon-bookings --location wnam
#   → 출력된 database_id 를 wrangler.toml 의 database_id 에 붙여넣기

# 1-1. 이미지 저장소(R2) 만들기 (wrangler.toml 의 r2_buckets 이름과 같게)
npx wrangler r2 bucket create posh-salon-media --location wnam

# 2. 테이블 만들기
npm run db:remote

# 3. Pages 프로젝트 만들고 배포
npx wrangler pages project create salon-site --production-branch main
npm run deploy

# 4. 관리자 비밀번호 설정 (설정 후 한 번 더 배포)
npx wrangler pages secret put ADMIN_PASSWORD --project-name salon-site
npm run deploy
```

### 이메일 알림 설정 (Resend)

1. [resend.com](https://resend.com) 가입 → **Domains** 에서 `poshsalon.beauty` 추가 → 안내되는 DNS 레코드를 도메인 관리 화면에 등록해 인증
2. **API Keys** 에서 키 발급
3. 비밀값 3개 등록 후 다시 배포

```bash
npx wrangler pages secret put RESEND_API_KEY --project-name salon-site   # Resend API 키
npx wrangler pages secret put MAIL_FROM      --project-name salon-site   # 예: Posh Salon <booking@poshsalon.beauty>
npx wrangler pages secret put STORE_EMAIL    --project-name salon-site   # 새 예약 알림을 받을 매장 이메일
npm run deploy
```

설정 전에는 메일만 보내지 않고 예약은 정상 처리됩니다.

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

- 문자(SMS) 알림 (Twilio 등, 미국 10DLC 등록 필요)
- 커스텀 도메인 연결 (Cloudflare 대시보드 → Custom domains)
