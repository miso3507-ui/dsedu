-- OX 게임: 여러 문제를 한 게임으로 묶어 점수를 세고 1등·다 맞힌 사람을 찾는다. + 전광판에 질문 여러 개 띄우기.
-- Supabase 대시보드 > SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 결과는 같다.
-- 지우는 표나 칸은 없다 (칸 다섯과 표 하나를 더한다).

alter table public.live_state
  add column if not exists ox_game            uuid,
  add column if not exists ox_game_status     text check (ox_game_status is null or ox_game_status in ('playing', 'done')),
  add column if not exists ox_game_started_at timestamptz,
  add column if not exists ox_game_total      smallint check (ox_game_total is null or ox_game_total between 1 and 30);

-- 게임 안에서 정답을 공개한 문제들
create table if not exists public.ox_rounds (
  round       uuid primary key,
  game        uuid not null,
  question    text not null check (char_length(question) between 1 and 60),
  answer      boolean not null,
  revealed_at timestamptz not null default now()
);
create index if not exists ox_rounds_game_idx on public.ox_rounds (game, revealed_at);

-- 브라우저(anon)는 직접 못 본다. 서버(service role)만 읽고 쓴다.
alter table public.ox_rounds enable row level security;
revoke all on public.ox_rounds from anon, authenticated;
grant all on public.ox_rounds to service_role;

-- 전광판에 여러 질문 띄우기: 띄운 질문에 표시 (최대 개수는 서버가 지킨다)
alter table public.live_questions
  add column if not exists on_board_at timestamptz;
