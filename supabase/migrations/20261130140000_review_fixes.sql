-- 코드 리뷰 뒤 고침(2026-11-30)
-- 1) 보상 시간: 레이드·행사 중에 '찍은' 줍기는 끝난 뒤에 넣어도 점수(촬영 화면이 +P 라고 해 놓고 0점이 되지 않게). 행사는 연 시각도 적는다
-- 2) 칸 몫은 점수를 준 줍기만 센다(낮 정화·리허설이 그날 밤 몫을 깎지 않게)
-- 3) 한 번 인증에 20개 → 60개
alter table public.play_rules add column if not exists open_from timestamptz;

create or replace function public.collect_pickups (p_user uuid, p_bin text, p_rules jsonb)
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
  v_have text[]; -- 도감에 있는 칸(점수를 못 받은 줍기 포함)
  v_paid text[]; -- 점수를 받은 줍기로 모은 칸 — 새 칸·세트 보너스는 이것으로 따진다
  v_need text[];
  v_counts jsonb;
  v_cnt integer;
  v_gate text;
  v_gated boolean := p_rules ? 'rewardFrom'; -- 규칙 숫자를 안 넘기는 옛 앱이면 예전처럼 막지 않음(먼저 적용해도 운영이 안 깨지게)
  v_hour integer;
  v_open boolean; -- 인증하는 지금이 레이드·행사 중인가
  v_ev_from timestamptz;
  v_ev_until timestamptz;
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
  -- 행사 보상 시간: 운영자가 연 [open_from, open_until)
  select coalesce(pr.open_from, '-infinity'::timestamptz), pr.open_until into v_ev_from, v_ev_until from public.play_rules pr where pr.id = 1;
  v_open := v_raid is not null or coalesce(now() >= v_ev_from and now() < v_ev_until, false);
  -- 하룻밤 = 한국 시각 06시부터
  v_night := (date_trunc('day', (now() at time zone 'Asia/Seoul') - interval '6 hours') + interval '6 hours') at time zone 'Asia/Seoul';
  select count(*) into v_night_n from public.pickups p
    where p.user_id = p_user and p.status = 'collected' and p.collected_at >= v_night and p.gate is null;
  select count(*) into v_cell_n from public.pickups p
    where p.cell_id = v_bin.cell_id and p.status = 'collected' and p.collected_at >= v_night and p.gate is null; -- 점수 준 것만(낮에 치운 것이 몫을 깎지 않게)
  -- 이미 모은 도감 칸 · 품목별 수거 횟수
  select coalesce(array_agg(distinct p.item), '{}') into v_have
    from public.pickups p where p.user_id = p_user and p.status = 'collected';
  select coalesce(array_agg(distinct p.item), '{}') into v_paid
    from public.pickups p where p.user_id = p_user and p.status = 'collected' and p.gate is null;
  select coalesce(jsonb_object_agg(x.item, x.n), '{}'::jsonb) into v_counts
    from (select p.item, count(*) as n from public.pickups p where p.user_id = p_user and p.status = 'collected' group by p.item) x;

  for v_p in
    select * from public.pickups p
     where p.user_id = p_user and p.status = 'pending' and p.created_at > now() - interval '2 hours'
     order by p.created_at
     limit 60
     for update skip locked
  loop
    v_rule := coalesce(p_rules -> 'items' -> v_p.item, p_rules -> 'items' -> 'other', '{}'::jsonb);
    v_base := round(coalesce((v_rule ->> 'p')::integer, 10) * v_mult)::integer;
    v_group := v_rule ->> 'g';
    v_slot := coalesce((v_rule ->> 'slot')::boolean, false);
    v_new := v_slot and not (v_p.item = any (v_have));
    v_bonus := 0;
    v_set := null;
    -- 이 계열의 도감 칸
    v_need := null;
    if v_slot then
      select array_agg(e.k) into v_need
        from jsonb_each(p_rules -> 'items') as e (k, v)
       where e.v ->> 'g' = v_group and coalesce((e.v ->> 'slot')::boolean, false);
    end if;
    if v_new then
      v_have := array_append(v_have, v_p.item);
      if v_need is not null and v_need <@ v_have then -- 이번에 계열을 다 모았나(화면 표시)
        v_set := v_group;
      end if;
    end if;
    -- 이 품목을 evoAt 번째로 넣는 순간 진화(한 번만)
    v_cnt := coalesce((v_counts ->> v_p.item)::integer, 0) + 1;
    v_counts := jsonb_set(v_counts, array[v_p.item], to_jsonb(v_cnt));
    v_evo := v_slot and v_cnt = v_evo_at;

    -- 점수 문: 보상 시간 → 하룻밤 상한 → 칸 몫. 막히면 점수만 0(도감·골목·리포트에는 그대로 남음)
    v_hour := extract(hour from v_p.created_at at time zone 'Asia/Seoul')::integer;
    v_gate := case
      when not v_gated then null
      when not (
        v_open
        -- 레이드·행사 중에 찍었으면 끝난 뒤에 넣어도 점수
        or coalesce(v_p.created_at >= v_ev_from and v_p.created_at < v_ev_until, false)
        or exists (select 1 from public.raids r where r.status in ('live', 'ended') and r.starts_at <= v_p.created_at and v_p.created_at < r.ends_at)
        or (case when v_from <= v_to then v_hour >= v_from and v_hour < v_to else v_hour >= v_from or v_hour < v_to end)
      ) then 'off_hours'
      when v_night_n >= v_cap then 'night_cap'
      when v_cell_n >= v_target then 'cell_full'
    end;
    if v_gate is null then
      v_night_n := v_night_n + 1;
      v_cell_n := v_cell_n + 1;
      if v_slot and not (v_p.item = any (v_paid)) then
        v_paid := array_append(v_paid, v_p.item);
        v_bonus := v_new_bonus;
        if v_need is not null and v_need <@ v_paid then
          v_bonus := v_bonus + v_set_bonus;
        end if;
      end if;
      if v_evo then
        v_bonus := v_bonus + v_evo_bonus;
      end if;
    else
      v_base := 0;
    end if;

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


-- 4) 크루 이름은 앱이 짓는 모양만(app/src/lib/me.ts randomCrewName 과 같은 낱말) — 공개 키로 아무 말이나 전광판에 띄우지 못하게. 사람당 크루 3개까지
alter table public.crews drop constraint if exists crews_name_chars;
alter table public.crews drop constraint if exists crews_name_made;
alter table public.crews add constraint crews_name_made check (
  name ~ '^(새벽|반딧불|골목|달빛|화양|한밤|별빛|네온)(세탁소|줍줍단|순찰대|레이드|청소부|런크루|탐험대|수집가) [0-9]{2}$'
);
drop policy if exists "crews: 로그인 사용자 생성" on public.crews;
create policy "crews: 로그인 사용자 생성" on public.crews for insert to authenticated
  with check (created_by = (select auth.uid()) and (select count(*) from public.crews c where c.created_by = (select auth.uid())) < 3);
