// 줍기 사진 인식 → 대기 줍기 저장. 로그인(익명 포함) 사용자만, 1인 분당 RATE_PER_MIN 회.
// 어뷰징 대책: 같은 사진 다시 올리기(본인·같은 크루, 48시간)와 생활 쓰레기(종량제 봉투 등)는 저장하지 않고, 얼굴·번호판은 흐려서 저장한다.
import { after } from "next/server";
import { bountyPreview, liveCampaigns } from "@/lib/bounty-server";
import { brandKey } from "@/lib/brands";
import { displayBrand } from "@/lib/partners";
import { CATALOG_BY_ID, NEW_BONUS } from "@/lib/catalog";
import { LOW_CONFIDENCE, checkCopy, findPrivacy, isCopy, recognizeImage } from "@/lib/gemini";
import { SAME_FILE, SAME_PHOTO, hashDistance, photoHash, safePhoto } from "@/lib/photo-server";
import { json, supabaseAdmin, userFromRequest } from "@/lib/supabase/server";

const RATE_PER_MIN = 6;
const MAX_BYTES = 3 * 1024 * 1024;
const DUP_WINDOW_MS = 48 * 3600_000;
const COPY_BUDGET_MS = 6000; // 화면·인쇄물 묻기 전체 시간 한도(다시 묻기 포함). 넘기면 못 물은 것으로 보고 막지 않는다(copy_unchecked)

/** p 가 ms 안에 끝나지 않으면 null. p 에는 catch 가 붙어 있어야 한다 */
function within<T>(p: Promise<T>, ms: number): Promise<T | null> {
  let t: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p, new Promise<null>((ok) => (t = setTimeout(() => ok(null), ms)))]).finally(() => clearTimeout(t));
}

export async function POST(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return json({ code: "unauthorized", message: "로그인이 필요해요" }, 401);
  const db = supabaseAdmin();

  // 분당 제한 — 먼저 적고 센다(동시에 여러 번 보내도 새지 않게). 넘치면 방금 적은 것을 지운다
  const since = new Date(Date.now() - 60_000).toISOString();
  const { data: call, error: callErr } = await db.from("api_calls").insert({ user_id: user.id, kind: "recognize" }).select("id").single();
  if (callErr || !call) return json({ code: "db_error", message: "잠시 뒤 다시 찍어 주세요" }, 500);
  const { count } = await db.from("api_calls").select("id", { count: "exact", head: true })
    .eq("user_id", user.id).eq("kind", "recognize").gte("created_at", since);
  if ((count ?? 0) > RATE_PER_MIN) {
    await db.from("api_calls").delete().eq("id", call.id);
    return json({ code: "rate_limited", message: `1분에 ${RATE_PER_MIN}번까지 찍을 수 있어요. 잠시 뒤 다시 찍어 주세요` }, 429);
  }

  // 사진(base64 data URL)
  const body = await req.json().catch(() => null) as { image?: string } | null;
  const m = body?.image?.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!m) return json({ code: "bad_image", message: "사진 형식이 맞지 않아요" }, 400);
  const bytes = new Uint8Array(Buffer.from(m[2], "base64"));
  if (bytes.length > MAX_BYTES) return json({ code: "too_large", message: "사진이 너무 커요" }, 413);
  let hash: string;
  try {
    hash = await photoHash(bytes);
  } catch {
    return json({ code: "bad_image", message: "사진을 읽지 못했어요" }, 400);
  }

  // 같은 사진 다시 올리기: 본인·같은 크루가 48시간 안에 올린 사진과 견준다
  const { data: member } = await db.from("members").select("crew_id").eq("user_id", user.id).maybeSingle();
  const crewId = (member?.crew_id as string | null) ?? null;
  let q = db.from("pickups").select("user_id, item, status, created_at, photo_hash").not("photo_hash", "is", null)
    .gte("created_at", new Date(Date.now() - DUP_WINDOW_MS).toISOString()).order("created_at", { ascending: false }).limit(500);
  q = crewId ? q.or(`user_id.eq.${user.id},crew_id.eq.${crewId}`) : q.eq("user_id", user.id);
  const { data: past } = await q;
  const near = (past ?? []).map((p) => ({ ...p, d: hashDistance(p.photo_hash as string, hash) }));
  const dup = async (hit?: (typeof near)[number]) => {
    // 응답만 못 받고 다시 보낸 경우: 이미 잘 올라가 있다(점수를 노린 것이 아니므로 기록하지 않음)
    if (hit && hit.user_id === user.id && hit.status === "pending" && Date.now() - Date.parse(hit.created_at) < 120_000) {
      return json({ code: "dup_photo", message: "이미 올린 사진이에요. 수거함에 넣으면 점수가 나와요!" }, 409);
    }
    await db.from("api_calls").insert({ user_id: user.id, kind: "dup_photo" }); // 운영 콘솔 살펴볼 기록
    return json({ code: "dup_photo", message: "이미 올린 사진이에요. 새로 주운 걸 찍어 주세요!" }, 409);
  };
  const same = near.find((x) => x.d <= SAME_FILE);
  if (same) return dup(same);

  let rec;
  try {
    rec = await recognizeImage(bytes, m[1]);
  } catch (e) {
    console.error("recognize", e);
    return json({ code: "ai_error", message: "인식이 잠시 안 돼요. 다시 찍어 주세요" }, 502);
  }
  const r = rec.result;
  if (!r.is_trash) {
    return json({ code: "not_trash", message: "쓰레기가 잘 안 보여요. 가까이에서 다시 찍어 주세요", result: r, ms: rec.ms });
  }
  if (r.household) {
    await db.from("api_calls").insert({ user_id: user.id, kind: "household" });
    return json({ code: "household", message: "집에서 내놓은 생활 쓰레기는 점수가 없어요. 길에 버려진 걸 찾아봐요!", result: r, ms: rec.ms }, 422);
  }
  const alike = near.find((x) => x.item === r.item && x.d <= SAME_PHOTO);
  if (alike) return dup(alike);

  const item = CATALOG_BY_ID[r.item];
  let bKey = r.brand ? brandKey(r.brand) || null : null; // 본가 방을 찾는 열쇠(brands.ts 와 같은 규칙)
  let copied: string | null = null; // 화면·인쇄물 속 상품이라 사례금을 뺀 본가 열쇠(안내만 하고 저장하지 않음)
  let dropBrand = false; // 사례금을 뺀 사진은 상표 글자도 비워 저장한다(기업 리포트가 글자로 다시 세지 않게)
  if (bKey) {
    // 본가 방이 걸린 브랜드면 화면·인쇄물 속 상품을 찍은 사진인지도 따로 묻는다(사례금은 실제 물건만). 아래 견주기와 함께 돌린다.
    // 묻기에 실패하면 막지 않는다(수거함 QR·하룻밤 상한이 남아 있음)
    const key = bKey;
    const housed = (await liveCampaigns(db).catch(() => [])).some((c) => c.brand_keys.includes(key));
    const copyP = housed ? within(checkCopy(bytes, m[1], { timeoutMs: 5000 }).catch((e) => (console.error("checkCopy", e), null)), COPY_BUDGET_MS) : null;
    // 본가 사례금은 기업 돈이라 다른 사람 사진과도 견준다: 거의 같은 파일이면 호패를 달지 않는다(기본 점수는 그대로)
    const { data: others } = await db.from("pickups").select("photo_hash").eq("brand_key", bKey).neq("user_id", user.id).not("photo_hash", "is", null)
      .gte("created_at", new Date(Date.now() - DUP_WINDOW_MS).toISOString()).order("created_at", { ascending: false }).limit(500);
    if ((others ?? []).some((o) => hashDistance(o.photo_hash as string, hash) <= SAME_FILE)) {
      await db.from("api_calls").insert({ user_id: user.id, kind: "dup_brand" }); // 운영 콘솔 살펴볼 기록
      bKey = null;
      dropBrand = true;
    }
    const copy = await copyP;
    if (bKey && isCopy(copy)) {
      await db.from("api_calls").insert({ user_id: user.id, kind: "copy_brand" }); // 운영 콘솔 살펴볼 기록
      copied = bKey;
      bKey = null;
      dropBrand = true;
    } else if (bKey && housed && !copy) {
      await db.from("api_calls").insert({ user_id: user.id, kind: "copy_unchecked" });
    }
  }
  const { data: pickup, error } = await db.from("pickups").insert({
    user_id: user.id, crew_id: crewId, item: item.id, material: r.material, brand: dropBrand ? null : r.brand, brand_key: bKey, brand_conf: r.brand_confidence,
    confidence: r.confidence, rarity: item.rarity, status: "pending", photo_hash: hash,
    candidates: r.confidence < LOW_CONFIDENCE ? r.candidates.map((c) => c.item) : null,
  }).select("id").single();
  if (error?.code === "23505") return dup(); // 똑같은 사진을 동시에 여러 번 보냄
  if (error || !pickup) {
    console.error("pickup insert", error);
    return json({ code: "db_error", message: "저장하지 못했어요" }, 500);
  }

  // 사진 보관(비공개 저장소, 본인 폴더) — 답을 먼저 주고 나서: 얼굴·번호판을 찾아 흐리고 위치 정보를 뗀 사본만.
  // 찾기에 두 번 실패하면 사진을 남기지 않는다(줍기 기록은 그대로)
  const pickupId = pickup.id as string;
  after(async () => {
    try {
      const boxes = await findPrivacy(bytes, m[1]).catch(() => findPrivacy(bytes, m[1]));
      const safe = await safePhoto(bytes, boxes);
      const photoPath = `${user.id}/${pickupId}.jpg`;
      const up = await db.storage.from("pickups").upload(photoPath, safe.bytes, { contentType: "image/jpeg", upsert: true });
      if (up.error) throw up.error;
      await db.from("pickups").update({ photo_path: photoPath, blurred: safe.count }).eq("id", pickupId);
    } catch (e) {
      console.error("photo", pickupId, e);
    }
  });

  // 도감에 아직 없는 칸이면 '새 도감' — 수거함 인증 때 +NEW_BONUS
  const { count: had } = await db.from("pickups").select("id", { count: "exact", head: true })
    .eq("user_id", user.id).eq("status", "collected").eq("item", item.id);
  const newItem = item.slot && !had;
  // 수거함 인증을 기다리는 같은 품목(최근 2시간, 이번 줍기 포함) — 넣으면 진화하는지 안내용
  const { count: waiting } = await db.from("pickups").select("id", { count: "exact", head: true })
    .eq("user_id", user.id).eq("status", "pending").eq("item", item.id).gte("created_at", new Date(Date.now() - 2 * 3600_000).toISOString());
  // 본가 방: 이 깨비의 본가가 사례금을 걸었나(호패) — 못 읽어도 줍기는 그대로
  // 화면·인쇄물 사진이면 어느 본가인지는 알려 주되 사례금은 없다고 안내한다(copy)
  const bounty = await bountyPreview(db, item.id, r.brand, bKey ?? copied, r.brand_confidence)
    .then((b) => (b && copied ? { ...b, copy: true } : b))
    .catch((e) => {
      console.error("bountyPreview", e);
      return null;
    });

  return json({
    pickupId,
    result: { ...r, brand: displayBrand(r.brand) }, // 화면에는 시연용 가상 상표(DB 에는 읽은 실제 대표 이름)
    bounty,
    item: { id: item.id, name: item.name, rarity: item.rarity, points: item.points, icon: item.icon, newItem, newBonus: newItem ? NEW_BONUS : 0, had: had ?? 0, waiting: waiting ?? 1 },
    lowConfidence: r.confidence < LOW_CONFIDENCE,
    candidates: r.candidates.map((c) => ({ ...c, name: CATALOG_BY_ID[c.item].name, icon: CATALOG_BY_ID[c.item].icon })),
    ms: rec.ms,
    model: rec.model,
  });
}
