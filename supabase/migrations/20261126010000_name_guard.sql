-- 전광판에 크게 뜨는 이름 길이 제한(브라우저가 공개 키로 직접 넣는 값)
alter table public.crews add constraint crews_name_len check (char_length(btrim(name)) between 1 and 24);
alter table public.members add constraint members_nickname_len check (nickname is null or char_length(nickname) <= 24);
