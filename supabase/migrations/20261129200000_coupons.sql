-- 골목 리턴 루프(2026-11-29, 기획안 한 장 요약 해법 ③): 모은 포인트 → 달빛야장 골목 가게 쿠폰 → 가게가 번호로 사용 처리.
-- 가게는 시연용 가상 가게(이름만 가상, 위치·업종은 실제 음식점 인허가 — 앱 src/lib/shops.ts). 쿠폰 값(원)은 후원 브랜드 퀘스트 예산에서
-- 가게로 정산한다(기획안 P4 달빛상품권 민간 재원 매칭). 쓸 수 있는 포인트 = 수거 완료 줍기 점수 합 − 쿠폰으로 바꾼 포인트 합
-- (크루 리그 점수는 그대로 — 쿠폰을 받아도 순위는 안 내려감). 쓰기는 서버(service_role) 함수만.

create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  crew_id uuid references public.crews (id) on delete set null,
  shop_id text not null,
  offer text not null,
  cost integer not null check (cost > 0),
  value_won integer not null check (value_won >= 0),
  code text not null unique,
  status text not null default 'active' check (status in ('active', 'used')),
  created_at timestamptz not null default now(),
  used_at timestamptz
);
create index if not exists coupons_user_idx on public.coupons (user_id);
create index if not exists coupons_shop_idx on public.coupons (shop_id, status);
alter table public.coupons enable row level security;
drop policy if exists "coupons: 본인 읽기" on public.coupons;
create policy "coupons: 본인 읽기" on public.coupons for select to authenticated using (user_id = auth.uid());

create or replace function public.wallet_balance (p_user uuid)
returns table (earned integer, spent integer, balance integer)
language sql stable security definer set search_path = '' as $$
  select e.n::integer, s.n::integer, (e.n - s.n)::integer
    from (select coalesce(sum(p.points), 0) as n from public.pickups p where p.user_id = p_user and p.status = 'collected') e,
         (select coalesce(sum(c.cost), 0) as n from public.coupons c where c.user_id = p_user) s
$$;

-- 쿠폰 받기: 잔액 확인과 발급을 한 번에(같은 사용자가 동시에 눌러도 잔액보다 많이 못 받게 사용자 단위 잠금)
create or replace function public.take_coupon (p_user uuid, p_shop text, p_offer text, p_cost integer, p_value integer)
returns table (coupon_id uuid, coupon_code text, balance integer)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_bal integer;
  v_code text;
  v_crew uuid;
  v_id uuid;
  v_abc constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- 헷갈리는 0·O·1·I·L 뺌
begin
  if p_cost <= 0 then
    raise exception 'bad_cost';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 2026));
  select w.balance into v_bal from public.wallet_balance(p_user) w;
  if v_bal < p_cost then
    raise exception 'not_enough';
  end if;
  select m.crew_id into v_crew from public.members m where m.user_id = p_user;
  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_abc, 1 + floor(random() * length(v_abc))::integer, 1);
    end loop;
    exit when not exists (select 1 from public.coupons c where c.code = v_code);
  end loop;
  insert into public.coupons (user_id, crew_id, shop_id, offer, cost, value_won, code)
  values (p_user, v_crew, p_shop, p_offer, p_cost, p_value, v_code)
  returning id into v_id;
  coupon_id := v_id;
  coupon_code := v_code;
  balance := v_bal - p_cost;
  return next;
end;
$$;

-- 가게가 쿠폰 사용 처리: 그 가게 쿠폰만, 한 번만
create or replace function public.use_coupon (p_shop text, p_code text)
returns table (coupon_id uuid, offer text, value_won integer)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  c public.coupons;
begin
  select * into c from public.coupons x where x.code = upper(trim(p_code)) for update;
  if not found then
    raise exception 'no_coupon';
  end if;
  if c.shop_id <> p_shop then
    raise exception 'other_shop';
  end if;
  if c.status = 'used' then
    raise exception 'already_used';
  end if;
  update public.coupons x set status = 'used', used_at = now() where x.id = c.id;
  coupon_id := c.id;
  offer := c.offer;
  value_won := c.value_won;
  return next;
end;
$$;

revoke execute on function public.wallet_balance (uuid) from public, anon, authenticated;
revoke execute on function public.take_coupon (uuid, text, text, integer, integer) from public, anon, authenticated;
revoke execute on function public.use_coupon (text, text) from public, anon, authenticated;
grant execute on function public.wallet_balance (uuid) to service_role;
grant execute on function public.take_coupon (uuid, text, text, integer, integer) to service_role;
grant execute on function public.use_coupon (text, text) to service_role;
