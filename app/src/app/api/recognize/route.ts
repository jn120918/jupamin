// 줍기 사진 인식 → 대기 줍기 저장. 로그인(익명 포함) 사용자만, 1인 분당 RATE_PER_MIN 회.
import { CATALOG_BY_ID, NEW_BONUS } from "@/lib/catalog";
import { LOW_CONFIDENCE, recognizeImage } from "@/lib/gemini";
import { json, supabaseAdmin, userFromRequest } from "@/lib/supabase/server";

const RATE_PER_MIN = 6;
const MAX_BYTES = 3 * 1024 * 1024;

export async function POST(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return json({ code: "unauthorized", message: "로그인이 필요해요" }, 401);
  const db = supabaseAdmin();

  // 분당 제한
  const since = new Date(Date.now() - 60_000).toISOString();
  const { count } = await db.from("api_calls").select("id", { count: "exact", head: true })
    .eq("user_id", user.id).eq("kind", "recognize").gte("created_at", since);
  if ((count ?? 0) >= RATE_PER_MIN) {
    return json({ code: "rate_limited", message: `1분에 ${RATE_PER_MIN}번까지 찍을 수 있어요. 잠시 뒤 다시 찍어 주세요` }, 429);
  }
  await db.from("api_calls").insert({ user_id: user.id, kind: "recognize" });

  // 사진(base64 data URL)
  const body = await req.json().catch(() => null) as { image?: string } | null;
  const m = body?.image?.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!m) return json({ code: "bad_image", message: "사진 형식이 맞지 않아요" }, 400);
  const bytes = Buffer.from(m[2], "base64");
  if (bytes.length > MAX_BYTES) return json({ code: "too_large", message: "사진이 너무 커요" }, 413);

  let rec;
  try {
    rec = await recognizeImage(new Uint8Array(bytes), m[1]);
  } catch (e) {
    console.error("recognize", e);
    return json({ code: "ai_error", message: "인식이 잠시 안 돼요. 다시 찍어 주세요" }, 502);
  }
  const r = rec.result;
  if (!r.is_trash) {
    return json({ code: "not_trash", message: "쓰레기가 잘 안 보여요. 가까이에서 다시 찍어 주세요", result: r, ms: rec.ms });
  }

  const item = CATALOG_BY_ID[r.item];
  const { data: member } = await db.from("members").select("crew_id").eq("user_id", user.id).maybeSingle();
  const { data: pickup, error } = await db.from("pickups").insert({
    user_id: user.id, crew_id: member?.crew_id ?? null, item: item.id, material: r.material, brand: r.brand,
    confidence: r.confidence, rarity: item.rarity, status: "pending",
    candidates: r.confidence < LOW_CONFIDENCE ? r.candidates.map((c) => c.item) : null,
  }).select("id").single();
  if (error || !pickup) {
    console.error("pickup insert", error);
    return json({ code: "db_error", message: "저장하지 못했어요" }, 500);
  }

  // 사진 보관(비공개 저장소, 본인 폴더) — 실패해도 인식 결과는 돌려준다
  const ext = m[1] === "image/png" ? "png" : m[1] === "image/webp" ? "webp" : "jpg";
  const photoPath = `${user.id}/${pickup.id}.${ext}`;
  const up = await db.storage.from("pickups").upload(photoPath, bytes, { contentType: m[1], upsert: true });
  if (!up.error) await db.from("pickups").update({ photo_path: photoPath }).eq("id", pickup.id);

  // 도감에 아직 없는 칸이면 '새 도감' — 수거함 인증 때 +NEW_BONUS
  const { count: had } = await db.from("pickups").select("id", { count: "exact", head: true })
    .eq("user_id", user.id).eq("status", "collected").eq("item", item.id);
  const newItem = item.slot && !had;
  // 수거함 인증을 기다리는 같은 품목(최근 2시간, 이번 줍기 포함) — 넣으면 진화하는지 안내용
  const { count: waiting } = await db.from("pickups").select("id", { count: "exact", head: true })
    .eq("user_id", user.id).eq("status", "pending").eq("item", item.id).gte("created_at", new Date(Date.now() - 2 * 3600_000).toISOString());

  return json({
    pickupId: pickup.id,
    result: r,
    item: { id: item.id, name: item.name, rarity: item.rarity, points: item.points, icon: item.icon, newItem, newBonus: newItem ? NEW_BONUS : 0, had: had ?? 0, waiting: waiting ?? 1 },
    lowConfidence: r.confidence < LOW_CONFIDENCE,
    candidates: r.candidates.map((c) => ({ ...c, name: CATALOG_BY_ID[c.item].name, icon: CATALOG_BY_ID[c.item].icon })),
    ms: rec.ms,
    model: rec.model,
  });
}
