-- 본가 방(브랜드 사례금, docs/22) — 줍깨비는 버려진 물건에서 태어나니 깨비마다 본가(만든 회사)가 있다.
-- 본가가 "길 잃은 우리 집 깨비를 데려와 주시오" 하고 사례금을 건다 = 기업이 자기 브랜드 쓰레기 1개 회수마다 낸다.
-- 기존 점수 함수(collect_pickups)는 그대로 두고, 수거함 인증 뒤 apply_bounties 가 점수를 받은 줍기에만 사례금을 더한다.
-- 사례금은 하룻밤 상한·칸 몫을 늘리지 않는다. 예산(궤짝)을 넘지 않게 캠페인 행을 잠그고 뺀다. 1건 = 줍기 1개(bounty_hits).

alter table public.pickups add column if not exists brand_key text;                                         -- brands.ts brandKey(대표 이름)
alter table public.pickups add column if not exists brand_conf real check (brand_conf between 0 and 1);   -- 브랜드가 맞을 확률(AI)
alter table public.pickups add column if not exists bounty integer not null default 0;                    -- 받은 사례금(점수, points 에 포함)
alter table public.pickups add column if not exists bounty_campaign uuid;                                 -- 어느 본가 방

create table if not exists public.bounty_campaigns (
  id uuid primary key default gen_random_uuid(),
  partner_id text not null,                      -- app/src/lib/partners.ts id
  hopae text not null,                           -- 본가 방에 쓰는 이름
  hopae_brand boolean not null default true,     -- 호패에 읽은 브랜드를 쓰나(담배는 false: 회사 이름만)
  brand_keys text[] not null,
  items text[] not null,                         -- 대상 품목 = 본가 족보 칸
  bounty_points integer not null check (bounty_points between 1 and 100),
  won_per_point integer not null default 20,     -- 1P = 20원
  budget_won integer not null check (budget_won > 0),   -- 사례금 궤짝(청년 몫)
  spent_won integer not null default 0,
  min_conf real not null default 0.7,            -- 이 밑이면 '호패가 흐림': 사례금도 청구도 없음
  card_line text,                                -- 도감 카드 뒷면, 본가가 전하는 말
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'live' check (status in ('draft', 'live', 'ended')),
  created_at timestamptz not null default now()
);

create table if not exists public.bounty_hits (
  pickup_id uuid primary key references public.pickups (id) on delete cascade,
  campaign_id uuid not null references public.bounty_campaigns (id) on delete cascade,
  user_id uuid not null,
  points integer not null,
  won integer not null,
  status text not null default 'ok' check (status in ('ok', 'void')),
  created_at timestamptz not null default now()
);
create index if not exists bounty_hits_campaign_idx on public.bounty_hits (campaign_id, created_at desc);
create index if not exists pickups_bounty_campaign_idx on public.pickups (bounty_campaign) where bounty_campaign is not null;

-- 읽기·쓰기는 서버(service_role)만. 화면은 /api/bounty 로 받는다
alter table public.bounty_campaigns enable row level security;
alter table public.bounty_hits enable row level security;
revoke all on public.bounty_campaigns from anon, authenticated;
revoke all on public.bounty_hits from anon, authenticated;

create or replace function public.apply_bounties (p_user uuid, p_ids uuid[])
returns table (pickup_id uuid, campaign_id uuid, partner_id text, hopae text, bounty integer)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_p record;
  v_c record;
  v_won integer;
begin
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
    v_won := v_c.bounty_points * v_c.won_per_point;
    if v_c.spent_won + v_won > v_c.budget_won then
      update public.bounty_campaigns set status = 'ended' where id = v_c.id; -- 궤짝이 비면 그 집안 방은 내려간다
      continue;
    end if;
    update public.bounty_campaigns set spent_won = spent_won + v_won where id = v_c.id;
    insert into public.bounty_hits (pickup_id, campaign_id, user_id, points, won) values (v_p.id, v_c.id, p_user, v_c.bounty_points, v_won);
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
revoke execute on function public.apply_bounties (uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.apply_bounties (uuid, uuid[]) to service_role;

-- 시연 본가 4곳(예시, 실제 제휴 아님): 2026.12.18. 0시 ~ 2027.1.31. 24시(서울), 궤짝 60만 원씩
insert into public.bounty_campaigns (partner_id, hopae, hopae_brand, brand_keys, items, bounty_points, budget_won, card_line, starts_at, ends_at)
select v.partner_id, v.hopae, v.hopae_brand, v.brand_keys, v.items, v.bounty_points, v.budget_won, v.card_line,
       timestamptz '2026-12-18 00:00:00+09', timestamptz '2027-02-01 00:00:00+09'
  from (values
  ('coca-cola', '코카콜라', true, array['코카콜라', '스프라이트', '환타', '파워에이드', '토레타', '조지아', '미닛메이드', '닥터페퍼', '씨그램', '몬스터']::text[], array['can_soda', 'pet_soda', 'can_coffee', 'energy_drink', 'pet_tea']::text[], 15, 600000, '헹궈서 캔류에 쏙 넣어 주면, 나 다시 캔으로 태어나!'),
  ('lotte-chilsung', '롯데칠성', true, array['칠성사이다', '펩시', '마운틴듀', '게토레이', '핫식스', '레쓰비', '칸타타', '트레비', '아이시스', '밀키스', '델몬트', '2%']::text[], array['can_soda', 'pet_soda', 'can_coffee', 'pet_water', 'energy_drink']::text[], 10, 600000, '페트는 라벨 떼고 납작하게! 그래야 다시 페트로 태어나.'),
  ('ob', '오비맥주', true, array['카스', '한맥', 'ob라거', '필굿', '스텔라아르투아', '호가든', '코로나', '버드와이저', '미켈롭울트라', '구스아일랜드', '레페', '하얼빈', '카프리', '산토리']::text[], array['can_beer', 'bottle_beer']::text[], 15, 600000, '다 마신 캔은 비우고 캔류로! 다시 캔이 되어 돌아올게.'),
  ('ktng', 'KT&G', false, array['에쎄', '레종', '디스', '보헴', '더원', '릴']::text[], array['cigarette_pack', 'cigarette_butt', 'e_cigarette']::text[], 10, 600000, '꽁초는 길바닥 말고 꽁초 수거함에!')
  ) as v (partner_id, hopae, hopae_brand, brand_keys, items, bounty_points, budget_won, card_line)
 where not exists (select 1 from public.bounty_campaigns);
