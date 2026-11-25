-- 줍기 부정 막기
-- 1) 줍기는 서버(/api/recognize, AI 인식 거친 것)만 만든다 — 브라우저가 공개 키로 '라이터 ★★★' 같은 줍기를 직접 넣지 못하게
drop policy if exists "pickups: 본인 대기 등록" on public.pickups;
revoke insert on public.pickups from anon, authenticated;

-- 2) 확신이 낮을 때 고를 수 있는 후보를 기록 — 후보 밖 품목으로는 고칠 수 없다(/api/pickups/[id])
alter table public.pickups add column if not exists candidates text[];
