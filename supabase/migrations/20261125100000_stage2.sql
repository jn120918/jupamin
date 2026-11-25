-- 줍파민 MVP 2단계 (2026-11-25): 사진 저장소 · 인식 호출 기록(분당 제한) · 수거함 인증 함수
-- 익명 로그인 켜기는 SQL 이 아니라 프로젝트 인증 설정(관리 API external_anonymous_users_enabled=true, 2026-11-25 적용)

-- ------------------------------------------------------------ 사진용 비공개 저장소
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pickups', 'pickups', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- 경로 규칙: {user_id}/{pickup_id}.jpg — 본인 폴더만 읽기·올리기(서버는 secret key 로 RLS 우회)
create policy "pickups 사진: 본인 폴더 읽기" on storage.objects for select to authenticated
  using (bucket_id = 'pickups' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "pickups 사진: 본인 폴더 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'pickups' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ------------------------------------------------------------ 인식 API 호출 기록(1인 분당 제한) — 서버 전용
create table public.api_calls (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now()
);
create index api_calls_user_kind_time_idx on public.api_calls (user_id, kind, created_at desc);
alter table public.api_calls enable row level security;   -- 정책 없음 = 앱 키로는 접근 불가

-- ------------------------------------------------------------ 수거함 인증: 대기 줍기 1건을 원자적으로 수집 처리
-- 최근 2시간 안의 가장 최근 '대기' 줍기 하나만. 없으면 빈 결과(= 인증할 줍기 없음 · 중복 인증).
create or replace function public.collect_pickup (p_user uuid, p_bin text)
returns table (pickup_id uuid, item text, points integer, cell_id text, road text)
language plpgsql security definer set search_path = '' as $$
declare
  v_bin public.bins;
  v_pickup public.pickups;
  v_crew uuid;
  v_pts integer;
begin
  select * into v_bin from public.bins b where b.id = p_bin;
  if not found then
    raise exception 'bin_not_found';
  end if;
  select m.crew_id into v_crew from public.members m where m.user_id = p_user;
  select * into v_pickup from public.pickups p
    where p.user_id = p_user and p.status = 'pending' and p.created_at > now() - interval '2 hours'
    order by p.created_at desc
    limit 1
    for update skip locked;
  if not found then
    return;
  end if;
  v_pts := case v_pickup.rarity when 3 then 30 when 2 then 20 else 10 end;
  update public.pickups p
     set status = 'collected', bin_id = p_bin, cell_id = v_bin.cell_id,
         crew_id = coalesce(v_crew, v_pickup.crew_id), raid_id = coalesce(v_pickup.raid_id, v_bin.raid_id),
         points = v_pts, collected_at = now()
   where p.id = v_pickup.id and p.status = 'pending';
  return query
    select v_pickup.id, v_pickup.item, v_pts, v_bin.cell_id, (select c.road from public.cells c where c.id = v_bin.cell_id);
end;
$$;
revoke execute on function public.collect_pickup (uuid, text) from public, anon, authenticated;
grant execute on function public.collect_pickup (uuid, text) to service_role;
