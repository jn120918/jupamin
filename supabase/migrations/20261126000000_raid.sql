-- 3단계: 클린 레이드(행사 모드)
-- 레이드 = 정해진 시간 동안 목표 칸을 크루끼리 치우는 한 판. 동시에 하나만 진행.
-- 진행 중에 수거함 인증을 하면 그 레이드에 자동으로 묶이고, 전광판용 소식(크루·품목·골목만)이 남는다.

-- ------------------------------------------------------------ 레이드: 목표 칸 · 길이
alter table public.raids add column if not exists target_cells text[] not null default '{}';
alter table public.raids add column if not exists minutes integer;
-- starts_at = 실제 시작 시각, ends_at = 끝나는 시각(일찍 끝내면 그때로 당김)
create unique index if not exists raids_one_live_idx on public.raids (status) where status = 'live';

-- ------------------------------------------------------------ 전광판 소식(공개 읽기, 쓰기는 collect_pickup 만)
create table if not exists public.raid_events (
  id bigint generated always as identity primary key,
  raid_id uuid not null references public.raids (id) on delete cascade,
  crew_id uuid references public.crews (id) on delete set null,
  crew_name text,
  crew_color text,
  item text not null,
  cell_id text,
  road text,
  points integer not null,
  first_clear boolean not null default false,   -- 이 레이드에서 그 칸이 처음 정화됨
  created_at timestamptz not null default now()
);
create index if not exists raid_events_raid_idx on public.raid_events (raid_id, id desc);
alter table public.raid_events enable row level security;
create policy "raid_events: 누구나 읽기" on public.raid_events for select to anon, authenticated using (true);
revoke insert, update, delete on public.raid_events from anon, authenticated;
alter publication supabase_realtime add table public.raid_events;

-- ------------------------------------------------------------ 수거함 인증: 진행 중 레이드에 묶고 소식 남기기
create or replace function public.collect_pickup (p_user uuid, p_bin text)
returns table (pickup_id uuid, item text, points integer, cell_id text, road text)
language plpgsql security definer set search_path = '' as $$
declare
  v_bin public.bins;
  v_pickup public.pickups;
  v_crew uuid;
  v_pts integer;
  v_raid uuid;
  v_road text;
  v_seen boolean;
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
  select r.id into v_raid from public.raids r
    where r.status = 'live' and r.starts_at <= now() and now() < r.ends_at
    order by r.starts_at desc limit 1;
  select c.road into v_road from public.cells c where c.id = v_bin.cell_id;
  v_crew := coalesce(v_crew, v_pickup.crew_id);

  update public.pickups p
     set status = 'collected', bin_id = p_bin, cell_id = v_bin.cell_id, crew_id = v_crew,
         raid_id = coalesce(v_raid, v_pickup.raid_id, v_bin.raid_id),
         points = v_pts, collected_at = now()
   where p.id = v_pickup.id and p.status = 'pending';

  if v_raid is not null then
    select exists (
      select 1 from public.pickups p
       where p.raid_id = v_raid and p.status = 'collected' and p.cell_id = v_bin.cell_id and p.id <> v_pickup.id
    ) into v_seen;
    insert into public.raid_events (raid_id, crew_id, crew_name, crew_color, item, cell_id, road, points, first_clear)
    select v_raid, c.id, c.name, c.color, v_pickup.item, v_bin.cell_id, v_road, v_pts, not v_seen
      from (select 1) x left join public.crews c on c.id = v_crew;
  end if;

  return query select v_pickup.id, v_pickup.item, v_pts, v_bin.cell_id, v_road;
end;
$$;
revoke execute on function public.collect_pickup (uuid, text) from public, anon, authenticated;
grant execute on function public.collect_pickup (uuid, text) to service_role;

-- ------------------------------------------------------------ 전광판 집계
-- 크루 순위: 레이드 안에서 수집한 크루만. 점수 → 정화 칸 → 먼저 올린 순
create or replace function public.raid_board (p_raid uuid)
returns table (crew_id uuid, name text, color text, cells bigint, pickups bigint, points bigint, last_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.color, count(distinct p.cell_id), count(*), coalesce(sum(p.points), 0), max(p.collected_at)
    from public.pickups p
    join public.crews c on c.id = p.crew_id
   where p.raid_id = p_raid and p.status = 'collected'
   group by c.id
   order by 6 desc, 4 desc, 7 asc;
$$;

-- 정화된 칸과 그 칸을 '차지'한 크루(그 칸 점수 1위, 같으면 먼저 올린 크루)
create or replace function public.raid_cells (p_raid uuid)
returns table (cell_id text, crew_id uuid, crew_name text, crew_color text, pickups bigint, first_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with t as (
    select p.cell_id, p.crew_id, sum(p.points) as pts, count(*) as n, min(p.collected_at) as first_at
      from public.pickups p
     where p.raid_id = p_raid and p.status = 'collected' and p.cell_id is not null
     group by p.cell_id, p.crew_id
  ), r as (
    select t.*,
           row_number() over (partition by t.cell_id order by t.pts desc, t.first_at) as rk,
           sum(t.n) over (partition by t.cell_id) as total,
           min(t.first_at) over (partition by t.cell_id) as cell_first
      from t
  )
  select r.cell_id, r.crew_id, c.name, c.color, r.total::bigint, r.cell_first
    from r left join public.crews c on c.id = r.crew_id
   where r.rk = 1;
$$;

revoke execute on function public.raid_board (uuid) from public;
revoke execute on function public.raid_cells (uuid) from public;
grant execute on function public.raid_board (uuid) to anon, authenticated;
grant execute on function public.raid_cells (uuid) to anon, authenticated;
