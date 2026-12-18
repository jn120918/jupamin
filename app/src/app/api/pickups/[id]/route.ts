// 인식 확신이 낮을 때 후보 중 고른 품목으로 고치기 — 본인 · '대기' · 확신 낮았던 줍기 · AI 가 낸 후보 안에서 한 번만
import { bountyPreview } from "@/lib/bounty-server";
import { CATALOG_BY_ID, NEW_BONUS } from "@/lib/catalog";
import { LOW_CONFIDENCE } from "@/lib/gemini";
import { json, supabaseAdmin, userFromRequest } from "@/lib/supabase/server";

export async function PATCH(req: Request, ctx: RouteContext<"/api/pickups/[id]">) {
  const user = await userFromRequest(req);
  if (!user) return json({ code: "unauthorized", message: "로그인이 필요해요" }, 401);
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as { item?: string } | null;
  const item = body?.item ? CATALOG_BY_ID[body.item] : undefined;
  if (!item) return json({ code: "bad_item", message: "품목이 맞지 않아요" }, 400);
  const db = supabaseAdmin();
  const { data, error } = await db.from("pickups")
    .update({ item: item.id, rarity: item.rarity, material: item.material, confidence: 1 })
    .eq("id", id).eq("user_id", user.id).eq("status", "pending")
    .lt("confidence", LOW_CONFIDENCE).contains("candidates", [item.id])
    .select("id, brand, brand_key, brand_conf").maybeSingle();
  if (error) return json({ code: "db_error", message: "저장하지 못했어요" }, 500);
  if (!data) return json({ code: "not_found", message: "고칠 수 있는 줍기가 없어요" }, 404);
  const { count: had } = await db.from("pickups").select("id", { count: "exact", head: true })
    .eq("user_id", user.id).eq("status", "collected").eq("item", item.id);
  const newItem = item.slot && !had;
  // 수거함 인증을 기다리는 같은 품목(최근 2시간, 이번 줍기 포함) — 넣으면 진화하는지 안내용
  const { count: waiting } = await db.from("pickups").select("id", { count: "exact", head: true })
    .eq("user_id", user.id).eq("status", "pending").eq("item", item.id).gte("created_at", new Date(Date.now() - 2 * 3600_000).toISOString());
  const bounty = await bountyPreview(db, item.id, data.brand, data.brand_key, data.brand_conf).catch(() => null);
  return json({
    pickupId: data.id,
    bounty,
    item: { id: item.id, name: item.name, rarity: item.rarity, points: item.points, icon: item.icon, newItem, newBonus: newItem ? NEW_BONUS : 0, had: had ?? 0, waiting: waiting ?? 1 },
  });
}
