# ShipPick

> 만드는 사람과 발견하는 사람을 연결하다. · Build it. Ship it. Get discovered.

국내 1인 개발자·소규모 개발팀을 위한 **서비스 등록·홍보·발견 플랫폼**의 MVP 프론트엔드와 Cloudflare Pages Functions입니다.
등록·이용은 무료이며, 방문자는 로그인 없이 탐색하고 등록·좋아요·신고는 Google 로그인으로 이용합니다.

- **스택**: Vite + React 18 + TypeScript + react-router-dom + `@supabase/supabase-js` v2, CSS 직접 작성(프레임워크 없음)
- **백엔드**: Supabase (Postgres + Auth + Storage) — 스키마는 `../work/shippick/schema.sql` (프로젝트에 실행 완료 가정)
- **호스팅**: Cloudflare Pages + Pages Functions (`functions/`)
- **테스트**: Vitest (유틸·검증 로직 + Functions 핸들러 단위 테스트 40개)

---

## 1. 빠르게 시작하기

```bash
export PATH=/workspace/tools/node-v22.14.0-linux-x64/bin:$PATH   # 이 환경의 Node 22
cd /workspace/shippick
npm install
npm run dev          # http://127.0.0.1:5173
```

환경 변수는 `.env.local`(로컬)·`.env.production`(빌드)에 들어 있습니다. 값은 Supabase **공개용** anon(publishable) 키라서 비밀이 아닙니다.

| 변수 | 설명 |
| --- | --- |
| `VITE_SUPABASE_URL` | `https://rqjijbhqipeqdeisctdk.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Supabase legacy **anon JWT** 키 (RLS 전제, 브라우저 노출 가능) |

`.env.example`을 복사해 다른 Supabase 프로젝트로 바꿔 끼울 수도 있습니다. `.env.local`은 `.gitignore`에 포함됩니다.

### 스크립트

| 명령 | 하는 일 |
| --- | --- |
| `npm run dev` | Vite 개발 서버 (`127.0.0.1:5173`) |
| `npm run build` | `tsc --noEmit` 타입 검사 + `vite build` → `dist/` |
| `npm run preview` | 빌드 결과 미리보기 (`127.0.0.1:4173`) |
| `npm test` | Vitest 단위 테스트 실행 |
| `npm run check:functions` | `node --check`로 Functions 3개 파일 문법 확인 |

> `vite.config.ts`에서 dev/preview 호스트를 `127.0.0.1`로 고정했습니다. 샌드박스처럼 `localhost` DNS가 없는 환경에서 Vite가 멈추지 않게 하려는 것이고, 일반 환경에서는 `http://127.0.0.1:5173`으로 접속하면 됩니다.

### Functions까지 로컬에서 확인하려면

`vite dev`는 SPA만 서빙하므로 `/go/:slug`, `/s/:slug`의 메타 주입, `/sitemap.xml`은 실행되지 않습니다. Functions는 Wrangler로 확인합니다.

```bash
npm run build
npx wrangler pages dev dist --compatibility-date=2026-12-01
```

Wrangler는 프로젝트 루트의 `functions/`를 자동으로 읽고 `wrangler.toml`의 `[vars]`(SUPABASE_URL, SUPABASE_ANON_KEY)를 주입합니다.

---

## 2. 라우트

| 경로 | 페이지 | 설명 |
| --- | --- | --- |
| `/` | `HomePage` | 히어로 + 검색, 오늘의 인기(좋아요순) · 신규 등록 · 전체 인기(조회순) · 카테고리별 서비스 (승인된 서비스만) |
| `/browse` | `BrowsePage` | `?q=&category=&sort=latest\|popular` URL 동기화. 검색(name/tagline/description ilike), 카테고리 필터, 정렬, 결과 수, 더 보기 |
| `/s/:slug` | `ServiceDetailPage` | 서비스 상세. 방문(`/go/:slug` 새 탭), 좋아요 토글(낙관적 업데이트), 공유, 신고, 관련 서비스, 조회수 기록 |
| `/submit` | `SubmitPage` | 로그인 게이트 + 서비스 등록 폼(이미지 업로드 포함) → 성공 화면 |
| `/me` | `DashboardPage` | 내 서비스(모든 상태·사유·통계), 수정·삭제, 계정 삭제 |
| `/me/services/:id/edit` | `EditServicePage` | 기존 값 채운 폼 재사용 → `update_my_service` RPC (승인된 서비스는 수정해도 즉시 반영, 반려된 서비스만 재심사 대기) |
| `/auth/callback` | `AuthCallbackPage` | Google OAuth 콜백. 세션 대기 후 원래 가려던 곳(또는 홈)으로 `replace` 이동 |
| `/admin` | `AdminPage` | 관리자 전용(`is_admin()`). `?tab=pending\|services\|reports\|categories\|stats` |
| `/terms`, `/privacy` | `TermsPage`, `PrivacyPage` | 이용약관·개인정보처리방침 초안 |
| 그 외 | `NotFoundPage` | 404 |

### Pages Functions (`functions/`)

| 파일 | 경로 | 동작 |
| --- | --- | --- |
| `functions/s/[slug].js` | `GET /s/:slug` | 승인된 서비스를 Supabase REST로 조회 → `env.ASSETS.fetch(new URL('/index.html', request.url))`로 SPA 셸을 받아 `<title>`, description, `og:title/description/url/image`, `twitter:card/title/description/image` 치환 후 HTML 반환. 없으면 원본 HTML 그대로 |
| `functions/go/[slug].js` | `GET /go/:slug` | 승인 서비스 조회 → `record_service_click(p_service_id, p_visitor)` RPC(visitor = `sha256(cf-connecting-ip + user-agent + KST 날짜)` 앞 32자) → `302 Location: 원본 URL`, `Cache-Control: no-store`. 없거나 오류면 `302 /` |
| `functions/sitemap.xml.js` | `GET /sitemap.xml` | 주요 정적 경로(`/`, `/browse`, `/terms`, `/privacy`) + 승인 서비스 `/s/:slug`(lastmod=updated_at) |
| `public/_routes.json` | — | Functions 호출 범위를 `/s/*`, `/go/*`, `/sitemap.xml`로 한정 (나머지는 무제한 무료 정적 자산으로 서빙) |
| `public/_redirects` | — | `/* /index.html 200` SPA fallback |
| `public/robots.txt` | — | `/admin`, `/me`, `/auth/` 크롤링 제외 + Sitemap |

`_middleware.js`는 만들지 않았습니다 (지시대로). Functions의 환경 변수는 `wrangler.toml` `[vars]`에 공개값으로 들어 있습니다.

---

## 3. 화면·동작 메모

### 인증 (Google OAuth)

- `supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${origin}/auth/callback` } })`
- 로그인 버튼을 누른 페이지 경로를 `sessionStorage['sp_return_to']`에 저장해 두었다가 콜백에서 그곳으로 돌아갑니다.
- `AuthProvider`가 `getSession` + `onAuthStateChange`로 로그인 상태를 유지하고, 로그인 시 `rpc('is_admin')`로 관리자 여부를 확인합니다.

**Supabase 대시보드 설정 필요 사항 (배포 전)**

1. `Authentication → Providers → Google` 활성화 (Client ID/Secret 입력)
2. `Authentication → URL Configuration`
   - Site URL: `https://shippick.pages.dev`
   - Redirect URLs: `https://shippick.pages.dev/auth/callback`, (로컬 개발용) `http://127.0.0.1:5173/auth/callback`, `http://localhost:5173/auth/callback`
   - Google Cloud OAuth 클라이언트의 승인된 리디렉션 URI에는 `https://rqjijbhqipeqdeisctdk.supabase.co/auth/v1/callback` 등록
3. 관리자 지정: `schema.sql` §10 주석의 `insert into public.admins ...` 를 해당 Google 계정으로 로그인한 뒤 1회 실행

### 방문자 토큰·통계

- `localStorage['sp_visitor']`: 없으면 `crypto.randomUUID()`로 생성·저장 (실패 시 `'storage-blocked'`).
- 상세 페이지 마운트 시 서비스마다 1회 `record_service_view(p_service_id, p_visitor)` (StrictMode 중복 호출은 ref로 방지).
- 앱 부팅 시 하루 1회(KST 날짜, `localStorage['sp_visit_day']`) `record_site_visit(p_visitor)`.
- 클릭은 `/go/:slug` Functions에서 기록. 중복 집계 방지는 모두 DB 쪽 일별 해시 + on conflict do nothing.
- 조회·클릭·방문 모두 실패해도 화면 동작을 막지 않습니다(조용히 무시).

### 서비스 등록·이미지 업로드

- 필수: 이름(≤60), 한 줄 소개(≤120), URL(`^https?://`), 카테고리(활성만). 선택: 설명(≤5000), 로고 1장, 스크린샷 ≤3장, 개발자/팀 이름, SNS 링크, 가격 정책(`free`/`freemium`/`paid`), 플랫폼(`web`/`android`/`ios`/`pc`/`other`).
- 클라이언트 사전 검증: MIME(`image/png|jpeg|webp|gif`) + 2MB 이하. 업로드 경로: `service-media/${user.id}/${uuid}.${ext}` → `getPublicUrl`.
- `services` insert에서는 `status`를 보내지 않으며, DB 트리거(`services_prepare`)가 `pending`으로 강제합니다.
- URL 유니크 인덱스 위반(`23505`)은 "이미 등록되었거나 심사 중인 URL" 안내로 바꿔 보여줍니다.
- 수정 저장은 `supabase.rpc('update_my_service', { p_service_id, p_name, ..., p_pricing, p_platforms })`만 사용합니다. 저장 시 상태는 `approved`→`approved`(즉시 반영), `pending`→`pending`, `rejected`→`pending`(재심사·`reject_reason` 초기화), `hidden`→`hidden`으로 유지/전환됩니다(화면에 안내).

### 관리자 (`/admin`)

- 접근: 비로그인 → 로그인 게이트 / 로그인했지만 관리자 아님 → "접근할 수 없는 페이지예요".
- **승인 대기**: 서비스 전체 정보, 원문 URL(새 탭), 상세 설명, 스크린샷 미리보기, 승인(`status='approved'`, `approved_at=now`) / 반려(사유 필수 → `status='rejected'`, `reject_reason`).
  - **중복 URL 의심**: 전체 서비스 목록(`id, name, url, url_normalized, status, slug`)을 받아 클라이언트에서 같은 `url_normalized` 또는 같은 도메인의 다른 서비스를 찾아 표시합니다. `github.com`, `*.vercel.app`, `*.github.io`, `notion.site` 등 여러 서비스가 공유하는 호스팅 도메인은 같은 도메인만으로는 의심 표시하지 않습니다(`src/lib/utils.ts`의 `SHARED_HOSTING_HOSTS`).
- **전체 서비스**: 검색(이름·소개·URL·개발자·slug), 상태 필터(건수 표시), `공개 ↔ 비공개` 전환, `추천(is_featured)` 토글, 삭제(확인 모달). 승인/반려는 "승인 대기" 탭에서.
- **신고**: `service_reports` + 연결된 서비스 정보, 상태 필터, 접수 → `처리완료(resolved)` / `기각(dismissed)`.
- **카테고리**: 추가(이름·slug(영문 소문자/숫자/하이픈)·순서), 이름·순서 인라인 수정, `is_active` 토글. 변경 후 CategoriesContext를 즉시 reload해 헤더 드롭다운·등록 폼에 반영.
- **통계**: `rpc('admin_stats')` 결과를 카드로 표시(전체/대기/승인/반려/비공개, 좋아요·조회·클릭 합계, 오늘 방문자·조회·클릭, 전체 방문자, 신고 접수, 가입자 수).
- 모든 쓰기는 일반 supabase update/insert/delete 또는 RPC이며, 실제 권한 통제는 DB RLS(`is_admin()`)가 합니다.

---

## 4. 디렉터리 구조

```
shippick/
├── index.html                  # SEO 기본 메타(og:site_name 포함), Pretendard CDN, favicon
├── package.json  tsconfig.json  vite.config.ts  wrangler.toml
├── .env.example  .env.local  .env.production  .gitignore
├── README.md
├── public/
│   ├── logo.svg  favicon.svg
│   ├── og-default.png          # 1200×630 (scripts/generate-brand.py 로 생성)
│   ├── apple-touch-icon.png    # 180×180
│   ├── robots.txt  _redirects  _routes.json
├── scripts/generate-brand.py   # Pillow 로 OG 이미지·터치 아이콘 재생성
├── functions/
│   ├── s/[slug].js             # 메타 태그 주입
│   ├── go/[slug].js            # 클릭 기록 + 302
│   └── sitemap.xml.js
├── src/
│   ├── main.tsx  App.tsx
│   ├── styles/global.css       # 디자인 토큰·모든 컴포넌트 스타일·반응형
│   ├── lib/
│   │   ├── supabase.ts         # createClient (implicit flow, detectSessionInUrl)
│   │   ├── types.ts            # Service, Category, ServiceReport, AdminStats 등
│   │   ├── utils.ts            # KST 날짜·정렬·URL/중복 판별·검색 필터·이미지 검증 등
│   │   ├── validation.ts       # 폼 검증(DB check 제약과 동일한 규칙)
│   │   ├── visitor.ts          # sp_visitor / 일일 site visit
│   │   ├── upload.ts           # service-media 업로드 + publicUrl
│   │   ├── clipboard.ts  hooks.ts
│   ├── context/
│   │   ├── AuthContext.tsx     # session + is_admin
│   │   ├── CategoriesContext.tsx
│   │   └── ToastContext.tsx
│   ├── components/
│   │   ├── Header.tsx  Footer.tsx
│   │   ├── ServiceCard.tsx  ServiceLogo.tsx (모노그램 타일 fallback)
│   │   ├── ServiceForm.tsx (등록·수정 공용)
│   │   ├── LoginGate.tsx  Modal.tsx  Spinner.tsx  EmptyState.tsx
│   │   ├── StatusBadge.tsx  icons.tsx
│   └── pages/
│       ├── HomePage.tsx  BrowsePage.tsx  ServiceDetailPage.tsx
│       ├── SubmitPage.tsx  DashboardPage.tsx  EditServicePage.tsx
│       ├── AuthCallbackPage.tsx  TermsPage.tsx  PrivacyPage.tsx  NotFoundPage.tsx
│       └── admin/
│           ├── AdminPage.tsx  PendingTab.tsx  ServicesTab.tsx
│           ├── ReportsTab.tsx  CategoriesTab.tsx  StatsTab.tsx
├── src/**/*.test.ts            # Vitest (유틸·검증)
└── tests/functions.test.js     # Functions 핸들러 단위 테스트 (fetch/ASSETS 모킹)
```

---

## 5. 디자인 가이드

- 잉크 네이비 `#0B1622`(텍스트·주 버튼) · 액센트 코랄 `#FF5A36` · 보조 틸 `#0F766E` · 배경 `#FBFBF8`/`#FFFFFF` · 보더 `#E5E7EB`
- 헤더 상단 3px 코랄 라인, 라운드 14px 카드, 작은 대문자 라벨(eyebrow), Pretendard(CDN 실패 시 시스템 폰트 fallback), 본문 줄간격 1.65·상세 설명 1.82
- 그라데이션·과한 애니메이션 없음. hover/transition만 절제해서 사용. 터치 타깃 44px(모바일에서 `.btn-sm`, `.icon-btn` 등 확대), 브레이크포인트 1024 / 900 / 768 / 640px
- 모노그램 타일 색은 이름 해시로 고정(`monogramColor`), 로고 이미지 로드 실패 시 자동 대체

---

## 6. 테스트

```bash
npm test
```

- `src/lib/utils.test.ts` — KST 날짜 변환, 표시용 날짜/숫자, 정렬, URL 검증/표시, 중복 URL 판별(공유 호스팅 제외), 검색어 정제, 이미지 검증
- `src/lib/validation.test.ts` — 등록 폼 검증 규칙(스키마 제약 미러), 플랫폼 정규화
- `tests/functions.test.js` — `s/[slug]` 메타 주입·OG 이미지 우선순위·fallback, `go/[slug]` 302/no-store/RPC 호출·방문자 해시, `sitemap.xml` 생성·오류 fallback

---

## 7. Cloudflare Pages 배포 (계정 준비 후)

1. Supabase 프로젝트에 `../work/shippick/schema.sql` 적용 확인, Google OAuth·Redirect URL 설정(위 3절).
2. 배포:
   ```bash
   npm run build
   npx wrangler pages deploy dist --project-name shippick
   ```
   (Git 연동이라면 Build command `npm run build`, Output directory `dist`, Functions directory는 루트의 `functions/` 자동 인식)
3. 환경 변수: `wrangler.toml`의 `[vars]`에 `SUPABASE_URL`, `SUPABASE_ANON_KEY`가 이미 있습니다. 대시보드 Settings → Variables에도 동일하게 넣으면 됩니다(공개값).
4. OpenAI 등 유료 API는 사용하지 않습니다.

### `_redirects`와 Functions 우선순위 (확인 결과)

Cloudflare Pages 공식 문서 기준:

- `_redirects`의 규칙은 **Pages Functions가 처리하는 요청에는 적용되지 않습니다** ("Redirects defined in the `_redirects` file are not applied to requests served by Pages Functions, even if the Function route matches the URL pattern").
- 따라서 `functions/s/[slug].js`, `functions/go/[slug].js`, `functions/sitemap.xml.js`가 매칭되는 `/s/*`, `/go/*`, `/sitemap.xml`은 Functions가 실행되고, 그 밖의 경로는 `_redirects`의 `/* /index.html 200`(SPA rewrite)으로 `index.html`이 반환됩니다.
- Cloudflare Pages는 기본적으로도 최상위 `404.html`이 없으면 SPA fallback을 수행합니다. `_redirects`는 명시적 안전장치입니다.
- 추가로 `public/_routes.json`에 `include: ["/s/*", "/go/*", "/sitemap.xml"]`을 선언해, Functions가 필요한 경로에서만 실행되고 정적 자산은 무제한 무료 정적으로 서빙되게 했습니다(Functions 호출 한도 절약).
- `public/robots.txt`의 Sitemap URL은 `https://shippick.pages.dev/sitemap.xml` 기준입니다. 커스텀 도메인을 붙이면 `robots.txt`와 `index.html`의 canonical/og:url 기본값도 함께 바꿔 주세요(서비스 상세는 Functions가 요청 origin 기준으로 og:url을 다시 씁니다).

---

## 8. 설계상 가정과 남은 한계

1. **Supabase 스키마 전제**: 테이블·RPC·RLS·Storage 버킷·grant는 `schema.sql` 그대로의 이름을 사용합니다. 이 문서 작성 시점에 실제 프로젝트 응답은 `PGRST205`(스키마 캐시에 테이블 없음)여서, 배포 전 `schema.sql` 적용 여부를 반드시 확인해야 합니다.
2. **Functions의 Supabase 접근**: anon 키 + RLS만 사용합니다 (`status=eq.approved` 필터를 함께 보냄). service_role 키는 어디에도 쓰지 않습니다.
3. **OG 이미지 크기**: `og:image`는 스크린샷/로고의 원본 URL을 그대로 사용합니다. 스크린샷이 세로로 긴 이미지여도 강제 리사이즈하지 않으며, `og:image:width/height` 메타는 기본 OG 이미지 기준(1200×630)으로 남아 있습니다.
4. **SNS 링크**: 입력값이 `http(s)://`가 아니면 검증 오류로 안내합니다. 표시할 때도 `http(s)`일 때만 링크로 렌더링합니다.
5. **이미지 업로드 검증**: 클라이언트에서 MIME·2MB 검사 + Supabase 버킷 자체 제한(`file_size_limit 2MB`, `allowed_mime_types`)에 의존합니다. 서버 측 매직 바이트 검사는 하지 않습니다. 업로드 중 일부만 성공한 뒤 실패하면 이미 올라간 파일은 버킷에 남을 수 있습니다(재시도 시 새 UUID로 다시 업로드).
6. **계정 삭제**: `delete_my_account()` 호출 전에 `service-media/${user.id}/` 아래 자기 이미지를 best-effort로 지웁니다. Storage 목록/삭제가 실패해도 계정 삭제는 진행되므로, 드물게 고아 이미지가 남을 수 있습니다. 개별 서비스 삭제 시에는 이미지를 지우지 않습니다.
7. **조회수 표시**: 상세 페이지의 조회수는 페이지 진입 시점 값이고, `record_service_view` 이후 갱신하지 않습니다. 좋아요 수는 낙관적 업데이트 후 DB 트리거가 `likes_count`를 동기화합니다.
8. **중복 URL 판별**: 관리자 화면에서 클라이언트 계산으로 표시합니다. 서비스가 1,000개를 넘으면 목록 조회가 잘려 일부 중복을 놓칠 수 있습니다(현재 `.limit(1000)`).
9. **홈 "오늘의 인기"**: 지시서대로 `likes_count desc` 상위 6개를 보여줍니다(‘오늘’은 라벨 의미이며 일간 좋아요 집계 테이블은 스키마에 없습니다).
10. **인증 플로우**: supabase-js 기본 implicit flow + `detectSessionInUrl`을 사용합니다. `/auth/callback`은 8초까지 세션을 기다리고, 실패하면 다시 로그인 버튼을 보여줍니다. Google provider가 Supabase 대시보드에서 Enable되어 있어야 합니다.
11. **법적 문서**: `/terms`, `/privacy`는 운영 시작 전 법률 검토를 대체하지 않는 초안입니다.
12. **테스트 범위**: UI는 단위 테스트 대신 로컬 목(mock) Supabase로 렌더링을 점검했습니다(저장소에 포함되지 않은 QA 도구, 실제 DB에는 어떤 데이터도 넣지 않음). 실제 Google OAuth·Supabase Storage 업로드·Functions 엣지 동작은 배포 후 스모크 테스트가 필요합니다.
