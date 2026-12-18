// 운영자·구청: 구청 대시보드 집계(GET ?p=weekend|night|month|all). 머리글 x-admin-key 필요(운영 암호 또는 구청 시연 계정).
// 칸별 수거량 · 주운 시각 · 품목 · 참여 인원 수만 낸다(사진·사용자·크루 이름은 내보내지 않음). 추천 계산은 화면(lib/gu.ts guPlan)이 공공데이터 파일과 합쳐서 한다.
import { denyMessage, viewerOf } from "@/lib/admin";
import { CATALOG_BY_ID } from "@/lib/catalog";
import { guPeriod, type GuData } from "@/lib/gu";
import { readAll } from "@/lib/read-all";
import { GRAMS, NOT_RECYCLED, kstHour, people, prevOf } from "@/lib/report";
import { json, supabaseAdmin } from "@/lib/supabase/server";

type Row = { id: string; item: string | null; user_id: string | null; crew_id: string | null; cell_id: string | null; created_at: string; collected_at: string | null; crowd_mult: number | null };
type Cell = { id: string; road: string | null; area: string };

export async function GET(req: Request) {
  const who = viewerOf(req);
  if (who?.role !== "admin" && who?.role !== "gu") return json({ code: "forbidden", message: denyMessage(req) }, 401);
  const now = new Date();
  const period = guPeriod(new URL(req.url).searchParams.get("p") || "weekend", now);
  if (!period) return json({ code: "bad_period", message: "기간을 알 수 없어요" }, 400);
  const db = supabaseAdmin();

  let done: Row[], cells: Cell[], pending: number, raids: number, coupons: { value_won: number }[];
  try {
    const [d, c, pq, rq, cq] = await Promise.all([
      readAll<Row>((a, b) => {
        let q = db.from("pickups").select("id, item, user_id, crew_id, cell_id, created_at, collected_at, crowd_mult").eq("status", "collected").lte("collected_at", period.to);
        if (period.from) q = q.gte("collected_at", period.from);
        return q.order("collected_at", { ascending: false }).order("id").range(a, b);
      }),
      readAll<Cell>((a, b) => db.from("cells").select("id, road, area").order("id").range(a, b)),
      (() => {
        // 아직 넣을 수 있는 것만(2시간이 지나면 인증할 수 없음)
        const alive = new Date(now.getTime() - 2 * 3600_000).toISOString();
        const q = db.from("pickups").select("id", { count: "exact", head: true }).eq("status", "pending").lte("created_at", period.to)
          .gte("created_at", period.from && period.from > alive ? period.from : alive);
        return q;
      })(),
      (() => {
        let q = db.from("raids").select("id", { count: "exact", head: true }).not("starts_at", "is", null).lte("starts_at", period.to);
        if (period.from) q = q.gte("starts_at", period.from);
        return q;
      })(),
      // 골목 리턴 루프: 이 기간 골목 가게에서 쓴 쿠폰
      readAll<{ value_won: number }>((a, b) => {
        let q = db.from("coupons").select("value_won").eq("status", "used").lte("used_at", period.to);
        if (period.from) q = q.gte("used_at", period.from);
        return q.order("used_at", { ascending: false }).order("id").range(a, b);
      }),
    ]);
    if (pq.error || rq.error) throw pq.error ?? rq.error;
    [done, cells, pending, raids, coupons] = [d, c, pq.count ?? 0, rq.count ?? 0, cq];
  } catch {
    return json({ code: "db_error", message: "기록을 읽지 못했어요" }, 500);
  }

  const cellBy = new Map(cells.map((c) => [c.id, c]));
  const cellN = new Map<string, number>();
  const itemN = new Map<string, number>();
  const hours = Array<number>(24).fill(0);
  const users = new Set<string>();
  const crews = new Set<string>();
  let boosted = 0;
  for (const r of done) {
    const item = r.item && CATALOG_BY_ID[r.item] ? r.item : "other";
    itemN.set(item, (itemN.get(item) ?? 0) + 1);
    if (r.cell_id) cellN.set(r.cell_id, (cellN.get(r.cell_id) ?? 0) + 1);
    if (r.user_id) users.add(r.user_id);
    if (r.crew_id) crews.add(r.crew_id);
    if ((r.crowd_mult ?? 1) > 1) boosted++;
    hours[kstHour(r.created_at)]++;
  }
  const ppl = people(done);

  // 비교 기간(주말·오늘 밤은 7일 전, 이번 달은 지난달 같은 날짜까지) — 못 읽으면 비교만 빼고 보여 준다
  let prev: GuData["prev"] = null;
  const pv = prevOf(period);
  if (pv) {
    try {
      const [pr, pc] = await Promise.all([
        readAll<Row>((a, b) =>
          db.from("pickups").select("id, item, user_id, crew_id, cell_id, created_at, collected_at, crowd_mult").eq("status", "collected").gte("collected_at", pv.from).lt("collected_at", pv.to)
            .order("collected_at", { ascending: false }).order("id").range(a, b),
        ),
        db.from("coupons").select("id", { count: "exact", head: true }).eq("status", "used").gte("used_at", pv.from).lt("used_at", pv.to),
      ]);
      if (pc.error) throw pc.error;
      const pn = new Map<string, number>();
      for (const r of pr) if (r.cell_id) pn.set(r.cell_id, (pn.get(r.cell_id) ?? 0) + 1);
      const pp = people(pr);
      prev = {
        ...pv,
        collected: pr.length,
        grams: pr.reduce((s, r) => s + (GRAMS[r.item && CATALOG_BY_ID[r.item] ? r.item : "other"] ?? 5), 0),
        users: pp.users,
        teams: pp.teams,
        coupons: pc.count ?? 0,
        cells: [...pn.entries()].map(([id, count]) => ({ id, area: cellBy.get(id)?.area ?? "kondae", count })),
      };
    } catch {
      prev = null;
    }
  }
  const items = [...itemN.entries()]
    .map(([id, count]) => ({ id, name: CATALOG_BY_ID[id].name, count, grams: (GRAMS[id] ?? 5) * count, recycled: !NOT_RECYCLED.has(id) }))
    .sort((a, b) => b.count - a.count);
  const body: GuData = {
    now: now.getTime(),
    period,
    totals: {
      collected: done.length,
      grams: items.reduce((s, i) => s + i.grams, 0),
      recycledGrams: items.filter((i) => i.recycled).reduce((s, i) => s + i.grams, 0),
      users: users.size,
      crews: crews.size,
      teams: ppl.teams,
      boosted,
      coupons: coupons.length,
      couponWon: coupons.reduce((s, x) => s + (x.value_won ?? 0), 0),
      raids,
      pending,
    },
    cells: [...cellN.entries()]
      .map(([id, count]) => ({ id, road: cellBy.get(id)?.road ?? null, area: cellBy.get(id)?.area ?? "kondae", count }))
      .sort((a, b) => b.count - a.count),
    hours,
    items,
    prev,
    last: done[0]?.id ?? null,
  };
  return json(body);
}
