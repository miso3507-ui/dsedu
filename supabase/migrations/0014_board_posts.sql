-- 대신동 자유 게시판 (본사 앞 코르크 게시판)
-- 익명: 이름·별명·연락처는 받지 않는다. 쪽지와 공감 수만 저장한다. 하루 지난 쪽지는 매일 아침 지운다 (lib/board.ts BOARD_DAYS).
-- Supabase 대시보드 > SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 결과는 같다.
create table if not exists public.board_posts (
  id         uuid primary key default gen_random_uuid(),
  topic      text not null check (topic in ('lunch', 'book', 'idea', 'free')),
  body       text not null check (char_length(body) between 1 and 100),
  hearts     integer not null default 0 check (hearts >= 0),
  created_at timestamptz not null default now()
);

create index if not exists board_posts_created_idx on public.board_posts (created_at desc);

alter table public.board_posts enable row level security;
revoke all on public.board_posts from anon, authenticated;
grant all on public.board_posts to service_role;

-- 답글 (쪽지가 지워지면 같이 지워진다)
create table if not exists public.board_replies (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.board_posts (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 60),
  created_at timestamptz not null default now()
);
create index if not exists board_replies_post_idx on public.board_replies (post_id, created_at);
alter table public.board_replies enable row level security;
revoke all on public.board_replies from anon, authenticated;
grant all on public.board_replies to service_role;

-- 공감 +1 / -1 (동시에 눌러도 숫자가 꼬이지 않게 DB에서 더한다)
create or replace function public.board_heart(post_id uuid, delta integer)
returns integer
language sql
as $$
  update public.board_posts
     set hearts = greatest(0, hearts + case when delta > 0 then 1 else -1 end)
   where id = post_id
  returning hearts;
$$;
revoke execute on function public.board_heart(uuid, integer) from public, anon, authenticated;
grant execute on function public.board_heart(uuid, integer) to service_role;

notify pgrst, 'reload schema';
