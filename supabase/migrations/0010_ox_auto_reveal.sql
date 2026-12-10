-- 0010: OX 정답 자동 공개
-- 문제를 낼 때 정답과 공개 시각을 같이 넣어 두면, 그 시각이 지나 누군가 화면을 읽을 때 서버가 정답을 공개한다.
-- 정답(ox_answer)은 공개 전에는 화면으로 내려보내지 않는다.
alter table public.live_state add column if not exists ox_reveal_at timestamptz;
