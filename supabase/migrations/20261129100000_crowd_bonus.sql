-- 인파 보너스(2026-11-29): 수거함 인증 순간 그 구역 서울시 실시간 도시데이터(OA-21285) 혼잡도로 기본 점수에 배수를 곱한다.
-- 약간 붐빔 ×1.5 · 붐빔 ×2(규칙은 앱 src/lib/live.ts CROWD_MULT). 배수는 서버(verify 라우트)가 p_rules.crowdMult 로만 넘긴다
-- (이 함수는 service_role 만 실행). 보너스(새 칸·세트·진화)에는 곱하지 않는다. 받은 배수·혼잡도는 줍기에 남긴다.

alter table public.pickups add column if not exists crowd_mult numeric(3, 1) not null default 1;
alter table public.pickups add column if not exists crowd_level text;

create or replace function public.collect_pickups (p_user uuid, p_bin text, p_rules jsonb)
returns table (pickup_id uuid, item text, points integer, bonus integer, new_item boolean, set_done text, evolved boolean, cell_id text, road text)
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
  v_new_bonus integer := coalesce((p_rules ->> 'newBonus')::integer, 20);
  v_set_bonus integer := coalesce((p_rules ->> 'setBonus')::integer, 50);
  v_evo_at integer := coalesce((p_rules ->> 'evoAt')::integer, 10);
  v_evo_bonus integer := coalesce((p_rules ->> 'evoBonus')::integer, 30);
  v_mult numeric := greatest(1, least(3, coalesce((p_rules ->> 'crowdMult')::numeric, 1)));
  v_level text := nullif(p_rules ->> 'crowdLevel', '');
begin
  select * into v_bin from public.bins b where b.id = p_bin;
  if not found then
    raise exception 'bin_not_found';
  end if;
  select m.crew_id into v_crew from public.members m where m.user_id = p_user;
  select r.id into v_raid from public.raids r
    where r.status = 'live' and r.starts_at <= now() and now() < r.ends_at
    order by r.starts_at desc limit 1;
  select c.road into v_road from public.cells c where c.id = v_bin.cell_id;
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

    update public.pickups p
       set status = 'collected', bin_id = p_bin, cell_id = v_bin.cell_id, crew_id = coalesce(v_crew, v_p.crew_id),
           raid_id = coalesce(v_raid, v_p.raid_id, v_bin.raid_id),
           points = v_base + v_bonus, bonus = v_bonus, new_item = v_new, set_done = v_set, evolved = v_evo, collected_at = now(),
           crowd_mult = v_mult, crowd_level = case when v_mult > 1 then v_level end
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
    return next;
  end loop;
end;
$$;
revoke execute on function public.collect_pickups (uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.collect_pickups (uuid, text, jsonb) to service_role;
