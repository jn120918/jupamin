-- 줍파민 MVP 스키마 v1 (2026-11-25)
-- 원칙: 참여자(익명 로그인 포함, role=authenticated)는 자기 줍기를 '대기'로만 넣는다.
--       수거함 인증·포인트 지급은 서버(secret key, RLS 우회)만 한다. 수거함 비밀값은 앱에서 읽을 수 없다.

create extension if not exists postgis with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ------------------------------------------------------------ 크루
create table public.crews (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 24),
  color text not null default '#D2F54A',
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------ 멤버(사용자 ↔ 크루)
create table public.members (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  crew_id uuid references public.crews (id) on delete set null,
  nickname text check (char_length(nickname) <= 24),
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------ 칸(pipeline/build_risk.py 의 40m 육각 칸)
create table public.cells (
  id text primary key,                 -- 'K{q}_{r}'(건대) · 'T{q}_{r}'(뚝섬)
  area text not null check (area in ('kondae', 'ttukseom', 'venue')),
  road text,
  geom extensions.geometry (Polygon, 4326) not null,
  base_risk real not null default 0
);
create index cells_geom_idx on public.cells using gist (geom);

-- ------------------------------------------------------------ 레이드(행사 모드)
create table public.raids (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  area text not null,
  status text not null default 'ready' check (status in ('ready', 'live', 'ended')),
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------ 수거함(QR = 서명된 인증 링크)
create table public.bins (
  id text primary key,                 -- QR 에 들어가는 수거함 번호
  label text not null,                 -- 표시 이름(예: 동일로22길)
  cell_id text references public.cells (id),
  raid_id uuid references public.raids (id) on delete set null,
  secret text not null default encode(extensions.gen_random_bytes(16), 'hex'),
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------ 줍기 기록
create table public.pickups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  crew_id uuid references public.crews (id) on delete set null,
  raid_id uuid references public.raids (id) on delete set null,
  item text,
  material text,
  brand text,
  confidence real check (confidence between 0 and 1),
  rarity smallint not null default 1 check (rarity between 1 and 3),
  photo_path text,
  status text not null default 'pending' check (status in ('pending', 'collected', 'rejected')),
  bin_id text references public.bins (id),
  cell_id text references public.cells (id),
  points integer not null default 0,
  created_at timestamptz not null default now(),
  collected_at timestamptz
);
create index pickups_crew_idx on public.pickups (crew_id);
create index pickups_raid_status_idx on public.pickups (raid_id, status);
create index pickups_user_idx on public.pickups (user_id);
create index pickups_cell_collected_idx on public.pickups (cell_id) where status = 'collected';

-- ------------------------------------------------------------ 행 수준 보안
alter table public.crews enable row level security;
alter table public.members enable row level security;
alter table public.cells enable row level security;
alter table public.raids enable row level security;
alter table public.bins enable row level security;
alter table public.pickups enable row level security;

create policy "crews: 누구나 읽기" on public.crews for select to anon, authenticated using (true);
create policy "crews: 로그인 사용자 생성" on public.crews for insert to authenticated
  with check (created_by = (select auth.uid()));

create policy "members: 누구나 읽기" on public.members for select to anon, authenticated using (true);
create policy "members: 본인 등록" on public.members for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "members: 본인 수정" on public.members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "cells: 누구나 읽기" on public.cells for select to anon, authenticated using (true);
create policy "raids: 누구나 읽기" on public.raids for select to anon, authenticated using (true);

-- 수거함: 행은 읽을 수 있지만 secret 열은 권한에서 뺌(열 단위 권한)
create policy "bins: 누구나 읽기" on public.bins for select to anon, authenticated using (true);
revoke select on public.bins from anon, authenticated;
grant select (id, label, cell_id, raid_id, created_at) on public.bins to anon, authenticated;

-- 줍기: 본인 것만 '대기·0점·미인증'으로 넣고, 본인 것만 읽음. 인증(수정)은 서버만.
create policy "pickups: 본인 대기 등록" on public.pickups for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending' and points = 0 and bin_id is null and collected_at is null
  );
create policy "pickups: 본인 읽기" on public.pickups for select to authenticated
  using (user_id = (select auth.uid()));

-- ------------------------------------------------------------ 집계(전광판·지도) — 개인 정보 없이 합계만
create or replace function public.crew_scores (p_raid uuid default null)
returns table (crew_id uuid, name text, color text, cells bigint, pickups bigint, points bigint)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.color,
         count(distinct p.cell_id) filter (where p.status = 'collected'),
         count(p.id) filter (where p.status = 'collected'),
         coalesce(sum(p.points) filter (where p.status = 'collected'), 0)
  from public.crews c
  left join public.pickups p on p.crew_id = c.id and (p_raid is null or p.raid_id = p_raid)
  group by c.id
  order by 6 desc, 4 desc, c.created_at;
$$;

create or replace function public.lit_cells (p_raid uuid default null)
returns table (cell_id text, pickups bigint, last_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.cell_id, count(*), max(p.collected_at)
  from public.pickups p
  where p.status = 'collected' and p.cell_id is not null and (p_raid is null or p.raid_id = p_raid)
  group by p.cell_id;
$$;

revoke execute on function public.crew_scores (uuid) from public;
revoke execute on function public.lit_cells (uuid) from public;
grant execute on function public.crew_scores (uuid) to anon, authenticated;
grant execute on function public.lit_cells (uuid) to anon, authenticated;

-- ------------------------------------------------------------ 실시간(전광판)
alter publication supabase_realtime add table public.raids;
alter publication supabase_realtime add table public.pickups;
