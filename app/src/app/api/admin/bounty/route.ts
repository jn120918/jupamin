// 자사 쓰레기 회수 후원 리포트(기업 화면, docs/22) — GET ?c=기업. 머리글 x-admin-key: 운영 암호(모든 기업) 또는 기업 시연 계정(자기 것만).
// 사례금 내역은 1건 = 확인된 회수 1개(bounty_hits via 'qr': 사진 인식 + 수거함 QR 로 넣은 줍기). 체험 수거함(via 'try', QR 없이)은 따로 세고 궤짝에서 빼지 않는다.
// 1개당 청구는 없다(캠페인 정액, 0_기준_사업기획안 4-2). 사례금은 궤짝 budget_won 에서 나가고, 쓴 돈은 spent_won(apply_bounties 가 'qr' 건만 더함).
// 후원 효과는 두 가지로 어림한다(상표가 읽힌 줍기 하루 평균): ① 우리 브랜드 후원 전 2주 → 후원 중  ② 같은 품목, 후원하지 않은 다른 회사 브랜드 같은 기간.
//   사례금 때문에 상표가 보이게 찍는 사람이 늘어난 영향도 섞이므로 '어림'이라 부르고, 후원 2주·양쪽 30개가 모이기 전에는 배수를 내지 않는다(fair).
import { denyMessage, viewerOf } from "@/lib/admin";
import { brandKey, canonBrand } from "@/lib/brands";
import { CATALOG_BY_ID } from "@/lib/catalog";
import { PARTNER_BY_ID, displayBrand, houseOf, partnerIdOf } from "@/lib/partners";
import { readAll } from "@/lib/read-all";
import { json, supabaseAdmin } from "@/lib/supabase/server";

const DAY = 86_400_000;
const BEFORE_DAYS = 14;
const FAIR_DAYS = 14; // 후원 효과 배수를 내는 최소 기간(일)
const FAIR_N = 30; // 후원 전·후원 중 각각 이만큼은 모여야 배수를 낸다

type Camp = {
  id: string; partner_id: string; hopae: string; brand_keys: string[]; items: string[]; bounty_points: number; won_per_point: number;
  budget_won: number; spent_won: number; min_conf: number; starts_at: string; ends_at: string; status: string;
};
type Hit = { pickup_id: string; user_id: string; points: number; won: number; via: string; created_at: string; pickups: { item: string; brand: string | null; cell_id: string | null; cells: { road: string | null } | null } | null };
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
  const want = who.role === "co" ? who.company : partnerIdOf(new URL(req.url).searchParams.get("c") || list[0]?.partner_id || "");
  const camp = list.find((c) => c.partner_id === want);
  const houses = who.role === "admin" ? list.map((c) => ({ partnerId: c.partner_id, house: houseOf(c.partner_id) })) : [];
  if (!camp) return json({ houses, campaign: null, company: companyOf(want) });

  try {
    const now = Date.now();
    const start = Date.parse(camp.starts_at);
    const end = Math.min(now, Date.parse(camp.ends_at));
    const since = new Date(start - BEFORE_DAYS * DAY).toISOString();
    const [hits, picks] = await Promise.all([
      readAll<Hit>((a, b) => db.from("bounty_hits").select("pickup_id, user_id, points, won, via, created_at, pickups(item, brand, cell_id, cells(road))")
        .eq("campaign_id", camp.id).eq("status", "ok").order("created_at", { ascending: false }).order("pickup_id").range(a, b).overrideTypes<Hit[], { merge: false }>()),
      readAll<Pick>((a, b) => db.from("pickups").select("id, item, brand, brand_key, brand_conf, bounty, gate, collected_at")
        .eq("status", "collected").in("item", camp.items).gte("collected_at", since).order("collected_at").order("id").range(a, b)),
    ]);

    // 후원 효과: 우리 브랜드 vs 같은 품목, 후원하지 않은 다른 회사 브랜드(상표 모름·다른 본가 방 브랜드는 뺀다) — 후원 전 2주 / 후원 중(지금까지)
    const keys = new Set(camp.brand_keys);
    const sponsored = new Set(list.filter((c) => c.id !== camp.id && c.status === "live").flatMap((c) => c.brand_keys));
    const keyOf = (p: Pick) => p.brand_key ?? (p.brand ? brandKey(canonBrand(p.brand) ?? p.brand) || null : null);
    const days = { before: BEFORE_DAYS, during: Math.max((end - start) / DAY, 1 / 24) };
    const cnt = { ours: { before: 0, during: 0 }, others: { before: 0, during: 0 } };
    let blurry = 0; // 우리 상표로 읽었지만 확신이 낮아(호패 흐림) 사례금을 주지 않은 것
    for (const p of picks) {
      const t = Date.parse(p.collected_at);
      if (t > end || p.gate) continue; // 점수를 받은 줍기만
      const k = keyOf(p);
      if (!k || (!keys.has(k) && sponsored.has(k))) continue;
      const side = keys.has(k) ? cnt.ours : cnt.others;
      side[t < start ? "before" : "during"] += 1;
      if (t >= start && k && keys.has(k) && !p.bounty && !p.gate && p.brand_conf != null && p.brand_conf < camp.min_conf) blurry += 1;
    }
    const perDay = (n: number, d: number) => Math.round((n / d) * 10) / 10;
    const ratio = (s: { before: number; during: number }) => (s.before > 0 ? Math.round((s.during / days.during / (s.before / days.before)) * 10) / 10 : null);
    const fair = days.during >= FAIR_DAYS && cnt.ours.before >= FAIR_N && cnt.ours.during >= FAIR_N;
    const billed = hits.filter((h) => h.via !== "try");
    const trial = hits.length - billed.length;

    // 사람: 만난 청년 수, 다른 밤에 다시 온 사람
    const nightOf = (iso: string) => new Date(Date.parse(iso) + 9 * 3600_000 - 6 * 3600_000).toISOString().slice(0, 10); // 서울 시각 06시 기준 하룻밤
    const nights = new Map<string, Set<string>>();
    for (const h of hits) (nights.get(h.user_id) ?? nights.set(h.user_id, new Set()).get(h.user_id)!).add(nightOf(h.created_at));
    const repeat = [...nights.values()].filter((s) => s.size >= 2).length;

    const tally = (f: (h: Hit) => string) => {
      const m = new Map<string, number>();
      for (const h of hits) m.set(f(h), (m.get(f(h)) ?? 0) + 1); // 체험 수거함 건도 넣는다(골목은 '체험 수거함'으로)
      return [...m].sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ k, n }));
    };
    const won = billed.reduce((s, h) => s + h.won, 0);
    const roadOf = (h: Hit) => (h.via === "try" ? "체험 수거함(행사장)" : (h.pickups?.cells?.road ?? "골목 미상"));
    return json({
      houses,
      company: companyOf(camp.partner_id),
      campaign: {
        id: camp.id, house: houseOf(camp.partner_id), items: camp.items.map((i) => ({ id: i, name: CATALOG_BY_ID[i]?.name ?? i })), points: camp.bounty_points,
        wonPerPoint: camp.won_per_point, budgetWon: camp.budget_won, spentWon: camp.spent_won, minConf: camp.min_conf,
        startsAt: camp.starts_at, endsAt: camp.ends_at, status: camp.status, brands: camp.brand_keys.length,
      },
      count: billed.length,
      trial,
      people: nights.size,
      repeat,
      won, // 청년에게 간 사례금(원어치, 'qr' 건 합계 = 궤짝에서 나간 돈)
      blurry,
      lift: {
        beforeDays: days.before, duringDays: Math.round(days.during * 10) / 10, fair, fairDays: FAIR_DAYS, fairN: FAIR_N,
        ours: { before: perDay(cnt.ours.before, days.before), during: perDay(cnt.ours.during, days.during), ratio: ratio(cnt.ours), n: cnt.ours },
        others: { before: perDay(cnt.others.before, days.before), during: perDay(cnt.others.during, days.during), ratio: ratio(cnt.others), n: cnt.others },
      },
      byRoad: tally(roadOf).slice(0, 6),
      byItem: tally((h) => CATALOG_BY_ID[h.pickups?.item ?? ""]?.name ?? "기타").slice(0, 6),
      recent: hits.map((h) => ({
        at: h.created_at, item: CATALOG_BY_ID[h.pickups?.item ?? ""]?.name ?? "기타", brand: displayBrand(h.pickups?.brand), road: roadOf(h), won: h.won,
        trial: h.via === "try", id: h.pickup_id,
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
