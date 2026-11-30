-- 쿠폰 두 장 발급 막기(2026-11-30 전체 점검): 서버가 발급한 뒤 응답이 끊기면 손님은 다시 누르게 된다.
-- 화면이 누를 때마다 요청 번호(p_request)를 보내고, 같은 번호로 다시 오면 새로 만들지 않고 이미 만든 쿠폰을 돌려준다.
-- 예전 앱(인자 5개)이 배포가 끝날 때까지 쓰는 함수는 그대로 두고, 20261130170000 에서 지운다.

alter table public.coupons add column if not exists request_id uuid;
create unique index if not exists coupons_request_idx on public.coupons (user_id, request_id) where request_id is not null;

create or replace function public.take_coupon (p_user uuid, p_shop text, p_offer text, p_cost integer, p_value integer, p_request uuid)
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
  -- 이미 처리한 요청이면 그 쿠폰 그대로(포인트를 다시 빼지 않음)
  select c.id, c.code into v_id, v_code from public.coupons c where c.user_id = p_user and c.request_id = p_request;
  if v_id is not null then
    coupon_id := v_id;
    coupon_code := v_code;
    balance := v_bal;
    return next;
    return;
  end if;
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
  insert into public.coupons (user_id, crew_id, shop_id, offer, cost, value_won, code, request_id)
  values (p_user, v_crew, p_shop, p_offer, p_cost, p_value, v_code, p_request)
  returning id into v_id;
  coupon_id := v_id;
  coupon_code := v_code;
  balance := v_bal - p_cost;
  return next;
end;
$$;

revoke execute on function public.take_coupon (uuid, text, text, integer, integer, uuid) from public, anon, authenticated;
grant execute on function public.take_coupon (uuid, text, text, integer, integer, uuid) to service_role;
notify pgrst, 'reload schema';
