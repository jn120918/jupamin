// 운영자: 오늘 밤(06시부터) 살펴볼 기록 — 같은 사진 · 생활 쓰레기 · 화면·인쇄물 사진 · 몰아 찍기 · 상한 넘김(lib/watch.ts). 머리글 x-admin-key 필요.
import { isAdmin } from "@/lib/admin";
import { nightStart } from "@/lib/alleys";
import { readAll } from "@/lib/read-all";
import { json, supabaseAdmin } from "@/lib/supabase/server";
import { watchList, type WatchCall, type WatchPickup } from "@/lib/watch";

export async function GET(req: Request) {
  if (!isAdmin(req)) return json({ code: "forbidden", message: "운영 암호가 맞지 않아요" }, 401);
  const db = supabaseAdmin();
  const from = nightStart();
  try {
    const [pickups, calls, crews] = await Promise.all([
      readAll<Omit<WatchPickup, "crew"> & { crew_id: string | null }>((a, b) =>
        db.from("pickups").select("user_id, crew_id, item, status, gate, created_at, collected_at").gte("created_at", from).order("created_at").order("id").range(a, b),
      ),
      readAll<WatchCall>((a, b) =>
        db.from("api_calls").select("user_id, kind").in("kind", ["dup_photo", "dup_brand", "household", "copy_brand"]).gte("created_at", from).order("id").range(a, b),
      ),
      readAll<{ id: string; name: string }>((a, b) => db.from("crews").select("id, name").order("id").range(a, b)),
    ]);
    const name = new Map(crews.map((c) => [c.id, c.name]));
    const rows = watchList(
      pickups.map((p) => ({ ...p, crew: p.crew_id ? (name.get(p.crew_id) ?? null) : null })),
      calls,
    );
    return json({ from, people: new Set(pickups.map((p) => p.user_id)).size, rows });
  } catch (e) {
    console.error("watch", e);
    return json({ code: "db_error", message: "기록을 읽지 못했어요" }, 500);
  }
}
