-- 모두의 화분 (연수원 앞 큰길 옆): 모두가 준 물 수를 한 줄에 모은다. 물 10번마다 꽃 한 송이 (lib/garden.ts)
-- 익명: 기기마다 만든 무작위 번호(voter)와 날짜만 저장해서 한 사람이 하루 한 번만 주게 한다. 이틀 지난 기록은 매일 아침 지운다.
-- Supabase 대시보드 > SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 결과는 같다.
create table if not exists public.garden (
  id         integer primary key check (id = 1),
  waters     integer not null default 0 check (waters >= 0),
  updated_at timestamptz not null default now()
);
insert into public.garden (id) values (1) on conflict (id) do nothing;
alter table public.garden enable row level security;
revoke all on public.garden from anon, authenticated;
grant all on public.garden to service_role;

create table if not exists public.garden_waters (
  voter      text not null check (char_length(voter) between 8 and 64),
  day        date not null,
  created_at timestamptz not null default now(),
  primary key (voter, day)
);
alter table public.garden_waters enable row level security;
revoke all on public.garden_waters from anon, authenticated;
grant all on public.garden_waters to service_role;

-- 물 주기: 오늘 처음이면 +1. 동시에 눌러도 숫자가 꼬이지 않게 DB에서 더한다
create or replace function public.garden_water(p_voter text, p_day date)
returns json
language plpgsql
as $$
declare
  v_waters integer;
  v_added  boolean := false;
begin
  insert into public.garden_waters (voter, day) values (p_voter, p_day) on conflict do nothing;
  if found then
    update public.garden set waters = waters + 1, updated_at = now() where id = 1 returning waters into v_waters;
    v_added := true;
  else
    select waters into v_waters from public.garden where id = 1;
  end if;
  return json_build_object('waters', coalesce(v_waters, 0), 'added', v_added);
end;
$$;
revoke execute on function public.garden_water(text, date) from public, anon, authenticated;
grant execute on function public.garden_water(text, date) to service_role;

notify pgrst, 'reload schema';
