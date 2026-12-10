-- 강의 도우미: 쉬는 시간 타이머 · OX 퀴즈 · 질문함.
-- Supabase 대시보드 > SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 결과는 같다.
-- 지우는 표나 칸은 없다.

-- 지금 상태 (늘 한 줄, id = 1)
create table if not exists public.live_state (
  id             integer primary key default 1 check (id = 1),
  timer_ends_at  timestamptz,
  timer_label    text check (timer_label is null or char_length(timer_label) <= 20),
  ox_round       uuid,
  ox_question    text check (ox_question is null or char_length(ox_question) between 1 and 60),
  ox_status      text check (ox_status is null or ox_status in ('open', 'revealed')),
  ox_answer      boolean,
  ox_started_at  timestamptz,
  q_open         boolean not null default false,
  q_shown        bigint,
  updated_at     timestamptz not null default now()
);

-- OX 표: 한 판(round)에 한 기기 한 표
create table if not exists public.ox_votes (
  round      uuid not null,
  voter      text not null check (char_length(voter) between 8 and 64),
  nickname   text check (nickname is null or char_length(nickname) between 1 and 10),
  pick       boolean not null,
  created_at timestamptz not null default now(),
  primary key (round, voter)
);

-- 질문 (보낸 사람 별명이 붙는다)
create table if not exists public.live_questions (
  id         bigserial primary key,
  text       text not null check (char_length(text) between 1 and 100),
  nickname   text check (nickname is null or char_length(nickname) between 1 and 10),
  voter      text not null check (char_length(voter) between 8 and 64),
  hidden     boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists live_questions_created_idx on public.live_questions (created_at desc);
create index if not exists live_questions_voter_idx on public.live_questions (voter, created_at desc);

-- 브라우저(anon)는 이 표들을 직접 못 본다. 서버(service role)만 읽고 쓴다.
alter table public.live_state enable row level security;
alter table public.ox_votes enable row level security;
alter table public.live_questions enable row level security;
revoke all on public.live_state, public.ox_votes, public.live_questions from anon, authenticated;
grant all on public.live_state, public.ox_votes, public.live_questions to service_role;
grant usage, select on sequence public.live_questions_id_seq to service_role;
