-- 대신동 PRD v1.1 반영
-- 1) courses.floor (교육이 열리는 층), courses.meal (식사) 칸 추가
-- 2) 교육 코드를 시작일(한국 날짜) MMDD 4자리로 바꾼다. 겹치면 뒤에 2, 3...
-- Supabase 대시보드 > SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 결과는 같다.
-- 지우는 칸은 없다. (옛 dinner 칸은 그대로 두고 앱에서 쓰지 않는다)

alter table public.courses add column if not exists floor smallint;
alter table public.courses add column if not exists meal text;

-- 옛 dinner 값을 meal로 옮긴다 ("교육 후 저녁식사 · 장소 미정" → "저녁식사 · 장소 미정")
update public.courses
set meal = case when dinner like '교육 후 %' then substr(dinner, 6) else dinner end
where meal is null and dinner is not null;

-- 첫 교육은 본사 3층
update public.courses
set floor = 3
where floor is null and title = '신임 임원 교육' and building = 'hq';

-- 새 코드 규칙: MMDD
create or replace function public.set_course_code()
returns trigger
language plpgsql
as $$
declare
  base      text;
  candidate text;
  n         int := 1;
begin
  -- 수정할 때 시작일이 그대로면 코드도 그대로 둔다. (코드는 직접 적지 않는다)
  if tg_op = 'UPDATE' and new.starts_at = old.starts_at then
    new.code := old.code;
    return new;
  end if;

  base := to_char(new.starts_at at time zone 'Asia/Seoul', 'MMDD');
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

-- 이미 있는 교육의 코드를 새 규칙으로 다시 만든다 (만든 순서대로)
do $$
declare
  r record;
  base text;
  candidate text;
  n int;
begin
  alter table public.courses disable trigger courses_set_code;
  update public.courses set code = null;
  for r in select id, starts_at from public.courses order by created_at, id loop
    base := to_char(r.starts_at at time zone 'Asia/Seoul', 'MMDD');
    candidate := base;
    n := 1;
    while exists (select 1 from public.courses where code = candidate) loop
      n := n + 1;
      candidate := base || n::text;
    end loop;
    update public.courses set code = candidate where id = r.id;
  end loop;
  alter table public.courses enable trigger courses_set_code;
end;
$$;

-- 브라우저(anon)가 읽을 수 있는 칸에 floor, meal 추가 (code는 여전히 못 읽음)
grant select (floor, meal) on public.courses to anon, authenticated;
