// 참가자 쿠폰 지갑: 쓸 수 있는 포인트·내 쿠폰(GET), 포인트를 골목 가게 쿠폰으로 바꾸기(POST {shop, offer}).
// 가게·혜택·가격은 서버가 shops.ts 에서만 정한다(브라우저가 보낸 값은 가게·혜택 id 만 믿음). 잔액 확인·발급은 DB 함수 take_coupon 한 번에.
import { SHOP_BY_ID, type Coupon, type Wallet } from "@/lib/shops";
import { json, supabaseAdmin, userFromRequest } from "@/lib/supabase/server";

async function wallet(userId: string): Promise<Wallet | null> {
  const db = supabaseAdmin();
  const [{ data: w, error: e1 }, { data: cs, error: e2 }, { data: ps }] = await Promise.all([
    db.rpc("wallet_balance", { p_user: userId }),
    db.from("coupons").select("id, shop_id, offer, cost, value_won, code, status, created_at, used_at, request_id").eq("user_id", userId).order("created_at", { ascending: false }).limit(30),
    // 내가 치운 칸(못 읽어도 지갑은 열린다 — 가게 순서와 걷는 시간에만 씀)
    db.from("pickups").select("cell_id").eq("user_id", userId).eq("status", "collected").not("cell_id", "is", null).order("collected_at", { ascending: false }).limit(300),
  ]);
  if (e1 || e2) return null;
  const b = (Array.isArray(w) ? w[0] : w) as { earned: number; spent: number; balance: number } | undefined;
  return { earned: b?.earned ?? 0, spent: b?.spent ?? 0, balance: b?.balance ?? 0, coupons: (cs ?? []) as Coupon[], cells: [...new Set((ps ?? []).map((p) => p.cell_id as string))] };
}

export async function GET(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return json({ code: "unauthorized", message: "로그인이 필요해요" }, 401);
  const w = await wallet(user.id);
  return w ? json(w) : json({ code: "db_error", message: "지갑을 불러오지 못했어요" }, 500);
}

export async function POST(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return json({ code: "unauthorized", message: "로그인이 필요해요" }, 401);
  const body = (await req.json().catch(() => null)) as { shop?: string; offer?: string; request?: string } | null;
  const shop = body?.shop ? SHOP_BY_ID[body.shop] : undefined;
  const offer = shop?.offers.find((o) => o.id === body?.offer);
  if (!shop || !offer) return json({ code: "bad_offer", message: "없는 쿠폰이에요" }, 400);
  // 같은 요청 번호로 다시 오면 새로 만들지 않고 이미 만든 쿠폰을 돌려준다(응답이 끊겨 다시 눌러도 한 장)
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body?.request ?? "")) return json({ code: "bad_request", message: "화면을 새로 고친 뒤 다시 눌러 주세요" }, 400);
  const { data, error } = await supabaseAdmin().rpc("take_coupon", {
    p_user: user.id,
    p_shop: shop.id,
    p_offer: `${shop.name} · ${offer.label}`,
    p_cost: offer.cost,
    p_value: offer.won,
    p_request: body!.request,
  });
  if (error) {
    if (/not_enough/.test(error.message)) return json({ code: "not_enough", message: "포인트가 모자라요" }, 409);
    console.error("take_coupon", error);
    return json({ code: "db_error", message: "쿠폰을 받지 못했어요" }, 500);
  }
  const row = (Array.isArray(data) ? data[0] : data) as { coupon_id: string; coupon_code: string; balance: number };
  const w = await wallet(user.id);
  return json({ coupon: { id: row.coupon_id, code: row.coupon_code }, wallet: w });
}
