// 상인 화면: 가게 현황(GET ?s=가게) · 쿠폰 사용 처리(POST {shop, code}). 머리글 x-admin-key 필요
// (시연에선 운영자가 가게 역할 — 실제 서비스면 가게마다 로그인). 사용 처리는 DB 함수 use_coupon(그 가게 쿠폰만, 한 번만).
import { isAdmin } from "@/lib/admin";
import { SHOP_BY_ID, type ShopStats } from "@/lib/shops";
import { json, supabaseAdmin } from "@/lib/supabase/server";

const KST = 9 * 3600_000;
function monthStart(now = new Date()) {
  const k = new Date(now.getTime() + KST);
  return new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), 1) - KST).toISOString();
}

export async function GET(req: Request) {
  if (!isAdmin(req)) return json({ code: "forbidden", message: "운영 암호가 맞지 않아요" }, 401);
  const s = new URL(req.url).searchParams.get("s") || "";
  if (!SHOP_BY_ID[s]) return json({ code: "bad_shop", message: "없는 가게예요" }, 400);
  const db = supabaseAdmin();
  const [{ data: used, error: e1 }, { count: waiting, error: e2 }] = await Promise.all([
    db.from("coupons").select("user_id, offer, value_won, used_at").eq("shop_id", s).eq("status", "used").gte("used_at", monthStart()).order("used_at", { ascending: false }),
    db.from("coupons").select("id", { count: "exact", head: true }).eq("shop_id", s).eq("status", "active"),
  ]);
  if (e1 || e2) return json({ code: "db_error", message: "가게 현황을 읽지 못했어요" }, 500);
  const rows = used ?? [];
  const body: ShopStats = {
    shop: s,
    month: { guests: new Set(rows.map((r) => r.user_id)).size, used: rows.length, won: rows.reduce((t, r) => t + (r.value_won ?? 0), 0) },
    waiting: waiting ?? 0,
    recent: rows.slice(0, 6).map((r) => ({ offer: r.offer, value_won: r.value_won, used_at: r.used_at })),
  };
  return json(body);
}

export async function POST(req: Request) {
  if (!isAdmin(req)) return json({ code: "forbidden", message: "운영 암호가 맞지 않아요" }, 401);
  const body = (await req.json().catch(() => null)) as { shop?: string; code?: string } | null;
  const shop = body?.shop && SHOP_BY_ID[body.shop] ? body.shop : null;
  const code = (body?.code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!shop) return json({ code: "bad_shop", message: "없는 가게예요" }, 400);
  if (code.length !== 6) return json({ code: "bad_code", message: "쿠폰 번호 6자리를 넣어 주세요" }, 400);
  const { data, error } = await supabaseAdmin().rpc("use_coupon", { p_shop: shop, p_code: code });
  if (error) {
    const m = error.message;
    if (/no_coupon/.test(m)) return json({ code: "no_coupon", message: "없는 쿠폰 번호예요" }, 404);
    if (/other_shop/.test(m)) return json({ code: "other_shop", message: "다른 가게 쿠폰이에요" }, 409);
    if (/already_used/.test(m)) return json({ code: "already_used", message: "이미 쓴 쿠폰이에요" }, 409);
    console.error("use_coupon", error);
    return json({ code: "db_error", message: "사용 처리를 못 했어요" }, 500);
  }
  const row = (Array.isArray(data) ? data[0] : data) as { coupon_id: string; offer: string; value_won: number };
  return json({ ok: true, offer: row.offer, value_won: row.value_won });
}
