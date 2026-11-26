-- 도감·점수 규칙 개편
-- 1) 수거함 QR 한 번에 최근 2시간 '대기' 줍기를 모두 인증(여러 개 주우면 QR 을 여러 번 찍어야 하던 문제)
-- 2) 점수 = 계열 점수(앱 catalog.ts 가 넘김) + 도감 새 칸 보너스 + 계열 칸을 다 모은 보너스
--    품목 규칙은 앱의 catalog.ts 하나에서만 관리하고 서버(서비스 키)만 넘긴다 — 브라우저는 이 함수를 부를 수 없다.
-- 예전 collect_pickup(1건씩)은 배포가 끝날 때까지 남겨 둔다(앱이 새 함수로 바뀌면 쓰지 않음).

alter table public.pickups add column if not exists bonus integer not null default 0;   -- points 중 보너스(새 칸 + 세트)
alter table public.pickups add column if not exists new_item boolean not null default false;
alter table public.pickups add column if not exists set_done text;                        -- 이 줍기로 다 모은 계열

create or replace function public.collect_pickups (p_user uuid, p_bin text, p_rules jsonb)
returns table (pickup_id uuid, item text, points integer, bonus integer, new_item boolean, set_done text, cell_id text, road text)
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
  v_base integer;
  v_bonus integer;
  v_new boolean;
  v_set text;
  v_seen boolean;
  v_have text[];
  v_need text[];
  v_new_bonus integer := coalesce((p_rules ->> 'newBonus')::integer, 20);
  v_set_bonus integer := coalesce((p_rules ->> 'setBonus')::integer, 50);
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
  -- 이미 모은 도감 칸
  select coalesce(array_agg(distinct p.item), '{}') into v_have
    from public.pickups p where p.user_id = p_user and p.status = 'collected';

  for v_p in
    select * from public.pickups p
     where p.user_id = p_user and p.status = 'pending' and p.created_at > now() - interval '2 hours'
     order by p.created_at
     limit 20
     for update skip locked
  loop
    v_rule := coalesce(p_rules -> 'items' -> v_p.item, p_rules -> 'items' -> 'other', '{}'::jsonb);
    v_base := coalesce((v_rule ->> 'p')::integer, 10);
    v_group := v_rule ->> 'g';
    v_new := coalesce((v_rule ->> 'slot')::boolean, false) and not (v_p.item = any (v_have));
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

    update public.pickups p
       set status = 'collected', bin_id = p_bin, cell_id = v_bin.cell_id, crew_id = coalesce(v_crew, v_p.crew_id),
           raid_id = coalesce(v_raid, v_p.raid_id, v_bin.raid_id),
           points = v_base + v_bonus, bonus = v_bonus, new_item = v_new, set_done = v_set, collected_at = now()
     where p.id = v_p.id;

    if v_raid is not null then
      select exists (
        select 1 from public.pickups p
         where p.raid_id = v_raid and p.status = 'collected' and p.cell_id = v_bin.cell_id and p.id <> v_p.id
      ) into v_seen;
      insert into public.raid_events (raid_id, crew_id, crew_name, crew_color, item, cell_id, road, points, first_clear)
      select v_raid, c.id, c.name, c.color, v_p.item, v_bin.cell_id, v_road, v_base + v_bonus, not v_seen
        from (select 1) x left join public.crews c on c.id = coalesce(v_crew, v_p.crew_id);
    end if;

    pickup_id := v_p.id;
    item := v_p.item;
    points := v_base + v_bonus;
    bonus := v_bonus;
    new_item := v_new;
    set_done := v_set;
    cell_id := v_bin.cell_id;
    road := v_road;
    return next;
  end loop;
end;
$$;
revoke execute on function public.collect_pickups (uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.collect_pickups (uuid, text, jsonb) to service_role;
