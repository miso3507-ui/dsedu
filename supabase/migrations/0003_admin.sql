-- 관리자 모드: 비밀번호를 틀린 기록. 15분 안에 5번 틀리면 관리자 로그인을 잠근다.
-- Supabase 대시보드 > SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 결과는 같다.
-- 지우는 표나 칸은 없다.

create table if not exists public.admin_login_failures (
  id bigint generated always as identity primary key,
  failed_at timestamptz not null default now()
);

create index if not exists admin_login_failures_failed_at on public.admin_login_failures (failed_at);

-- 브라우저(anon)는 이 표를 전혀 못 본다. 서버(service role)만 쓴다.
alter table public.admin_login_failures enable row level security;
revoke all on public.admin_login_failures from anon, authenticated;
grant all on public.admin_login_failures to service_role;
