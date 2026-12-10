-- 숨은 고양이 찾기: 지금 놀이 한 판 (늘 한 줄, id = 1).
-- Supabase 대시보드 > SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 결과는 같다.
-- 지우는 표나 칸은 없다.

create table if not exists public.cat_game (
  id         integer primary key default 1 check (id = 1),
  round      uuid not null default gen_random_uuid(),
  status     text not null check (status in ('playing', 'found', 'stopped')),
  place      text not null check (place = 'village' or place ~ '^(hq|training)-[0-9]{1,2}$'),
  x          real not null,
  y          real not null,
  hint       text check (hint is null or char_length(hint) <= 30),
  started_at timestamptz not null default now(),
  winner     text check (winner is null or char_length(winner) between 1 and 10),
  found_at   timestamptz
);

-- 브라우저(anon)는 이 표를 직접 못 본다. 서버(service role)만 읽고 쓴다.
alter table public.cat_game enable row level security;
revoke all on public.cat_game from anon, authenticated;
grant all on public.cat_game to service_role;
