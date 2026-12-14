-- 편지 잠금: 편지는 휴대폰에서 잠근(암호화한) 글자로만 저장한다. 여는 열쇠는 쓴 기기에만 있다.
-- 잠근 글자는 원래 글보다 길어서 길이 제한을 4000자로 늘린다. (원래 글 500자 제한은 화면에서 지킨다)
-- Supabase 대시보드 > SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 결과는 같다. 지우는 데이터는 없다.
alter table public.letters drop constraint if exists letters_body_check;
alter table public.letters add constraint letters_body_check check (char_length(body) between 1 and 4000);

notify pgrst, 'reload schema';
