-- 어뷰징 대책(기획안 4-3, 2026-11-30): '집 쓰레기를 가져와 포인트 벌기'·'같은 쓰레기 반복 촬영'을 점수 규칙으로 막는다.
-- 수거는 언제나 기록한다(골목이 깨끗해진 건 사실이고, 구청·기업 리포트 데이터가 된다). 막는 건 점수뿐이다.
--   ① 보상 시간: 사진을 찍은 시각이 밤 21시~새벽 3시(한국 시각)일 때만 점수. 진행 중 레이드가 있거나 운영자가 '행사 보상 시간'을 열었으면 언제나.
--   ② 1인 하룻밤 상한: 점수를 받은 줍기는 하룻밤(06시 기준) nightCap 개까지.
--   ③ 칸 몫(칸 청결도 비례): 칸마다 하룻밤 점수를 주는 쓰레기 몫 = 위험 기본값(base_risk) × cellPerRisk(최소 cellMin, 최대 cellMax).
--      더러운 칸일수록 몫이 크고, 몫을 다 채운 칸(다 치운 칸)에 더 넣어도 점수는 없다 — 개수가 아니라 칸이 깨끗해진 만큼 보상.
--   점수를 못 받은 이유는 pickups.gate 에 남긴다(off_hours · night_cap · cell_full). 규칙 숫자는 앱 src/lib/rules.ts 가 p_rules 로 넘긴다.
-- 같은 사진 다시 올리기는 인식 API 가 사진 지문(photo_hash)으로 막고, 얼굴·번호판은 저장 전에 흐린다(blurred = 흐린 곳 수).

-- ------------------------------------------------------------ 운영 설정(한 줄): 행사 보상 시간
create table if not exists public.play_rules (
  id integer primary key default 1 check (id = 1),
  open_until timestamptz, -- 운영자가 연 행사 보상 시간이 끝나는 시각(시연·행사용). 지나면 다시 밤 21시~새벽 3시만
  updated_at timestamptz not null default now()
);
insert into public.play_rules (id) values (1) on conflict (id) do nothing;
alter table public.play_rules enable row level security; -- 정책 없음 = 서버만

-- ------------------------------------------------------------ 줍기: 점수 못 받은 이유 · 사진 지문 · 흐린 곳
alter table public.pickups add column if not exists gate text check (gate in ('off_hours', 'night_cap', 'cell_full'));
alter table public.pickups add column if not exists photo_hash text; -- 64비트 dHash(16진 16자)
alter table public.pickups add column if not exists blurred smallint not null default 0;
create index if not exists pickups_user_time_idx on public.pickups (user_id, created_at desc);
create index if not exists pickups_crew_time_idx on public.pickups (crew_id, created_at desc) where photo_hash is not null;
create index if not exists pickups_cell_time_idx on public.pickups (cell_id, collected_at) where status = 'collected';

-- ------------------------------------------------------------ 수거함 인증(반환 칼럼이 늘어 다시 만든다)
drop function if exists public.collect_pickups (uuid, text, jsonb);
create function public.collect_pickups (p_user uuid, p_bin text, p_rules jsonb)
returns table (
  pickup_id uuid, item text, points integer, bonus integer, new_item boolean, set_done text, evolved boolean, cell_id text, road text,
  gate text, night_n integer, night_cap integer, cell_n integer, cell_target integer
)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_bin public.bins;
  v_p public.pickups;
  v_crew uuid;
  v_raid uuid;
  v_road text;
  v_rule jsonb;
  v_group text;
  v_slot boolean;
  v_base integer;
  v_bonus integer;
  v_new boolean;
  v_evo boolean;
  v_set text;
  v_seen boolean;
  v_have text[];
  v_need text[];
  v_counts jsonb;
  v_cnt integer;
  v_gate text;
  v_gated boolean := p_rules ? 'rewardFrom'; -- 규칙 숫자를 안 넘기는 옛 앱이면 예전처럼 막지 않음(먼저 적용해도 운영이 안 깨지게)
  v_hour integer;
  v_open boolean;
  v_night timestamptz;
  v_night_n integer;
  v_cell_n integer;
  v_target integer;
  v_new_bonus integer := coalesce((p_rules ->> 'newBonus')::integer, 20);
  v_set_bonus integer := coalesce((p_rules ->> 'setBonus')::integer, 50);
  v_evo_at integer := coalesce((p_rules ->> 'evoAt')::integer, 10);
  v_evo_bonus integer := coalesce((p_rules ->> 'evoBonus')::integer, 30);
  v_mult numeric := greatest(1, least(3, coalesce((p_rules ->> 'crowdMult')::numeric, 1)));
  v_level text := nullif(p_rules ->> 'crowdLevel', '');
  v_from integer := coalesce((p_rules ->> 'rewardFrom')::integer, 21);
  v_to integer := coalesce((p_rules ->> 'rewardTo')::integer, 3);
  v_cap integer := greatest(1, coalesce((p_rules ->> 'nightCap')::integer, 30));
  v_per_risk numeric := coalesce((p_rules ->> 'cellPerRisk')::numeric, 3);
  v_cell_min integer := coalesce((p_rules ->> 'cellMin')::integer, 20);
  v_cell_max integer := coalesce((p_rules ->> 'cellMax')::integer, 120);
begin
  -- 같은 사람이 동시에 두 번 인증해도 상한 계산이 엇갈리지 않게
  perform pg_advisory_xact_lock(hashtext('collect:' || p_user::text));
  select * into v_bin from public.bins b where b.id = p_bin;
  if not found then
    raise exception 'bin_not_found';
  end if;
  select m.crew_id into v_crew from public.members m where m.user_id = p_user;
  select r.id into v_raid from public.raids r
    where r.status = 'live' and r.starts_at <= now() and now() < r.ends_at
    order by r.starts_at desc limit 1;
  select c.road, least(v_cell_max, greatest(v_cell_min, round(c.base_risk * v_per_risk)::integer)) into v_road, v_target
    from public.cells c where c.id = v_bin.cell_id;
  v_target := coalesce(v_target, v_cell_min);
  -- 행사 보상 시간: 진행 중 레이드 또는 운영자가 연 시간
  v_open := v_raid is not null or coalesce((select pr.open_until > now() from public.play_rules pr where pr.id = 1), false);
  -- 하룻밤 = 한국 시각 06시부터
  v_night := (date_trunc('day', (now() at time zone 'Asia/Seoul') - interval '6 hours') + interval '6 hours') at time zone 'Asia/Seoul';
  select count(*) into v_night_n from public.pickups p
    where p.user_id = p_user and p.status = 'collected' and p.collected_at >= v_night and p.gate is null;
  select count(*) into v_cell_n from public.pickups p
    where p.cell_id = v_bin.cell_id and p.status = 'collected' and p.collected_at >= v_night;
  -- 이미 모은 도감 칸 · 품목별 수거 횟수
  select coalesce(array_agg(distinct p.item), '{}') into v_have
    from public.pickups p where p.user_id = p_user and p.status = 'collected';
  select coalesce(jsonb_object_agg(x.item, x.n), '{}'::jsonb) into v_counts
    from (select p.item, count(*) as n from public.pickups p where p.user_id = p_user and p.status = 'collected' group by p.item) x;

  for v_p in
    select * from public.pickups p
     where p.user_id = p_user and p.status = 'pending' and p.created_at > now() - interval '2 hours'
     order by p.created_at
     limit 20
     for update skip locked
  loop
    v_rule := coalesce(p_rules -> 'items' -> v_p.item, p_rules -> 'items' -> 'other', '{}'::jsonb);
    v_base := round(coalesce((v_rule ->> 'p')::integer, 10) * v_mult)::integer;
    v_group := v_rule ->> 'g';
    v_slot := coalesce((v_rule ->> 'slot')::boolean, false);
    v_new := v_slot and not (v_p.item = any (v_have));
    v_bonus := 0;
    v_set := null;
    if v_new then
      v_bonus := v_new_bonus;
      v_have := array_append(v_have, v_p.item);
      -- 이 계열의 도감 칸을 이번에 다 모았나
      select array_agg(e.k) into v_need
        from jsonb_each(p_rules -> 'items') as e (k, v)
       where e.v ->> 'g' = v_group and coalesce((e.v ->> 'slot')::boolean, false);
      if v_need is not null and v_need <@ v_have then
        v_set := v_group;
        v_bonus := v_bonus + v_set_bonus;
      end if;
    end if;
    -- 이 품목을 evoAt 번째로 넣는 순간 진화(한 번만)
    v_cnt := coalesce((v_counts ->> v_p.item)::integer, 0) + 1;
    v_counts := jsonb_set(v_counts, array[v_p.item], to_jsonb(v_cnt));
    v_evo := v_slot and v_cnt = v_evo_at;
    if v_evo then
      v_bonus := v_bonus + v_evo_bonus;
    end if;

    -- 점수 문: 보상 시간 → 하룻밤 상한 → 칸 몫. 막히면 점수만 0(도감·골목·리포트에는 그대로 남음)
    v_hour := extract(hour from v_p.created_at at time zone 'Asia/Seoul')::integer;
    v_gate := case
      when not v_gated then null
      when not (v_open or (case when v_from <= v_to then v_hour >= v_from and v_hour < v_to else v_hour >= v_from or v_hour < v_to end)) then 'off_hours'
      when v_night_n >= v_cap then 'night_cap'
      when v_cell_n >= v_target then 'cell_full'
    end;
    if v_gate is null then
      v_night_n := v_night_n + 1;
    else
      v_base := 0;
      v_bonus := 0;
    end if;
    v_cell_n := v_cell_n + 1;

    update public.pickups p
       set status = 'collected', bin_id = p_bin, cell_id = v_bin.cell_id, crew_id = coalesce(v_crew, v_p.crew_id),
           raid_id = coalesce(v_raid, v_p.raid_id, v_bin.raid_id),
           points = v_base + v_bonus, bonus = v_bonus, new_item = v_new, set_done = v_set, evolved = v_evo, collected_at = now(),
           crowd_mult = case when v_gate is null then v_mult else 1 end, crowd_level = case when v_gate is null and v_mult > 1 then v_level end,
           gate = v_gate
     where p.id = v_p.id;

    if v_raid is not null then
      select exists (
        select 1 from public.pickups p
         where p.raid_id = v_raid and p.status = 'collected' and p.cell_id = v_bin.cell_id and p.id <> v_p.id
      ) into v_seen;
      insert into public.raid_events (raid_id, crew_id, crew_name, crew_color, item, cell_id, road, points, first_clear, evolved)
      select v_raid, c.id, c.name, c.color, v_p.item, v_bin.cell_id, v_road, v_base + v_bonus, not v_seen, v_evo
        from (select 1) x left join public.crews c on c.id = coalesce(v_crew, v_p.crew_id);
    end if;

    pickup_id := v_p.id;
    item := v_p.item;
    points := v_base + v_bonus;
    bonus := v_bonus;
    new_item := v_new;
    set_done := v_set;
    evolved := v_evo;
    cell_id := v_bin.cell_id;
    road := v_road;
    gate := v_gate;
    night_n := v_night_n;
    night_cap := v_cap;
    cell_n := v_cell_n;
    cell_target := v_target;
    return next;
  end loop;
end;
$$;
revoke execute on function public.collect_pickups (uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.collect_pickups (uuid, text, jsonb) to service_role;
