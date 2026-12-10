-- 칠판 한마디: 회의실·교육장·강당 칠판에 관리자가 쓰는 짧은 글 (방마다 한 줄).
-- Supabase 대시보드 > SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 결과는 같다.
-- 지우는 표나 칸은 없다.

create table if not exists public.room_notes (
  space text primary key check (space ~ '^(hq|training)-[0-9]{1,2}$'),
  message text not null check (char_length(message) between 1 and 40),
  updated_at timestamptz not null default now()
);

-- 브라우저(anon)는 이 표를 직접 못 본다. 서버(service role)가 읽어서 내려 주고, 관리자만 쓴다.
alter table public.room_notes enable row level security;
revoke all on public.room_notes from anon, authenticated;
grant all on public.room_notes to service_role;
