// 수거함 QR 인증 — 서명 검증 → 최근 '대기' 줍기 1건 수집 완료·포인트(Supabase collect_pickup, 원자적)
import { nightStart } from "@/lib/alleys";
import { verifyBinToken } from "@/lib/bin-token";
import { CATALOG_BY_ID } from "@/lib/catalog";
import { json, supabaseAdmin, userFromRequest } from "@/lib/supabase/server";

export async function POST(req: Request, ctx: RouteContext<"/api/bins/[id]/verify">) {
  const user = await userFromRequest(req);
  if (!user) return json({ code: "unauthorized", message: "로그인이 필요해요" }, 401);
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as { t?: string } | null;
  const db = supabaseAdmin();

  const { data: bin } = await db.from("bins").select("id, label, cell_id, secret").eq("id", id).maybeSingle();
  if (!bin || !verifyBinToken(bin.secret, bin.id, body?.t)) {
    return json({ code: "bad_qr", message: "수거함 QR 이 맞지 않아요" }, 403);
  }

  const { data, error } = await db.rpc("collect_pickup", { p_user: user.id, p_bin: bin.id });
  if (error) {
    console.error("collect_pickup", error);
    return json({ code: "db_error", message: "인증하지 못했어요" }, 500);
  }
  const row = Array.isArray(data) ? data[0] : null;
  if (!row) {
    return json({ code: "no_pending", message: "인증할 줍기가 없어요. 먼저 쓰레기를 찍어 주세요", bin: { id: bin.id, label: bin.label } }, 409);
  }
  const item = CATALOG_BY_ID[row.item] ?? CATALOG_BY_ID.other;
  const alleys = await alleyStates(db).catch((e) => {
    console.error("alleyStates", e);
    return null;
  });
  return json({
    pickupId: row.pickup_id,
    item: { id: item.id, name: item.name, rarity: item.rarity, icon: item.icon },
    points: row.points,
    cellId: row.cell_id,
    road: row.road ?? bin.label,
    bin: { id: bin.id, label: bin.label },
    alleys,
  });
}

/** 골목 사진용: 수거함 골목마다 정화 건수 — 진행 중 레이드가 있으면 그 레이드, 없으면 오늘 밤(방금 인증한 1건 포함) */
async function alleyStates(db: ReturnType<typeof supabaseAdmin>) {
  const now = new Date().toISOString();
  const [{ data: bins, error: e1 }, { data: live, error: e2 }] = await Promise.all([
    db.from("bins").select("id, label, cell_id").order("id"),
    db.from("raids").select("id").eq("status", "live").lte("starts_at", now).gt("ends_at", now).limit(1),
  ]);
  if (e1 || e2 || !bins) throw e1 ?? e2;
  const raidId = live?.[0]?.id as string | undefined;
  let q = db
    .from("pickups")
    .select("cell_id")
    .eq("status", "collected")
    .in(
      "cell_id",
      bins.map((b) => b.cell_id),
    );
  q = raidId ? q.eq("raid_id", raidId) : q.gte("collected_at", nightStart());
  const { data: rows, error } = await q;
  if (error) throw error;
  const count: Record<string, number> = {};
  for (const r of rows ?? []) count[r.cell_id] = (count[r.cell_id] ?? 0) + 1;
  return {
    scope: raidId ? "raid" : "night",
    list: bins.map((b) => ({ bin: b.id, road: b.label, count: count[b.cell_id] ?? 0 })),
  };
}
