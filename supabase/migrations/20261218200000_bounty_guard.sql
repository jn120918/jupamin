-- 본가 방 보강(2026.12.18. 리뷰 반영)
-- 1) 체험 수거함(QR 없이 넣기)으로 돌려보낸 깨비: 호패와 사례금은 보여 주되, 궤짝(기업 예산)에서 빼지 않고 청구에도 넣지 않는다(via = 'try').
-- 2) 한 사람이 한 본가 방에서 하룻밤(서울 06시 기준)에 받는 사례금은 10건까지. 한 사람이 궤짝을 다 가져가지 못하게.
-- 3) 사례금 적용을 한 줄로 세운다(advisory lock). 두 사람이 서로 다른 순서로 두 방을 잠가 교착되면 사례금이 조용히 빠지던 것을 막는다.

alter table public.bounty_hits add column if not exists via text not null default 'qr' check (via in ('qr', 'try'));

drop function if exists public.apply_bounties (uuid, uuid[]);

create or replace function public.apply_bounties (p_user uuid, p_ids uuid[], p_via text default 'qr')
returns table (pickup_id uuid, campaign_id uuid, partner_id text, hopae text, bounty integer)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_p record;
  v_c record;
  v_won integer;
  v_via text := case when p_via = 'try' then 'try' else 'qr' end;
  v_night date := ((now() at time zone 'Asia/Seoul') - interval '6 hours')::date;
  v_cap constant integer := 10; -- 한 사람 × 한 본가 방 × 하룻밤
begin
  perform pg_advisory_xact_lock(hashtext('apply_bounties'));
  for v_p in
    select p.id, p.item, p.brand_key, p.brand_conf, p.created_at
      from public.pickups p
     where p.id = any (p_ids) and p.user_id = p_user and p.status = 'collected'
       and p.gate is null and p.points > 0 and p.bounty = 0 and p.brand_key is not null
     order by p.created_at
     for update
  loop
    select c.* into v_c
      from public.bounty_campaigns c
     where c.status = 'live' and v_p.created_at >= c.starts_at and v_p.created_at < c.ends_at
       and v_p.brand_key = any (c.brand_keys) and v_p.item = any (c.items)
       and coalesce(v_p.brand_conf, 0) >= c.min_conf
     order by c.bounty_points desc, c.created_at
     limit 1
     for update;
    if not found then
      continue;
    end if;
    if (select count(*) from public.bounty_hits h
         where h.user_id = p_user and h.campaign_id = v_c.id
           and ((h.created_at at time zone 'Asia/Seoul') - interval '6 hours')::date = v_night) >= v_cap then
      continue;
    end if;
    v_won := v_c.bounty_points * v_c.won_per_point;
    if v_via = 'qr' then
      if v_c.spent_won + v_won > v_c.budget_won then
        update public.bounty_campaigns set status = 'ended' where id = v_c.id; -- 궤짝이 비면 그 집안 방은 내려간다
        continue;
      end if;
      update public.bounty_campaigns set spent_won = spent_won + v_won where id = v_c.id;
    end if;
    insert into public.bounty_hits (pickup_id, campaign_id, user_id, points, won, via)
    values (v_p.id, v_c.id, p_user, v_c.bounty_points, case when v_via = 'qr' then v_won else 0 end, v_via);
    update public.pickups set points = points + v_c.bounty_points, bounty = v_c.bounty_points, bounty_campaign = v_c.id where id = v_p.id;
    pickup_id := v_p.id;
    campaign_id := v_c.id;
    partner_id := v_c.partner_id;
    hopae := v_c.hopae;
    bounty := v_c.bounty_points;
    return next;
  end loop;
end;
$$;
revoke execute on function public.apply_bounties (uuid, uuid[], text) from public, anon, authenticated;
grant execute on function public.apply_bounties (uuid, uuid[], text) to service_role;

-- 4) 시연 본가 4곳 다듬기(게임·문구 리뷰)
--   롯데칠성: 게토레이·델몬트 페트는 '차·음료 페트'(pet_tea)로 잡혀서 대상에 넣는다
--   KT&G: 전자담배 기기는 뺀다(배터리를 수거함에 넣으라고 부추기지 않게). 꽁초·담뱃갑만
--   오비맥주: 맥주 캔이 음료 캔보다 더 받지 않게 +10P
--   본가가 전하는 말: 밤길에 할 수 있는 말, 술 권하지 않는 말, 출처 없는 재활용 주장 빼기
--   목록 순서: 코카콜라 → 롯데칠성 → 오비맥주 → KT&G (화면은 술·담배를 뒤로 다시 정렬)
update public.bounty_campaigns set items = array['can_soda', 'pet_soda', 'can_coffee', 'pet_water', 'energy_drink', 'pet_tea'],
       card_line = '집에선 페트 라벨 떼고 납작하게!', created_at = timestamptz '2026-12-18 19:00:02+09'
 where partner_id = 'lotte-chilsung';
update public.bounty_campaigns set items = array['cigarette_butt', 'cigarette_pack'], card_line = '꽁초는 불씨 끄고 수거함에!',
       created_at = timestamptz '2026-12-18 19:00:04+09'
 where partner_id = 'ktng';
update public.bounty_campaigns set bounty_points = 10, card_line = '빈 캔은 길에 두지 말고 수거함에 쏙!', created_at = timestamptz '2026-12-18 19:00:03+09'
 where partner_id = 'ob';
update public.bounty_campaigns set card_line = '데려다줘서 고마워! 집에선 헹궈서 캔류로!', created_at = timestamptz '2026-12-18 19:00:01+09'
 where partner_id = 'coca-cola';
