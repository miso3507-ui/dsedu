-- 대신동 (1)단계: courses, push_subscriptions 표와 교육 코드 자동 생성
-- Supabase 대시보드 > SQL Editor에 통째로 붙여 넣고 Run 하면 된다.
-- 여러 번 실행해도 같은 결과가 나오도록 썼다.

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────
-- courses: 교육
-- ─────────────────────────────────────────────
create table if not exists public.courses (
  id            uuid primary key default gen_random_uuid(),
  title         text not null,
  code          text unique,            -- 트리거가 자동으로 채운다. 직접 적지 않는다.
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  building      text not null check (building in ('hq', 'training')),
  room          text not null,
  topic         text,
  pretask_title text,
  pretask_url   text,
  pretask_due   date,
  dinner        text,
  created_at    timestamptz not null default now(),
  constraint courses_time_order check (ends_at > starts_at)
);

-- 교육 코드: 시작일(한국 시간)의 YYMMDD. 같은 날 코드가 이미 있으면 뒤에 2, 3...을 붙인다.
create or replace function public.set_course_code()
returns trigger
language plpgsql
as $$
declare
  base      text;
  candidate text;
  n         int := 1;
begin
  -- 수정할 때 시작일이 그대로면 코드도 그대로 둔다.
  if tg_op = 'UPDATE' and new.starts_at = old.starts_at then
    new.code := old.code;
    return new;
  end if;

  base := to_char(new.starts_at at time zone 'Asia/Seoul', 'YYMMDD');
  candidate := base;
  while exists (
    select 1 from public.courses c where c.code = candidate and c.id <> new.id
  ) loop
    n := n + 1;
    candidate := base || n::text;
  end loop;

  new.code := candidate;
  return new;
end;
$$;

drop trigger if exists courses_set_code on public.courses;
create trigger courses_set_code
  before insert or update on public.courses
  for each row execute function public.set_course_code();

-- ─────────────────────────────────────────────
-- push_subscriptions: 교육에 참여한 기기의 알림 주소 (이름·연락처 없음)
-- ─────────────────────────────────────────────
create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  course_id  uuid not null references public.courses(id) on delete cascade,
  endpoint   text not null,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now(),
  unique (course_id, endpoint)
);

create index if not exists push_subscriptions_course_idx
  on public.push_subscriptions (course_id);

-- ─────────────────────────────────────────────
-- 접근 권한
-- 서버(service role)는 RLS를 건너뛰므로 모든 칸을 읽고 쓸 수 있다.
-- 브라우저(anon)는 courses를 읽을 수만 있고, code 칸은 읽을 수 없다.
-- push_subscriptions는 브라우저에서 전혀 못 건드린다.
-- ─────────────────────────────────────────────
alter table public.courses enable row level security;
alter table public.push_subscriptions enable row level security;

drop policy if exists courses_read on public.courses;
create policy courses_read on public.courses
  for select to anon, authenticated using (true);

revoke all on public.courses from anon, authenticated;
grant select (
  id, title, starts_at, ends_at, building, room, topic,
  pretask_title, pretask_url, pretask_due, dinner, created_at
) on public.courses to anon, authenticated;

revoke all on public.push_subscriptions from anon, authenticated;

-- 프로젝트 설정에서 "Grant API access to new tables automatically"를 꺼도 서버가 쓸 수 있도록 명시한다.
grant all on public.courses, public.push_subscriptions to service_role;

-- ─────────────────────────────────────────────
-- 첫 교육 데이터 (code는 넣지 않는다 → 트리거가 270119를 만든다)
-- ─────────────────────────────────────────────
insert into public.courses (
  title, starts_at, ends_at, building, room, topic,
  pretask_title, pretask_url, pretask_due, dinner
)
select
  '신임 임원 교육',
  '2027-01-19 13:00+09',
  '2027-01-19 17:00+09',
  'hq',
  '3층 3·4회의실',
  '신임 임원의 역할 및 조직관리',
  '1:1 코칭을 위한 멘탈체크업 진단',
  'https://mentalcheckup2.netlify.app/?c=Dn6b3W',
  '2027-01-15',
  '교육 후 저녁식사 · 장소 미정'
where not exists (
  select 1 from public.courses
  where title = '신임 임원 교육' and starts_at = '2027-01-19 13:00+09'
);
