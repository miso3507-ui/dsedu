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
  - `.env.example`, 빈 `.env.local`(gitignore 확인됨), `git init -b main` (커밋은 아직 없음)
  - `npm run lint`, `npm run build` 통과

## 진행 중

- (1) 프로젝트 뼈대 + DB 연결: 사용자 작업 대기
  1. supabase.com에서 프로젝트 만들기 → SQL Editor에서 `0001_init.sql` 실행
  2. `.env.local`에 SUPABASE URL, anon 키, service role 키 넣기 → `npm run check:db` 통과 확인
  3. GitHub 저장소 만들기 → 첫 커밋·푸시 (gh CLI 없음. 사용자가 저장소 주소를 주면 git으로 푸시)
  4. Vercel에서 저장소 가져오기 + 환경 변수 넣기 → 배포 주소 확인

## 다음 할 것

- (1) 남은 일(위) 마친 뒤 (2) 기본 화면: ① 입장, ② 마을(Phaser 3), ③ 건물 안

## 미해결 이슈

- 브라우저(anon)는 `courses`의 code 칸 권한이 없어서 `select('*')`가 오류난다. 클라이언트에서는 칸 이름을 적어서 읽는다.
- 교육 시작일을 고치면 트리거가 코드를 다시 만든다(이미 받은 코드가 바뀜). 필요하면 사용자에게 확인.
- VAPID 키, CRON_SECRET은 (3)단계에서 만든다.
- npm install 때 eslint 10과 eslint-config-next 플러그인 사이 peer 경고가 나오지만 lint는 정상 동작.

## 확인 방법

```
npm run lint
npm run build
npm run check:db   # .env.local 값을 넣은 뒤
npm run dev        # http://localhost:3000
```
