# Kimchi Rating — My K-Content Diary

K-드라마·K-영화·K-TV 예능·K-유튜브 채널을 기록하고 김치 점수(0–10, 0.1 단위)로 나만의 Top Ranking을 만드는 PWA입니다.
앱 화면은 모두 영어이고, 이 안내서는 설치·배포를 하는 분을 위해 한국어로 썼습니다.

- React + TypeScript + Vite, PWA(오프라인 동작)
- 로그인 없이 바로 사용(게스트 다이어리는 이 기기의 IndexedDB에 저장)
- Google 로그인(Supabase Auth) 후 온라인 저장·기기 간 동기화·공유 링크·Community Ranking
- 권한은 화면이 아니라 DB(RLS)에서 막습니다: 각자 자기 기록만 읽고 고칠 수 있습니다.

---

## 1. 폴더 구성

| 경로 | 내용 |
|---|---|
| `src/` | 앱 소스 (화면 `screens/`, 로직 `domain/`, 저장소 `storage/`, 장르·감정·서비스 목록 `taxonomy/`) |
| `src/generated/` | 빌드 때 만들어지는 카탈로그 앱용 사본 (`npm run catalog:build`) |
| `public/` | 아이콘, `_headers`(Cloudflare 헤더 설정) |
| `catalog/` | 확인된 카탈로그 원본(`catalog.json`), 검토 대기(`review-queue.json`), 리포트(`REPORT.md`), 설정 |
| `scripts/catalog/` | 카탈로그 수집·정규화·중복 제거·검증·발행 스크립트와 수집 원본(`raw/`) |
| `supabase/schema.sql` | 테이블·제약·함수·RLS 전체 (SQL Editor에서 한 번 실행) |
| `supabase/catalog_seed.sql` | (선택) 카탈로그 제목을 DB에 복사 |
| `supabase/tests/` | 로컬 PostgreSQL 전용 권한 테스트 (실제 Supabase에서 실행하지 마세요) |
| `tests/` | 단위 테스트(vitest), 브라우저 스모크 테스트 |
| `netlify.toml` | 예전 Netlify 사이트 설정 (그 사이트를 닫을 때까지만 둠) |
| `.env.production` | 배포에 쓰는 Supabase 공개 값 |
| `.env.example` | 환경변수 이름 예시 (실제 값은 넣지 않음) |

`node_modules`와 실제 값이 든 `.env`는 ZIP에 들어 있지 않습니다.

## 2. 내 컴퓨터에서 실행 (선택)

Node.js 20 이상이 필요합니다.

```bash
npm install
npm run dev          # http://localhost:5173  (Supabase 값이 없으면 게스트 모드로 동작)
npm test             # 단위 테스트
npm run build        # 배포용 빌드 → dist/
```

온라인 기능까지 로컬에서 보려면 `.env.example`을 `.env.local`로 복사하고 두 값을 채웁니다.

## 3. 배포 순서 (직접 하셔야 하는 외부 설정)

아래 순서대로 하면 됩니다. 1–3단계만 해도 게스트 모드 앱은 완전히 동작합니다.

### 1) GitHub에 올리기
1. ZIP을 풀고, 새 GitHub 저장소(비공개 권장)를 만든 뒤 폴더 안의 파일을 그대로 올립니다.
   (최상위에 `package.json`, `src`가 보여야 합니다.)

### 2) Cloudflare Pages에 연결
1. Cloudflare → **Workers & Pages → Create application → Pages → GitHub** → 저장소 선택
2. 이렇게 넣습니다.
   - Build command: `npm run build`
   - Build output directory: `dist`
3. **Save and Deploy** → 배포가 끝나면 나오는 주소(지금은 `https://kimchirating.pages.dev`)를
   아래에서 **사이트 주소**라고 부릅니다. main에 올리면 자동으로 다시 배포됩니다.

### 3) Supabase 프로젝트와 DB
1. https://supabase.com 에서 새 프로젝트를 만듭니다.
2. **SQL Editor → New query** 에 `supabase/schema.sql` 전체를 붙여 넣고 **Run**.
   - 다시 실행해도 안전합니다. 사용자 데이터를 지우는 문장(DROP TABLE, DELETE, TRUNCATE)은 없습니다.
3. (선택) 같은 방법으로 `supabase/catalog_seed.sql` 실행 → Community Ranking 제목이 카탈로그 표기로 맞춰집니다.
   반드시 `schema.sql` 다음에 실행하세요.

### 4) Supabase 공개 값
`.env.production`에 이 두 값이 들어 있습니다. 다른 Supabase 프로젝트를 쓸 때만 바꿉니다.

| 이름 | 값을 가져오는 곳 |
|---|---|
| `VITE_SUPABASE_URL` | Supabase → Project Settings → API(또는 Connect) → **Project URL** (`https://xxxx.supabase.co`) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → **API Keys** → **Publishable key** (`sb_publishable_...`) |

> ⚠️ `VITE_`로 시작하는 값은 브라우저에 그대로 보입니다. **secret key(`sb_secret_...`), service_role 키, Google Client Secret은 절대 넣지 마세요.**
> 실수로 secret/service_role 키를 넣으면 앱이 이를 알아채고 온라인 기능을 끕니다.

바꾼 뒤 main에 올리면 다시 배포되면서 적용됩니다.

### 5) Supabase 주소 설정
Supabase → **Authentication → URL Configuration**

| 항목 | 넣을 값 |
|---|---|
| Site URL | `사이트 주소` (예: `https://kimchirating.pages.dev`) |
| Redirect URLs | `사이트 주소/auth/callback` (예: `https://kimchirating.pages.dev/auth/callback`) |

로컬 개발도 쓰려면 Redirect URLs에 `http://localhost:5173/auth/callback`도 추가합니다.

### 6) Google 로그인 (Google Cloud → Google Auth Platform)
1. https://console.cloud.google.com 에서 프로젝트를 만들거나 고릅니다.
2. **Google Auth Platform → Branding**: 앱 이름(Kimchi Rating), 지원 이메일, 홈페이지 `사이트 주소`,
   개인정보처리방침 `사이트 주소/privacy`, 서비스 약관 `사이트 주소/terms`.
   승인된 도메인(Authorized domains)은 사이트 도메인을 넣습니다.
3. **Audience**: User type **External**.
4. **Data Access(범위)**: `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile` 세 가지만.
5. **Clients → Create client** → Application type **Web application**
   - Authorized JavaScript origins: `사이트 주소`
   - Authorized redirect URIs: **Supabase의 Google Callback URL** — Supabase → Authentication → Providers(Sign In / Providers) → Google 화면에 표시되는 `https://xxxx.supabase.co/auth/v1/callback`
6. 만들어진 **Client ID / Client Secret** 을 Supabase → Authentication → Providers → **Google** 에 넣고 Enable → Save.
   (Client Secret은 Supabase에만 넣습니다. 코드에는 넣지 않습니다.)
7. 테스트 중(Testing) 상태면 Audience의 Test users에 등록한 계정만 로그인됩니다.
   모든 사람에게 열려면 **Publish app**을 누르세요. 브랜드 정보(앱 이름·로고) 확인이 필요한지는
   Google Auth Platform 화면의 **Verification Center / 게시 상태** 안내와 공식 문서를 기준으로 확인하세요.

### 6-1) 이메일 코드 로그인 (Supabase → Authentication → Emails)
1. **SMTP Settings**: 코드를 보낼 Gmail 계정의 앱 비밀번호로 custom SMTP를 켭니다 (`smtp.gmail.com`, 포트 465). 무료 플랜은 이걸 켜야 메일 문구를 바꿀 수 있습니다.
2. **Templates**: **Magic link or OTP** 와 **Confirm sign up** 두 곳 모두 링크 대신 `{{ .Token }}` 을 넣습니다. 처음 가입하는 사람에게는 뒤의 것이 갑니다.

### 경로 두 개를 헷갈리지 마세요
| 경로 | 누구의 주소 | 어디에 넣나 |
|---|---|---|
| `https://xxxx.supabase.co/auth/v1/callback` | Supabase가 Google에게서 응답을 받는 주소 | Google **Authorized redirect URIs** |
| `https://내사이트/auth/callback` | 로그인 후 앱으로 돌아오는 주소 | Supabase **Redirect URLs** |

### 한눈에 보기: 어떤 값을 어디에
| 값 | 넣는 곳 |
|---|---|
| Supabase Project URL / Publishable key | `.env.production`의 `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` |
| 사이트 주소 | Supabase **Site URL** |
| 사이트 주소 + `/auth/callback` | Supabase **Redirect URLs** |
| Supabase의 Google Callback URL (`/auth/v1/callback`) | Google **Authorized redirect URIs** |
| Google Client ID / Client Secret | Supabase **Google provider** |

### 7) 공개 전 확인
- `src/screens/Legal.tsx` 의 `[Operator name]`, `[Contact email]`, `[Date this policy takes effect]` 등 대괄호 부분을 실제 정보로 바꾸세요.
- 두 개의 Google 계정으로 로그인해서: 서로의 기록이 안 보이는지, 공유를 켠 쪽 링크만 열리는지, 공유를 끄면 링크가 막히는지 확인하세요.

## 4. 데이터는 어디에 저장되나
| 상황 | 저장 위치 |
|---|---|
| 로그인 안 함 | 이 브라우저의 IndexedDB `kimchi-rating-guest` (서버로 안 감) |
| 로그인 | Supabase `entries` 테이블 + 계정별 로컬 사본 `kimchi-rating-user-<id>` (오프라인용) |
| 자동 테스트 | `kimchi-rating-test` 공간 또는 메모리 DB만 사용 — 실제 다이어리와 분리 |

- 첫 로그인 때 이 기기의 게스트 기록을 계정으로 **복사할지 물어봅니다**(자동 복사·자동 공개 없음, 기본값 "비공개로 복사").
- 로그아웃하면, 온라인으로 다 올라간 경우 그 계정의 로컬 사본을 기기에서 지웁니다.
- 카탈로그를 업데이트해도 개인 기록(점수·메모·장르)은 덮어쓰지 않습니다(별도 저장).
- Settings → Export로 JSON 백업 / CSV 내보내기, Import는 검증 후 중복은 건너뛰고 바뀐 항목은 덮어쓰기 전에 묻습니다.

## 5. 공유와 Community Ranking
- **Share my ranking with a link**(링크 공유)와 **Include my ratings in Community Ranking**(커뮤니티 참여)은 별개 스위치이고 기본값은 모두 꺼짐입니다.
- 공개 링크 `/r/<link-id>` 는 로그인 없이 열리고, 닉네임·제목·점수 + 내가 고른 항목(공개 리뷰/장르/감정/시청 서비스)만 보입니다. 이메일과 비공개 메모(“What did you think?”)는 어떤 공개 함수에서도 나오지 않습니다.
- Community 평균은 소수 첫째 자리 + 평가 수, Not rated 제외·0점 포함, 반올림 전 평균으로 정렬, 완전히 같은 평균만 공동 순위.
- 시즌은 시리즈와 따로 집계, 직접 입력한 제목은 합치지 않습니다.

## 6. 카탈로그 (제목 목록)
- 2010–2026, 조사일 2026-11-30 기준. 출처 URL과 확인 날짜가 있는 제목만 발행합니다. 불확실한 항목은 `catalog/review-queue.json`.
- 현재 수량·출처·빈 곳은 `catalog/REPORT.md` 참고. 전체를 다 담았다고 주장하지 않습니다.
- 늘리는 방법(키는 내 컴퓨터 셸에만, 앱에는 절대 넣지 않음):
  ```bash
  TMDB_API_READ_TOKEN=... npm run catalog:collect:tmdb -- 2024 2025
  YOUTUBE_API_KEY=... npm run catalog:collect:youtube -- @channelhandle
  npm run catalog:build && npm run catalog:validate && npm run catalog:report
  npm run catalog:sql     # supabase/catalog_seed.sql 다시 만들기 (선택)
  ```
- “Where can I watch?” 데이터는 `catalog/availability/*.json` 에 출처·확인일과 함께 넣으면 빌드 때 검증 후 반영됩니다. 확인된 데이터가 없으면 “Availability not verified”와 검색 링크만 보여줍니다. TMDB 시청 정보를 쓰면 JustWatch 출처 표시가 About 화면에 이미 준비되어 있습니다.

## 7. 테스트
```bash
npm test                         # 단위 테스트 (순위·필터·검색·점수·저장·백업)
DB=kimchi_rls_test npm run test:db   # 로컬 PostgreSQL에서 권한(RLS) 검사 — 버리는 로컬 DB에서만
npm run build && npx vite preview --port 4173 &
npm i -D playwright && npm run test:e2e   # 브라우저 스모크 테스트 (선택)
```
