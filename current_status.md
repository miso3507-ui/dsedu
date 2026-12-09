# current_status.md · 진행 상황

이 파일은 작업을 이어 갈 때 한 일을 다시 하거나, 되는 걸 깨지 않게 하려고 둔다. 작업을 시작할 때 읽고, 단계를 마치거나 멈출 때 고친다.

## 완료

- 2026-12-09 · (0) 개발 문서 읽기 완료 (PRD.md, CLAUDE.md, readme.md, current_status.md)
- 2026-12-09 · (1) 중 코드 쪽 완료
  - Node.js LTS 26.14.0 설치 (winget)
  - Next.js 16.5.1 (App Router, TypeScript, CSS Modules, ESLint) 뼈대. 패키지 이름 `daishindong`
  - `app/layout.tsx`: 글꼴 Jua(제목)·Gowun Dodum(본문), 390px 휴대폰 폭 가운데 정렬, 색 변수(`app/globals.css`)
  - `app/page.tsx`: 자리 표시 화면 ("마을을 짓고 있어요"). (2)단계에서 ① 입장으로 바꾼다
  - `lib/env.ts`: 환경 변수 BOM·공백 제거
  - `lib/supabase/server.ts`(service role, `server-only`), `lib/supabase/client.ts`(anon)
  - `supabase/migrations/0001_init.sql`: `courses`, `push_subscriptions`, 교육 코드 자동 생성 트리거(KST 시작일 YYMMDD, 중복 시 2·3…), RLS, 첫 교육 데이터
  - `scripts/check-db.mjs` (`npm run check:db`): 연결, 코드 270119 생성, anon이 code·알림 주소를 못 읽는지 확인
  - `.env.example`, 빈 `.env.local`(gitignore 확인됨)
  - `npm run lint`, `npm run build` 통과
- 2026-12-09 · GitHub 연결: https://github.com/miso3507-ui/dsedu (main). 커밋 작성자는 이 저장소에만 `miso3507-ui` / `miso3507-ui@users.noreply.github.com`. 원격의 첫 커밋(.gitignore)은 우리 .gitignore를 유지해 합쳤다. 푸시는 Windows 자격 증명 관리자 로그인이 필요해서 사용자 터미널에서 한다
- 2026-12-09 · Vercel 배포 연결: https://dsedu.vercel.app/ (main 푸시 시 자동 배포). 자리 표시 화면, 글꼴 Jua·Gowun Dodum, 390px 폭 표시 확인. 환경 변수는 아직 없음

- 2026-12-09 · Supabase 연결: 프로젝트 `dsedu` (ref `vlczmawdmcvbhmkitpbp`, Southeast Asia/Singapore, Free, GitHub 로그인). SQL Editor에서 `0001_init.sql` 실행 성공. `.env.local`에 URL·publishable 키(사용자 아닌 Claude가 입력)·secret 키(사용자가 직접 입력). `npm run check:db` 6개 항목 모두 통과 (코드 270119 자동 생성, anon이 code·push_subscriptions 못 읽음)

- 2026-12-09 · Vercel 환경 변수 3개(Supabase URL, publishable, secret) 사용자가 입력 후 Redeploy. https://dsedu.vercel.app 정상 표시. **(1)단계 완료.** 단, 배포 환경에서 키가 실제로 동작하는지는 (2)단계에서 DB를 처음 읽을 때 확인한다

## 진행 중

- 없음

## 다음 할 것

- (2) 기본 화면: ① 입장, ② 마을(Phaser 3), ③ 건물 안(My홈 교육 목록과 상세, 본사·연수원 패널)

## 미해결 이슈

- 브라우저(anon)는 `courses`의 code 칸 권한이 없어서 `select('*')`가 오류난다. 클라이언트에서는 칸 이름을 적어서 읽는다.
- 교육 시작일을 고치면 트리거가 코드를 다시 만든다(이미 받은 코드가 바뀜). 필요하면 사용자에게 확인.
- Supabase 옛 키(anon/service_role JWT)는 2027년 초 폐지 예정이라 새 키(publishable `sb_publishable_…` / secret `sb_secret_…`)를 쓴다. 환경 변수 이름은 그대로 `..._ANON_KEY`, `..._SERVICE_ROLE_KEY`.
- 앱 안 브라우저 창은 클립보드를 못 쓴다. 비밀 키 복사는 사용자의 기본 브라우저에서 하고, 메모장으로 `.env.local`에 붙인다.
- `0001_init.sql`에 `grant all ... to service_role`을 추가했다(자동 권한 설정을 꺼도 서버가 쓸 수 있게). 실행한 SQL에 이미 포함됨.
- VAPID 키, CRON_SECRET은 (3)단계에서 만든다.
- npm install 때 eslint 10과 eslint-config-next 플러그인 사이 peer 경고가 나오지만 lint는 정상 동작.

## 확인 방법

```
npm run lint
npm run build
npm run check:db   # .env.local 값을 넣은 뒤
npm run dev        # http://localhost:3000
```
