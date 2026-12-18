-- 골목 수배서(반딧불 맵에서 칸을 누르면 뜨는 창): 칸마다 수거함에 넣은 품목별 개수 — '대장 깨비'(가장 많이 잡힌 깨비)와 '출몰 깨비'.
-- 읽기 전용. 누가 넣었는지(사용자·크루)는 주지 않는다. 점수 계산은 건드리지 않는다.
create or replace function public.cell_items (p_cell text)
returns table (item text, n bigint)
language sql stable security definer set search_path = '' as $$
  select p.item, count(*)
  from public.pickups p
  where p.status = 'collected' and p.cell_id = p_cell and p.item is not null
  group by p.item
  order by count(*) desc, p.item
  limit 8;
$$;

revoke execute on function public.cell_items (text) from public;
grant execute on function public.cell_items (text) to anon, authenticated;
