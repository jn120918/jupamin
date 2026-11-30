-- 같은 사람이 똑같은 사진을 동시에 여러 번 올려도 하나만 저장되게(사진 지문이 완전히 같은 경우) — 조금 다른 경우는 인식 API 가 거리로 막는다
create unique index if not exists pickups_user_hash_key on public.pickups (user_id, photo_hash) where photo_hash is not null;
