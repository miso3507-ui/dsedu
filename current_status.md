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
  - `supabase/migrations/0001_init.sql`: `courses`, `push_subscriptions`, 교육 코드 자동 생성 트리거(처음엔 YYMMDD, 0002에서 MMDD로 바꿈), RLS, 첫 교육 데이터
  - `scripts/check-db.mjs` (`npm run check:db`): 연결, 코드 270119 생성, anon이 code·알림 주소를 못 읽는지 확인
  - `.env.example`, 빈 `.env.local`(gitignore 확인됨)
  - `npm run lint`, `npm run build` 통과
- 2026-12-09 · GitHub 연결: https://github.com/miso3507-ui/dsedu (main). 커밋 작성자는 이 저장소에만 `miso3507-ui` / `miso3507-ui@users.noreply.github.com`. 원격의 첫 커밋(.gitignore)은 우리 .gitignore를 유지해 합쳤다. 푸시는 Windows 자격 증명 관리자 로그인이 필요해서 사용자 터미널에서 한다
- 2026-12-09 · Vercel 배포 연결: https://dsedu.vercel.app/ (main 푸시 시 자동 배포). 자리 표시 화면, 글꼴 Jua·Gowun Dodum, 390px 폭 표시 확인. 환경 변수는 아직 없음

- 2026-12-09 · Supabase 연결: 프로젝트 `dsedu` (ref `vlczmawdmcvbhmkitpbp`, Southeast Asia/Singapore, Free, GitHub 로그인). SQL Editor에서 `0001_init.sql` 실행 성공. `.env.local`에 URL·publishable 키(사용자 아닌 Claude가 입력)·secret 키(사용자가 직접 입력). `npm run check:db` 6개 항목 모두 통과 (코드 270119 자동 생성, anon이 code·push_subscriptions 못 읽음)

- 2026-12-09 · Vercel 환경 변수 3개(Supabase URL, publishable, secret) 사용자가 입력 후 Redeploy. https://dsedu.vercel.app 정상 표시. **(1)단계 완료.** 단, 배포 환경에서 키가 실제로 동작하는지는 (2)단계에서 DB를 처음 읽을 때 확인한다

- 2026-12-09 · **(2) 기본 화면 완료** (로컬 dev에서 휴대폰 375px·PC로 확인)
  - ① `/` 입장: 별명 1~10자, 빈 값이면 "별명을 넣어 주세요", 저장 후 `/village`. 별명 있으면 바로 `/village`
  - ② `/village`: Phaser 3.90 마을(`components/village/createGame.ts`, 지도·경로 `lib/village-map.ts` 16×26칸, BFS 길찾기). 땅 누르면 걷기, 건물 누르면 문 앞까지 걸어가 `/place/[id]`. [My홈] 버튼, [인사하기] 말풍선 3초, 첫 입장 안내 3초. `?from=hq` 그 건물 문 앞에서 시작, `?go=hq` 그 건물로 걸어가 들어감(F7용)
  - ③ `/place/home|hq|training`: 위 방 그림(CSS) + 내 캐릭터, 아래 패널. My홈: [교육 목록][내 교육] 탭, 카드 펼치면 상세. 본사·연수원: 이 건물 교육 카드, [인사하기]. 빈 상태·불러오기 오류+[다시 시도] 문구 PRD대로
  - `GET /api/courses`: 서버(secret 키)로 끝나지 않은 교육만, code 칸 제외
  - 별명 없이 `/village`, `/place/*`로 오면 `/`로 보낸다

- 2026-12-09 · (3-a) 코드로 참여하고 알림 받기: 코드 쪽 완료 (로컬 확인)
  - `lib/notify-schedule.ts` (F6 규칙, KST) + `lib/notify-schedule.test.ts` 7개 통과 (`npm test`)
  - `POST /api/join`(코드 확인, 서버에서만 비교), `POST /api/subscribe`(코드 재확인 후 push_subscriptions upsert), `GET /api/cron/notify`(CRON_SECRET 필요, 오늘 KST 날짜 알림 발송, 끝난 지 7일 지난 교육 주소 삭제, 404/410 주소 삭제, 확인용 `?date=YYYY-MM-DD`), `vercel.json` cron `0 0 * * *`
  - 참여 흐름(`components/JoinBox.tsx`): [참여하고 알림 받기] → 코드 입력(틀리면 "코드를 다시 확인해 주세요") → 맞으면 참여 완료 저장 → 아이폰+홈 화면 앱 아님이면 안내 그림(`IosGuide`)에서 멈춤 / 알림 미지원 브라우저 안내 / [알림 허용하기] 버튼 → 허용 시 "참여 완료. 1월 15일 오전 9시에 사전 과제 알림을 보내요", 거절 시 "알림이 꺼져 있어요. 휴대폰 설정에서 켤 수 있어요" → [교육 장소로 이동하기] (`/village?from=home&go=hq`)
  - 내 교육: 알림 켜짐/꺼짐, 사전 과제 완료 체크(F9, 기기 저장)
  - PWA: `app/manifest.ts`, `app/icon.tsx`(192·512)·`app/apple-icon.tsx`(직접 그린 집 아이콘), `public/sw.js`(push·notificationclick), `appleWebApp` 메타
  - 사용자 의견 반영: 일시를 한 줄 `27. 1. 19(화) 13:00~17:00`, 건물 안 화면 전체 스크롤(방 그림 200px), 위 바 고정
  - 로컬 확인: 틀린 코드/맞는 코드, 알림 거절 흐름, 내 교육, cron 01-15→사전 과제·01-18→하루 전·01-16→없음, 인증 없으면 401. **실제 알림 도착은 아직 확인 못 함**(앱 안 브라우저는 알림이 막혀 있음)

- 2026-12-09 · **(3-a2) PRD v1.1 반영 완료** (로컬 확인)
  - `supabase/migrations/0002_v1_1.sql` 사용자가 실행: `floor`·`meal` 칸 추가(옛 `dinner`는 남겨 두고 안 씀), 코드 트리거 MMDD 4자리, 첫 교육 코드 0119·층 3·식사 "저녁식사 · 장소 미정". `npm run check:db` 8개 통과
  - 층 고르기(`lib/buildings.ts` FLOORS): 건물에 들어가면 "몇 층으로 갈까요?" + "교육 있음", 층 화면 위 바 "본사 3층 · 회의실" + 층 버튼 줄, 층마다 방 그림(`components/RoomScene`). `/place/hq?floor=3`으로 바로 들어감. [교육 장소로 이동하기] → `/village?from=home&go=hq&floor=3`
  - 식사 줄(있을 때만), 진단 코드 안내(참여 전 문구, 참여 후 "진단 코드 0119" — 기기에 저장한 입력값, 서버는 코드를 안 보냄)
  - 무작위 캐릭터(`lib/avatar-svg.ts`): 옷 색 8 × 머리 4, 성별 구분 없음, `dsd.avatar`에 저장. 마을(Phaser는 base64 data URI만 읽음)·입장·건물 안 같은 그림
  - 확인: 0119 참여 200, 270119·0120 거절 400, /api/courses에 코드 없음, 층 이동·인사 말풍선

- 2026-12-09 · 놀이 추가 (사용자 요청, PRD 반영): 본사 5층 카페 주문하기·The Library 빌리기 흉내(`components/CafeLibrary`, 손에 컵·책, 저장 안 함), 마을 벤치 3개 앉기(`BENCHES` in `lib/village-map.ts`). 건물 안 스크롤은 `.phone` 틀 안에서 일어나서 `window.scrollTo`가 안 됨 → `main.scrollIntoView`
- 2026-12-09 · [활동] 버튼(`components/ActivitySheet`): 마을 벤치에 앉기(가장 가까운 벤치), 회의실·교육장 책상에 앉기, 강당 의자에 앉기, 5층 카페·책 빌리기·내려놓기. 건물 안 방에서도 바닥을 누르면 걸어감(`RoomScene` 위치 %, CSS transition)
- 2026-12-09 · 마을 연못 수영하기, 본사 5층 벤치(앉은 채 커피·책). 두 번째 교육 '승진자 연수' 추가: 2027-01-29(금) 09:00~17:00, 연수원 4층 교육장, 코드 0129. 주제·사전 과제·식사는 아직 없음(받으면 채움). 교육 추가는 `supabase/courses/*.json` + `npm run add:course -- 파일`(중복이면 넣지 않음)
- 2026-12-09 · 사용자 요청으로 [활동] 버튼을 없애고 물건을 눌러서 하게 바꿈: 마을 연못 누르면 수영, 방 안 가구에 `data-obj`(seat/cafe/library) + 반짝임, 카페·책장은 `ActivitySheet`(제목 prop) 창
- 2026-12-09 · `RoomScene`이 앉기·눕기·물 주기 상태를 직접 관리(층 바뀌면 `key`로 초기화). 누른 책상 자리에 앉음, 교육장 책상 3개 새로 그림, 반짝임은 흰 테두리 깜빡임, 안내 문구는 패널 맨 위. My홈 침대 눕기·책상·화분 물 주기(`dsd.plantWater`), 숙소 침대 눕기. 승진자 연수: 사전 과제 '갤럽 강점 검사'(링크 나중), 식사 '점심 뷔페'. 진단 코드 안내는 과제 제목에 '진단'이 있을 때만. 버튼 문구 '교육 장소로 이동하기'
- 2026-12-09 · 관리자 모드 `/admin` 코드 완료(로그인·잠금·목록·추가·고치기, `lib/admin.ts`, `lib/course-input.ts`, `app/api/admin/*`). `0003_admin.sql`은 사용자 실행 대기, Vercel `ADMIN_PASSWORD` 입력 대기(.env.local에는 넣음). 마을 자동 걷기 길 점·'연수원으로 걸어가고 있어요' 안내. 회의실 긴 탁자 → 책상 3개, 연수원 1층 카페 의자·책장·피자 가게(주문 흉내)
- 2026-12-09 · (3-b) 동료 보기·인사·채팅: `lib/presence.ts`(Presence+Broadcast, 공간 village / hq-5 같은 건물-층), 마을 지도에 다른 사람 캐릭터·자세(서기·앉기·수영)·말풍선, 층 안에 다른 사람(앉기·눕기·들고 있는 것), `components/ChatBar.tsx`. 탭 두 개로 로컬 확인. 관리자 0003 SQL 실행됨, Vercel ADMIN_PASSWORD 입력됨
- 2026-12-09 · 연수원 1층 전축(직접 지은 임시 곡 3개, `lib/music.ts`). 사용자가 나중에 회사 사가 등 음악 파일을 보내 주기로 함 → 받으면 `public/music/`에 넣고 파일 재생으로 바꾸고, 출처를 readme.md에 적는다
- 2026-12-09 · 모두 보기 전광판 `/board`(마을 전체 지도, 층별 인원, 방금 들린 말, 오늘의 교육, 접속 QR), `useWatch`(보기만 하는 Presence), `npm run qr` → `접속QR.png`. 전축 곡을 스트레스 해소용 잔잔한 곡 3개로 바꿈
- 2026-12-09 · 고침: 화면을 옮기면(마을→건물→마을) 실시간 연결이 조용히 끊겨 서로 안 보이던 문제. supabase-js가 닫히는 중인 같은 이름 채널을 돌려줘서 생김 → `openChannel`이 이전 채널이 다 닫힌 뒤 연다. 운영 사이트에서 재현·확인
- 2026-12-09 · 고침 2: 화면이 열릴 때 연결이 두 번 시도되면 같은 채널을 돌려받아 닫혀서, 서로 보이긴 해도 움직임이 안 가던 문제 → 같은 이름 채널의 열기·닫기를 차례대로(`inOrder`). 마을·층 이동 후에도 위치가 계속 보내지는 것 확인
- 2026-12-09 · 사용자 요청: 앱을 열 때마다(새 탭·앱 다시 열기) 별명 화면부터. 전에 쓴 별명을 미리 채워 두고 바꿀 수 있음. 같은 방문 안의 새로고침은 그대로. 다른 화면 주소로 바로 와도 별명 확인 뒤 그 화면으로(`?next=`)
- 2026-12-09 · 고침 3(근본): supabase-js가 채널을 이름으로만 지워서, 닫히는 채널이 같은 이름의 새 채널까지 지워 움직임이 안 가던 문제(1·2차 고침으로도 때때로 남음). 이제 공간마다 채널을 하나만 열어 두고 닫지 않음. 화면을 떠나면 untrack만. 마을 걷기·층 이동·복귀 후 걷기 모두 서버에서 위치 갱신 확인
- 2026-12-10 · 새 노트북으로 옮김: GitHub에서 clone, Node.js 26.15 (winget), `npm install`, `.env.local`에 Supabase URL·publishable·secret 키(사용자가 입력). `npm run check:db` 8개 통과. VAPID 키 2개·CRON_SECRET·ADMIN_PASSWORD는 아직 비어 있음(Vercel에서 가져와 넣으면 로컬 알림·관리자 동작). 개발 서버 설정은 `MYAPP\.claude\launch.json`(저장소 밖, `npm --prefix dsedu run dev`)
- 2026-12-10 · 고침: 사람이 보였다 안 보였다 하던 문제(특히 마을). 걷는 동안 위치를 0.25초마다 Presence `track`으로 보내 Supabase Presence 한도(무료 초당 약 20건)에 쉽게 걸리고, 명단에서 잠깐 빠지면 바로 지워서 깜빡였다. 이제 위치·자세는 Broadcast `move`(0.25초), Presence는 2초에 한 번 이하. 받는 쪽은 명단에서 빠져도 6초 동안 그대로 보여 주고(`Roster`), 떠날 때는 `bye`로 바로 지운다. 탭 두 개로 마을 37초 걷기 동안 인원 표시가 한 번도 안 바뀌고, 건물에 들어가면 바로 빠지는 것 확인
- 2026-12-10 · 고침: 방 그림 위쪽(창문·책장)이 잘리고 휴대폰에서 방이 너무 작던 문제. 사람·가구 자리 기준인 200px 상자는 그대로 두고, 그 위에 화면 높이에 맞춰 벽을 더 그린다(`.roomBox` `--extra: clamp(60px, 16dvh, 170px)`). 아래 패널이 덮는 20px만큼 바닥도 더 그린다. 전광판은 예전 크기 그대로. 앉기 위치 확인
- 2026-12-10 · 마을로 나올 때 마지막 건물 문 앞에서 시작(`dsd.lastPlace`, sessionStorage). 휴대폰 뒤로 가기로 `?from=` 없이 와도 적용
- 2026-12-10 · 연수원 앞 공터 공놀이(PRD 반영): `PLAYGROUND` 7×7, `HOOP`, `SOCCER_GOAL` 2칸(`lib/village-map.ts`), 공·골대 그리기와 밀어서 차기·던지기(`createGame.ts` aim*/kickSoccer/throwBasket). 골인 말풍선은 `onShout`→say로 같은 마을에 보냄. 연못은 가로 3 × 세로 4칸(`POND`, `POND_SWIM`). 로컬에서 축구 골인·농구 골인 확인
- 2026-12-10 · 알림: 로컬 `.env.local`에 VAPID 키가 없고 앱 안 브라우저는 알림을 못 써서 로컬 테스트 불가. 운영(Vercel)에 VAPID 2개·CRON_SECRET이 들어갔는지 사용자 확인 필요
- 2026-12-10 · 벽시계(`WallClock` in `RoomScene.tsx`): 회의실·교육장, 한국 시간 1초마다. 확인함
- 2026-12-10 · 칠판 한마디: `0004_room_notes.sql`(사용자 실행 대기), `lib/room-notes.ts`(`BOARD_ROOMS`), `GET /api/notes`, `PUT /api/admin/notes`, 관리자 화면 '칠판 한마디' 칸, `useRoomNotes`(1분마다)로 방·전광판에 표시. 표가 없으면 빈 칠판. 0004 사용자 실행함. 로컬에서 관리자 로그인 → 3개 방 쓰기·표시, 41자·칠판 없는 방 400, 로그인 없이 401 확인 후 테스트 글은 지움. 로컬 `.env.local`의 ADMIN_PASSWORD는 이 컴퓨터 전용 테스트 값(`local-…`)이라 운영(Vercel) 비밀번호와 다르다
- 2026-12-10 · 알림 원인: Vercel에 `NEXT_PUBLIC_VAPID_PUBLIC_KEY`가 없었다(비밀 키·CRON_SECRET은 있음). 새 VAPID 키 쌍을 만들어 `.env.local`에 넣음 → 사용자가 Vercel에 공개 키 추가·비밀 키 교체·Redeploy 하기로 함
- 2026-12-10 · 관리자 '내 폰으로 테스트 알림'(`POST /api/admin/test-push`, 저장 안 함). 로그인 없이 401, 잘못된 주소 400 확인. 실제 폰 도착은 Vercel 키 반영 뒤 확인
- 2026-12-10 · Vercel에 새 공개 키 추가(Config)·비밀 키 교체(Secret)·Redeploy 완료. 사용자 휴대폰에서 테스트 알림 도착 확인 ✅
- 2026-12-10 · 30명 부하 시험: 시험용 채널에 접속 30개가 0.25초마다 위치를 20초간 보냄 → 끊김·오류 0, 각자 약 96% 수신. 최대 30명(전원 동시 이동)도 무료 플랜으로 버팀
- 2026-12-10 · 내 교육 '알림 꺼짐'을 누르면 다시 허용을 묻고 켜지게 함(처음 거절 후 설정에서 켠 직원용). 거절 상태면 폰 종류별 설정 안내. 실제 폰 허용 흐름은 배포 후 확인
- 2026-12-10 · 사용자 확인: 직원 폰에서 '알림 꺼짐 → 켜기'로 알림 켜짐 ✅
- 2026-12-10 · 담당자 공지 알림(관리자 교육 카드 [📢 공지 보내기], 확인 창, 오늘 보낸 수·알림 켠 기기 수, 직원 카드에 최근 공지 📢 줄). DB 표 course_notices(0005) 사용자 실행 완료. 알림 기기 0대인 교육으로 보내기·카드 📢 표시·61자 400·로그인 없이 401 확인 후 시험 공지 지움
- 2026-12-10 · [📅 내 캘린더에 추가](/api/ics/[id], 1시간 전 알림 포함) 화면·파일 확인
- 2026-12-10 · 마을 현수막: 교육 날 그 건물 지붕 위 현수막+문 앞 꽃가루, 누르면 그 건물 교육 층으로 들어감(날짜를 하루 당겨 로컬 확인 후 되돌림). 전광판에도 표시
- 2026-12-10 · 숨은 고양이 찾기: 관리자 [🐱] 시작(숨길 곳·힌트)/끝내기, 서버가 자리 무작위, 화면 위 띠(마을·건물·My홈·전광판), 마을은 걸어가 닿으면·방은 누르면 찾기, 처음 한 명만 인정(DB 조건부 update), 서버가 Realtime httpSend로 방송 + 30초마다 다시 읽기. DB 표 cat_game(0006) 사용자 실행 완료. 로컬 두 판 확인(마을에서 직접 찾기, 연수원 4층에서 다른 사람이 찾으면 새로고침 없이 띠가 바뀜, 늦은 찾기 거절) 후 놀이 끝내 둠
- 메모: 고양이를 찾으면 내 말풍선 "고양이를 찾았어요! 🎉"를 같은 공간에도 보낸다(채팅과 같은 방송)
- 2026-12-10 · 마을 하늘: 한국 시간 밤낮 색(노을·밤·새벽), 밤에 창문·문 위 등 켜짐, 겨울(12~2월) 눈·지붕 눈, 12월 본사 앞 크리스마스트리(전구 반짝). 전광판도 같음. 개발 화면 ?sky=21&month=12로 밤·12월 확인(세로·가로 보기)
- 2026-12-10 · 박수·리액션: 회의실·교육장·강당에 [👏 😂 💡 ❤️], 같은 방 모두와 전광판 그 방에 이모지가 떠오름(0.4초 간격 제한, 저장 안 함). 두 탭으로 전광판 수신 확인
- 2026-12-10 · 리액션을 마을과 모든 층으로 넓힘 (마을은 누른 사람 머리 위로). 층에서는 작은 인사하기 옆 한 줄
- 2026-12-10 · 강의 도우미 (DB 0007 `live_state`·`ox_votes`·`live_questions`, 사용자가 실행함): 관리자 [🎤 강의 도우미]에서 쉬는 시간 타이머, OX 퀴즈(공터 오른쪽 O·왼쪽 X, 걸어가 멈춘 쪽이 답), 질문함(익명 없음, 별명 붙음, 15초 간격, 전광판에 띄우기·숨기기). 화면 위 띠(LiveBar)와 전광판 아래 큰 판(LiveBoard). 푸시 없음. 로컬 확인: API 전부(잘못된 값 400, 닫힘 409, 너무 잦음 429), 마을에서 O 버튼 → O 쪽으로 걸어가 1표, X 쪽을 눌러 걸어가면 X로 바뀜, 정답 공개 화면, 질문 보내기, 관리자 카드, 전광판 판. 시험 데이터는 지움
- 2026-12-10 · 화면 위 알림을 칩 한 줄로(새 소식 4초 펼침, 누르면 펼침/접기), 질문·답변 공개(DB 0008 답변 칸 — 사용자 실행 필요, 없으면 목록만 비어 있음), 관리자 [📺 전광판 열기]. 로컬에서 가짜 데이터로 칩 4개 한 줄(높이 33px)·질문·답변 펼침 확인
- 주의: 로컬과 실제 사이트가 같은 DB라, 시험으로 켠 타이머·OX가 실제 직원 화면에도 약 1분 보였음(바로 끔). 앞으로 강의 도우미 시험은 가짜 데이터나 숨긴 질문으로만
- 2026-12-10 · OX 맞힌 사람 별명 공개, OX 게임(문제 수 1~30, 점수·순위, 정한 수만큼 공개하면 자동 결과 발표, 다 맞힌 사람/1등·공동 1등), 전광판 질문 최대 4개(DB 0009, 사용자 실행함). 가짜 게임으로 채점 확인(3점 1등, 2점 공동 2등, 0점 4등), 화면은 가짜 데이터로 확인. 예전 한 개 띄운 질문(q_shown)은 새 목록으로 자동 이동. 배포 56096be
- 확인 필요: "바로 답변하기"가 관리자 질문 아래 답변 칸으로 충분한지 사용자에게 물어봄
- 다음 후보: 건물 귀엽게 꾸미기(본사 시계탑·깃발, 연수원 종·동그란 창, My홈 굴뚝 연기·우체통·화분, 줄무늬 차양), 마을 입구 "어서 와요, 대신동" 표지판 — 사용자에게 제안만 함
- '오늘의 슛왕'은 사용자가 원하지 않음

## 진행 중

- (3-a) 배포: Vercel 환경 변수에 `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET` 넣고 Redeploy (사용자 작업) → 휴대폰에서 실제 참여·알림 도착 확인

## 다음 할 것

- (3-b) 동료 보기와 인사 (Realtime Presence)

## 미해결 이슈

- 브라우저(anon)는 `courses`의 code 칸 권한이 없어서 `select('*')`가 오류난다. 클라이언트에서는 칸 이름을 적어서 읽는다.
- 교육 시작일을 고치면 트리거가 코드를 다시 만든다(이미 받은 코드가 바뀜). 필요하면 사용자에게 확인.
- Supabase 옛 키(anon/service_role JWT)는 2027년 초 폐지 예정이라 새 키(publishable `sb_publishable_…` / secret `sb_secret_…`)를 쓴다. 환경 변수 이름은 그대로 `..._ANON_KEY`, `..._SERVICE_ROLE_KEY`.
- 앱 안 브라우저 창은 클립보드를 못 쓴다. 비밀 키 복사는 사용자의 기본 브라우저에서 하고, 메모장으로 `.env.local`에 붙인다.
- `0001_init.sql`에 `grant all ... to service_role`을 추가했다(자동 권한 설정을 꺼도 서버가 쓸 수 있게). 실행한 SQL에 이미 포함됨.
- (2)단계 임시: 마을 위 바는 항상 "지금 나 혼자예요", 인사는 내 화면에만 보인다. (3-b)에서 Presence로 바꾼다
- 마을 지도 배치(본사 위, 연수원 왼쪽 가운데, My홈 오른쪽 아래, 연못)는 임의로 정했다
- 개발 서버: `.claude/launch.json`의 `dev` (npm run dev, 3000번)
- VAPID 키·CRON_SECRET은 2026-12-09에 만들어 `.env.local`에 넣었다 (web-push 4.0, 이름 있는 import만 됨)
- 채팅하기: 사용자가 "꼭 있게" 요청(2026-12-09). 같은 공간 사람끼리 말풍선으로. (3-b) Presence와 함께 만든다. 직원 실명 없이 별명만, 저장하지 않는 휘발성 메시지로 계획
- Vercel Hobby 요금제의 Cron은 정해진 시각부터 1시간 안 아무 때나 실행될 수 있다 → 알림이 09:00~09:59 사이에 갈 수 있다
- 아이폰은 사파리와 홈 화면 앱의 저장 공간이 따로라서, 홈 화면 앱에서 별명·참여를 다시 해야 한다
- 알림 미지원 브라우저(카카오톡 안 브라우저 등) 안내 문구는 PRD에 없어서 새로 넣었다
- 내 교육에서 알림이 꺼져 있을 때 다시 켜는 버튼은 없다(코드를 다시 넣어야 해서). 필요하면 사용자에게 묻기
- npm install 때 eslint 10과 eslint-config-next 플러그인 사이 peer 경고가 나오지만 lint는 정상 동작.

## 확인 방법

```
npm run lint
npm run build
npm test           # 알림 날짜 규칙
npm run check:db   # .env.local 값을 넣은 뒤
npm run dev        # http://localhost:3000
```
