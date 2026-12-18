// 자사 쓰레기 회수 후원 리포트(기업 화면, docs/22) — GET ?c=기업. 머리글 x-admin-key: 운영 암호(모든 기업) 또는 기업 시연 계정(자기 것만).
// 청구는 1건 = 확인된 회수 1개(bounty_hits: 사진 인식 + 수거함 QR 인증을 지난 줍기). 후원 효과는 두 가지로 비교한다:
//   ① 같은 브랜드·품목의 후원 전 2주 하루 평균 → 후원 중 하루 평균  ② 같은 품목의 다른 브랜드(후원 안 함) 같은 기간 — 다 같이 늘었으면 후원 효과가 아님
import { denyMessage, viewerOf } from "@/lib/admin";
import { brandKey, canonBrand } from "@/lib/brands";
import { CATALOG_BY_ID } from "@/lib/catalog";
import { PARTNER_BY_ID } from "@/lib/partners";
import { readAll } from "@/lib/read-all";
import { json, supabaseAdmin } from "@/lib/supabase/server";

const DAY = 86_400_000;
const BEFORE_DAYS = 14;
const FEE_RATE = 0.2; // 확인 수수료(기획서 7장 가정)

type Camp = {
  id: string; partner_id: string; hopae: string; brand_keys: string[]; items: string[]; bounty_points: number; won_per_point: number;
  budget_won: number; spent_won: number; min_conf: number; starts_at: string; ends_at: string; status: string;
};
type Hit = { pickup_id: string; user_id: string; points: number; won: number; created_at: string; pickups: { item: string; brand: string | null; cell_id: string | null; cells: { road: string | null } | null } | null };
type Pick = { id: string; item: string; brand: string | null; brand_key: string | null; brand_conf: number | null; bounty: number; gate: string | null; collected_at: string };

export async function GET(req: Request) {
  const who = viewerOf(req);
  if (who?.role !== "admin" && who?.role !== "co") return json({ code: "forbidden", message: denyMessage(req) }, 401);
  const db = supabaseAdmin();
  const { data: camps, error } = await db.from("bounty_campaigns")
    .select("id, partner_id, hopae, brand_keys, items, bounty_points, won_per_point, budget_won, spent_won, min_conf, starts_at, ends_at, status")
    .neq("status", "draft").order("bounty_points", { ascending: false }).order("created_at");
  if (error) return json({ code: "db_error", message: "불러오지 못했어요" }, 500);
  const list = (camps ?? []) as Camp[];
  const want = who.role === "co" ? who.company : new URL(req.url).searchParams.get("c") || list[0]?.partner_id || "";
  const camp = list.find((c) => c.partner_id === want);
  const houses = who.role === "admin" ? list.map((c) => ({ partnerId: c.partner_id, house: c.hopae })) : [];
  if (!camp) return json({ houses, campaign: null, company: companyOf(want) });

  try {
    const now = Date.now();
    const start = Date.parse(camp.starts_at);
    const end = Math.min(now, Date.parse(camp.ends_at));
    const since = new Date(start - BEFORE_DAYS * DAY).toISOString();
    const [hits, picks] = await Promise.all([
      readAll<Hit>((a, b) => db.from("bounty_hits").select("pickup_id, user_id, points, won, created_at, pickups(item, brand, cell_id, cells(road))")
        .eq("campaign_id", camp.id).eq("status", "ok").order("created_at", { ascending: false }).order("pickup_id").range(a, b).overrideTypes<Hit[], { merge: false }>()),
      readAll<Pick>((a, b) => db.from("pickups").select("id, item, brand, brand_key, brand_conf, bounty, gate, collected_at")
        .eq("status", "collected").in("item", camp.items).gte("collected_at", since).order("collected_at").order("id").range(a, b)),
    ]);

    // 후원 효과: 우리 브랜드 vs 같은 품목 다른 브랜드 — 후원 전 2주 / 후원 중(지금까지)
    const keys = new Set(camp.brand_keys);
    const keyOf = (p: Pick) => p.brand_key ?? (p.brand ? brandKey(canonBrand(p.brand) ?? p.brand) || null : null);
    const days = { before: BEFORE_DAYS, during: Math.max((end - start) / DAY, 1 / 24) };
    const cnt = { ours: { before: 0, during: 0 }, others: { before: 0, during: 0 } };
    let blurry = 0; // 우리 상표로 읽었지만 확신이 낮아(호패 흐림) 청구에서 뺀 것
    for (const p of picks) {
      const t = Date.parse(p.collected_at);
      if (t > end) continue;
      const k = keyOf(p);
      const side = k && keys.has(k) ? cnt.ours : cnt.others;
      side[t < start ? "before" : "during"] += 1;
      if (t >= start && k && keys.has(k) && !p.bounty && !p.gate && p.brand_conf != null && p.brand_conf < camp.min_conf) blurry += 1;
    }
    const perDay = (n: number, d: number) => Math.round((n / d) * 10) / 10;

    // 사람: 만난 청년 수, 다른 밤에 다시 온 사람
    const nightOf = (iso: string) => new Date(Date.parse(iso) + 9 * 3600_000 - 6 * 3600_000).toISOString().slice(0, 10); // 서울 시각 06시 기준 하룻밤
    const nights = new Map<string, Set<string>>();
    for (const h of hits) (nights.get(h.user_id) ?? nights.set(h.user_id, new Set()).get(h.user_id)!).add(nightOf(h.created_at));
    const repeat = [...nights.values()].filter((s) => s.size >= 2).length;

    const tally = (f: (h: Hit) => string) => {
      const m = new Map<string, number>();
      for (const h of hits) m.set(f(h), (m.get(f(h)) ?? 0) + 1);
      return [...m].sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ k, n }));
    };
    const won = hits.reduce((s, h) => s + h.won, 0);
    const fee = Math.round(won * FEE_RATE);
    return json({
      houses,
      company: companyOf(camp.partner_id),
      campaign: {
        id: camp.id, house: camp.hopae, items: camp.items.map((i) => ({ id: i, name: CATALOG_BY_ID[i]?.name ?? i })), points: camp.bounty_points,
        wonPerPoint: camp.won_per_point, budgetWon: camp.budget_won, spentWon: camp.spent_won, minConf: camp.min_conf,
        startsAt: camp.starts_at, endsAt: camp.ends_at, status: camp.status, brands: camp.brand_keys.length,
      },
      count: hits.length,
      people: nights.size,
      repeat,
      won, fee, total: won + fee,
      blurry,
      lift: {
        beforeDays: days.before, duringDays: Math.round(days.during * 10) / 10,
        ours: { before: perDay(cnt.ours.before, days.before), during: perDay(cnt.ours.during, days.during), n: cnt.ours },
        others: { before: perDay(cnt.others.before, days.before), during: perDay(cnt.others.during, days.during), n: cnt.others },
      },
      byRoad: tally((h) => h.pickups?.cells?.road ?? "골목 미상").slice(0, 6),
      byItem: tally((h) => CATALOG_BY_ID[h.pickups?.item ?? ""]?.name ?? "기타").slice(0, 6),
      recent: hits.slice(0, 200).map((h) => ({
        at: h.created_at, item: CATALOG_BY_ID[h.pickups?.item ?? ""]?.name ?? "기타", brand: h.pickups?.brand ?? null, road: h.pickups?.cells?.road ?? null, won: h.won,
        id: h.pickup_id.slice(0, 8),
      })),
    });
  } catch (e) {
    console.error("bounty report", e);
    return json({ code: "db_error", message: "불러오지 못했어요" }, 500);
  }
}

function companyOf(id: string) {
  const p = PARTNER_BY_ID[id];
  return { id, name: p?.name ?? id, logo: p?.logo ?? null };
}
