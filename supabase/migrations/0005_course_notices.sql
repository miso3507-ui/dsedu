-- 담당자 공지: 교육 참여자에게 급히 보내는 한 줄 알림의 기록.
-- Supabase 대시보드 > SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 결과는 같다.
-- 지우는 표나 칸은 없다. 교육을 지우면 그 교육의 공지도 함께 지워진다.

create table if not exists public.course_notices (
  id         uuid primary key default gen_random_uuid(),
  course_id  uuid not null references public.courses(id) on delete cascade,
  message    text not null check (char_length(message) between 1 and 60),
  sent       integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists course_notices_course_idx
  on public.course_notices (course_id, created_at desc);

-- 브라우저(anon)는 이 표를 직접 못 본다. 서버(service role)가 읽어서 내려 주고, 관리자만 쓴다.
alter table public.course_notices enable row level security;
revoke all on public.course_notices from anon, authenticated;
grant all on public.course_notices to service_role;
