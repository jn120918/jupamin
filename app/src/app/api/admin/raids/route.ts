// 운영자: 레이드 목록·현황(GET), 새 레이드 만들기(+바로 시작)(POST). 머리글 x-admin-key 필요.
import { isAdmin } from "@/lib/admin";
import { startRaid } from "@/lib/raid-admin";
import { json, supabaseAdmin } from "@/lib/supabase/server";

const AREA = "kondae";
const MINUTES = new Set([5, 10, 30, 1440]); // 1440 = 본선 24시간 레이드(콘솔 단추는 5·10·30, 24시간은 API로만)

export async function GET(req: Request) {
  if (!isAdmin(req)) return json({ code: "forbidden", message: "운영 암호가 맞지 않아요" }, 401);
  const db = supabaseAdmin();
  const { data: raids, error } = await db
    .from("raids")
    .select("id, name, area, status, starts_at, ends_at, minutes, target_cells, created_at")
    .order("created_at", { ascending: false })
    .limit(8);
  if (error) return json({ code: "db_error", message: "레이드를 읽지 못했어요" }, 500);
  // 각 레이드 현황(크루·줍기·정화 칸)
  const withStats = await Promise.all(
    (raids ?? []).map(async (r) => {
      const [{ data: board }, { data: cells }] = await Promise.all([
        db.rpc("raid_board", { p_raid: r.id }),
        db.rpc("raid_cells", { p_raid: r.id }),
      ]);
      const b = (board as { pickups: number }[]) ?? [];
      const cleared = ((cells as { cell_id: string }[]) ?? []).filter((c) => r.target_cells.includes(c.cell_id)).length;
      return { ...r, crews: b.length, pickups: b.reduce((s, x) => s + Number(x.pickups), 0), cleared };
    }),
  );
  const { data: bins } = await db.from("bins").select("id, label, cell_id").order("id");
  return json({ now: Date.now(), raids: withStats, bins: bins ?? [] });
}

export async function POST(req: Request) {
  if (!isAdmin(req)) return json({ code: "forbidden", message: "운영 암호가 맞지 않아요" }, 401);
  const body = (await req.json().catch(() => null)) as { name?: string; minutes?: number; start?: boolean } | null;
  const minutes = Number(body?.minutes);
  if (!MINUTES.has(minutes)) return json({ code: "bad_minutes", message: "레이드 길이는 5·10·30분 또는 24시간(1,440분) 중 하나예요" }, 400);
  const name = (body?.name || "").trim().slice(0, 40) || "본선 미니 레이드";
  const db = supabaseAdmin();
  // 목표 칸 = 시연 수거함들이 연결된 건대 골목 칸
  const { data: bins } = await db.from("bins").select("cell_id");
  const target = [...new Set((bins ?? []).map((b) => b.cell_id as string).filter(Boolean))];
  const { data: raid, error } = await db
    .from("raids")
    .insert({ name, area: AREA, status: "ready", minutes, target_cells: target })
    .select("id")
    .single();
  if (error || !raid) return json({ code: "db_error", message: "레이드를 만들지 못했어요" }, 500);
  if (body?.start) {
    const err = await startRaid(raid.id, minutes);
    if (err) return json({ code: "db_error", message: err }, 500);
  }
  return json({ id: raid.id });
}
