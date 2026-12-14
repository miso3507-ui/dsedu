-- 마을 입구 플래카드: 칠판 한마디 표(room_notes)에 "village-title"(큰 글씨), "village-sub"(작은 글씨) 자리를 허용한다.
-- Supabase 대시보드 > SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 결과는 같다. 지우는 데이터는 없다.
alter table public.room_notes drop constraint if exists room_notes_space_check;
alter table public.room_notes
  add constraint room_notes_space_check check (space ~ '^((hq|training)-[0-9]{1,2}|village-(title|sub))$');

notify pgrst, 'reload schema';
