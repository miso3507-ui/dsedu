-- 질문함 답변: 담당자가 답을 달면 그 질문과 답이 모든 직원에게 공개된다.
-- Supabase 대시보드 > SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 결과는 같다.
-- 지우는 표나 칸은 없다 (칸 두 개를 더한다).

alter table public.live_questions
  add column if not exists answer text check (answer is null or char_length(answer) between 1 and 200),
  add column if not exists answered_at timestamptz;

create index if not exists live_questions_answered_idx on public.live_questions (answered_at desc) where answer is not null;
