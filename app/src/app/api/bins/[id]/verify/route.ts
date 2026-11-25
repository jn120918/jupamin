// 수거함 QR 인증 — 서명 검증 → 최근 '대기' 줍기 1건 수집 완료·포인트(Supabase collect_pickup, 원자적)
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
  return json({
    pickupId: row.pickup_id,
    item: { id: item.id, name: item.name, rarity: item.rarity, icon: item.icon },
    points: row.points,
    cellId: row.cell_id,
    road: row.road ?? bin.label,
    bin: { id: bin.id, label: bin.label },
  });
}
