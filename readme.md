# 대신동 (가제)

직원이 휴대폰으로 들어와 캐릭터로 마을을 걸으며 내 교육을 찾고, 교육 코드로 참여하면 교육 전에 알림을 받는 모바일 웹 앱이에요.

## 목적

- 교육 안내를 앱 하나에 모아, 쪽지를 안 봐도 교육 정보를 찾을 수 있게 해요.
- 교육 일주일 전, 하루 전, 사전 과제 마감일 리마인드를 앱이 대신 보내요.
- 실명과 연락처 없이 별명만으로 써요.

## 마을 구성

- **My홈:** 교육 목록을 보고, 교육 코드를 넣어 참여하고 알림을 받아요.
- **본사:** 본사에서 열리는 교육을 보고, 같은 공간의 동료에게 인사해요.
- **연수원:** 연수원에서 열리는 교육을 보고, 같은 공간의 동료에게 인사해요.

## 실행 방법

1. 저장소를 받고 패키지를 설치해요.
   ```
   npm install
   ```
2. `.env.example`을 복사해 `.env.local`을 만들고 값을 채워요.
   ```
   NEXT_PUBLIC_SUPABASE_URL=
   NEXT_PUBLIC_SUPABASE_ANON_KEY=
   SUPABASE_SERVICE_ROLE_KEY=
   NEXT_PUBLIC_VAPID_PUBLIC_KEY=
   VAPID_PRIVATE_KEY=
   CRON_SECRET=
   ```
3. Supabase 대시보드 > SQL Editor에 `supabase/migrations/0001_init.sql`을 붙여 넣고 실행해요. 표 두 개와 첫 교육이 만들어져요. 연결은 아래 명령으로 확인해요.
   ```
   npm run check:db
   ```
4. 개발 서버를 켜요.
   ```
   npm run dev
   ```
5. 휴대폰으로 확인할 때는 Vercel에 배포된 주소로 들어가요. 앱 알림은 https 주소에서만 동작해요.

## 배포

GitHub 저장소의 main 브랜치에 올리면 Vercel이 자동으로 배포해요. 환경 변수는 Vercel 프로젝트 설정에 같은 이름으로 넣어요.

## 사용한 에셋과 출처

| 에셋 | 출처 | 라이선스 |
| --- | --- | --- |
| 글꼴 Jua | Google Fonts | SIL Open Font License 1.1 |
| 글꼴 Gowun Dodum | Google Fonts | SIL Open Font License 1.1 |
| 마을 지도, 건물, 나무, 캐릭터, 방 그림 | 직접 그림 (Phaser 그리기 코드, SVG, CSS) | 이 저장소 |
| 게임 엔진 Phaser 3 | npm `phaser` | MIT License |

## 문서

- `PRD.md`: 무엇을 어떻게 만들지
- `CLAUDE.md`: 개발 원칙
- `current_status.md`: 지금까지 진행 상황
- 대신가족의 노래(`public/music/daishin-family.m4a`): 회사 노래. 사용자가 준 wma 파일을 m4a로 변환. 회사 저작물이라 이 프로젝트 밖에서 쓰지 않는다.
- 연수원 1층 노래 3곡(숲속 산책, 느린 숨 고르기, 구름 위 낮잠): 이 프로젝트에서 직접 지은 곡. 음악 파일 없이 `lib/music.ts`가 Web Audio로 연주한다.
