-- 보안 점검(2026-11-30) 뒤 잠그기
-- 1) 멤버 표(사용자 번호·크루·별명)를 누구나 읽던 것 → 본인 것만. 앱은 본인 것만 읽는다(lib/me.ts), 순위 집계 함수는 멤버 표를 쓰지 않는다
drop policy if exists "members: 누구나 읽기" on public.members;
drop policy if exists "members: 본인 읽기" on public.members;
create policy "members: 본인 읽기" on public.members for select to authenticated using (user_id = (select auth.uid()));

-- 2) 크루 이름·색은 전광판에 그대로 뜨므로 모양을 정해 둔다(이름: 한글·영문·숫자·빈칸, 색: #RRGGBB)
alter table public.crews drop constraint if exists crews_name_chars;
alter table public.crews add constraint crews_name_chars check (name ~ '^[가-힣A-Za-z0-9 ]+$');
alter table public.crews drop constraint if exists crews_color_hex;
alter table public.crews add constraint crews_color_hex check (color ~ '^#[0-9A-Fa-f]{6}$');

-- 3) 예전 한 건짜리 인증 함수(지금은 collect_pickups 만 씀)
drop function if exists public.collect_pickup (uuid, text);
