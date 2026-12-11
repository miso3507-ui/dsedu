-- 미래의 나에게 편지 (마을 우체통)
-- 이름·연락처·메일 주소는 받지 않는다. 편지 번호(id)는 쓴 기기에만 저장된다.
-- 도착일(한국 날짜) 아침 9시 알림을 보내면 알림 주소는 지운다. 도착하고 90일이 지나면 편지도 지운다.
create table if not exists public.letters (
  id          uuid primary key default gen_random_uuid(),
  body        text not null check (char_length(body) between 1 and 500),
  written_on  date not null,
  deliver_on  date not null,
  endpoint    text,
  p256dh      text,
  auth        text,
  notified_at timestamptz,
  created_at  timestamptz not null default now()
);

create index if not exists letters_deliver_idx on public.letters (deliver_on);

alter table public.letters enable row level security;
revoke all on public.letters from anon, authenticated;
grant all on public.letters to service_role;

notify pgrst, 'reload schema';
