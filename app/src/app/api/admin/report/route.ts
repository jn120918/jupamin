// 운영자: 클린 파트너 리포트 집계(GET ?p=기간&c=기업 | b=브랜드). 머리글 x-admin-key 필요(운영 암호 또는 기업 시연 계정).
// 기업별 수치는 참여 기업에게만 주는 값이라(기획안 8-3-4 공개 범위) 운영 암호 뒤에 둔다 — 기업 시연 계정은 자기 리포트만(다른 기업 목록·레이드 목록은 내보내지 않음). 사진·사용자는 내보내지 않는다.
// 브랜드는 국내 제조·수입·유통사로 묶는다(partners.ts) — 서울형 생산자 참여제(P1) 분담도 기업 단위라서.
import { denyMessage, viewerOf } from "@/lib/admin";
import { canonBrand } from "@/lib/brands";
import { CATALOG_BY_ID, GROUP_BY_ID } from "@/lib/catalog";
import { OTHER_BRAND, PARTNERS, PARTNER_BY_ID, displayBrand, groupIdOf, partnerIdOf, type Partner } from "@/lib/partners";
import { GRAMS, NIGHT_BARS, NOT_RECYCLED, QUEST_DAYS, kstHour, kstWeekday, nightSlot, people, periodOf, prevOf, type Report, type ReportCompany, type ReportCompanyChip, type ReportData } from "@/lib/report";
import { readAll } from "@/lib/read-all";
import { json, supabaseAdmin } from "@/lib/supabase/server";

type Row = { id: string; item: string | null; brand: string | null; user_id: string | null; crew_id: string | null; cell_id: string | null; created_at: string; collected_at: string | null };
type Cell = { id: string; road: string | null; area: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLS = "id, item, brand, user_id, crew_id, cell_id, created_at, collected_at";
const TAG_ORDER = (p: Partner | null) => (p?.tags?.includes("poc") ? 0 : p?.tags?.includes("wish") ? 1 : 2);

/** 많은 순으로 센 것 중 1등(같으면 먼저 나온 것) */
function top<K>(counts: Map<K, number>) {
  let best: K | undefined;
  let n = -1;
  for (const [k, v] of counts) if (v > n) [best, n] = [k, v];
  return best;
}
const bump = <K,>(m: Map<K, number>, k: K, by = 1) => m.set(k, (m.get(k) ?? 0) + by);
/** 기록의 묶음 열쇠(브랜드가 안 보이면 null) */
const gid = (r: Row) => {
  const b = canonBrand(r.brand);
  return b ? groupIdOf(b) : null;
};

// 화면에는 가상 기업·가상 상표만(partners.ts). 기업에 묶이지 않는 상표는 모두 '기타 상표' 한 묶음
function companyOf(id: string, p: Partner | null): ReportCompany {
  return {
    id,
    name: p?.name ?? OTHER_BRAND,
    sub: p?.sub ?? null,
    sector: p?.sector ?? null,
    logo: p?.logo ?? null,
    mapped: !!p,
    lineup: p?.shown ?? [OTHER_BRAND],
    facts: [],
    link: p?.link ?? null,
    quest: p?.quest ?? null,
  };
}

export async function GET(req: Request) {
  const who = viewerOf(req);
  if (who?.role !== "admin" && who?.role !== "co") return json({ code: "forbidden", message: denyMessage(req) }, 401);
  const own = who.role === "co" ? who.company : null; // 기업 시연 계정은 자기 것만
  const url = new URL(req.url);
  const db = supabaseAdmin();
  const now = new Date();

  const { data: raids } = await db.from("raids").select("id, name, status, starts_at").order("created_at", { ascending: false }).limit(8);
  const p = url.searchParams.get("p") || "month";
  let raid: { id: string; name: string } | null = null;
  if (p.startsWith("raid:")) {
    const id = p.slice(5);
    if (!UUID.test(id)) return json({ code: "bad_period", message: "레이드를 알 수 없어요" }, 400);
    raid = (raids ?? []).find((r) => r.id === id) ?? (await db.from("raids").select("id, name").eq("id", id).maybeSingle()).data;
  }
  const period = periodOf(p, now, raid);
  if (!period) return json({ code: "bad_period", message: "기간을 알 수 없어요" }, 400);
  const ended = Date.parse(period.to) < now.getTime(); // 낮에 보는 지난밤처럼 이미 끝난 기간 — 끝 시각까지만

  let done: Row[], wait: Row[], cells: Cell[];
  try {
    [done, wait, cells] = await Promise.all([
      // 회수(수거함 인증 끝) — 새것부터
      readAll<Row>((a, b) => {
        let q = db.from("pickups").select(COLS).eq("status", "collected");
        if (period.raid) q = q.eq("raid_id", period.raid);
        else if (period.from) q = q.gte("collected_at", period.from);
        if (!period.raid && ended) q = q.lt("collected_at", period.to);
        return q.order("collected_at", { ascending: false }).order("id").range(a, b);
      }),
      // 인증 대기(레이드 기간은 인증 때 레이드가 붙으므로 없음)
      period.raid
        ? Promise.resolve([] as Row[])
        : readAll<Row>((a, b) => {
            // 아직 넣을 수 있는 것만(2시간이 지나면 인증할 수 없음)
            const alive = new Date(Date.now() - 2 * 3600_000).toISOString();
            let q = db.from("pickups").select(COLS).eq("status", "pending").not("brand", "is", null).gte("created_at", period.from && period.from > alive ? period.from : alive);
            if (ended) q = q.lt("created_at", period.to);
            return q.order("created_at", { ascending: false }).order("id").range(a, b);
          }),
      readAll<Cell>((a, b) => db.from("cells").select("id, road, area").order("id").range(a, b)),
    ]);
  } catch {
    return json({ code: "db_error", message: "기록을 읽지 못했어요" }, 500);
  }
  const cellBy = new Map(cells.map((c) => [c.id, c]));

  // 기업끼리 모으기 — 기업을 모르는 브랜드는 브랜드 하나가 한 묶음(이름은 가장 많이 쓰인 표기)
  const groups = new Map<string, { partner: Partner | null; rows: Row[]; names: Map<string, number> }>();
  for (const r of done) {
    const id = gid(r);
    if (!id) continue;
    const g = groups.get(id) ?? { partner: PARTNER_BY_ID[id] ?? null, rows: [] as Row[], names: new Map<string, number>() };
    g.rows.push(r);
    bump(g.names, displayBrand(r.brand) ?? OTHER_BRAND);
    groups.set(id, g);
  }
  const ranked = [...groups.entries()].sort((a, b) => b[1].rows.length - a[1].rows.length);
  const branded = ranked.reduce((s, [, g]) => s + g.rows.length, 0);
  const chips: ReportCompanyChip[] = ranked.map(([id, g]) => ({
    id,
    name: g.partner?.name ?? OTHER_BRAND,
    count: g.rows.length,
    tags: g.partner?.tags ?? [],
    logo: g.partner?.logo ?? null,
    mapped: !!g.partner,
  }));
  // 실증 후보·추가 제안 기업은 이 기간 0개여도 고를 수 있게
  for (const x of PARTNERS) {
    if (x.tags?.length && !groups.has(x.id)) chips.push({ id: x.id, name: x.name, count: 0, tags: x.tags, logo: x.logo ?? null, mapped: true });
  }
  chips.sort((a, b) => b.count - a.count || TAG_ORDER(PARTNER_BY_ID[a.id] ?? null) - TAG_ORDER(PARTNER_BY_ID[b.id] ?? null) || a.name.localeCompare(b.name, "ko"));

  // 고른 기업 — c(기업 id) > b(브랜드 → 기업) > 가장 최근에 회수된 기업(방금 주운 것이 바로 보이게 · 확인된 기업 먼저, 없으면 확인 전 브랜드)
  const askC = partnerIdOf(url.searchParams.get("c") ?? "") || null;
  const askB = canonBrand(url.searchParams.get("b"));
  let key: string | null = null;
  if (own) key = own;
  else if (askC && (PARTNER_BY_ID[askC] || groups.has(askC))) key = askC;
  else if (askB) key = groupIdOf(askB);
  else {
    const r = done.find((x) => PARTNER_BY_ID[gid(x) ?? ""]) ?? done.find((x) => gid(x));
    key = r ? gid(r) : null;
  }

  let report: Report | null = null;
  if (key) {
    const g = groups.get(key);
    const partner = PARTNER_BY_ID[key] ?? null;
    const rows = g?.rows ?? [];
    const company = companyOf(key, partner);
    const items = new Map<string, number>();
    const grp = new Map<string, number>();
    const cellN = new Map<string, number>();
    const hours = Array<number>(24).fill(0);
    const weekdays = Array<number>(7).fill(0);
    const crews = new Set<string>();
    for (const r of rows) {
      const item = r.item && CATALOG_BY_ID[r.item] ? r.item : "other";
      bump(items, item);
      bump(grp, CATALOG_BY_ID[item].group);
      if (r.cell_id) bump(cellN, r.cell_id);
      if (r.crew_id) crews.add(r.crew_id);
      hours[kstHour(r.created_at)]++;
      weekdays[kstWeekday(r.created_at)]++;
    }
    const itemRows = [...items.entries()]
      .map(([id, count]) => ({ id, name: CATALOG_BY_ID[id].name, group: CATALOG_BY_ID[id].group, count, grams: (GRAMS[id] ?? 5) * count, recycled: !NOT_RECYCLED.has(id) }))
      .sort((a, b) => b.count - a.count);
    const cellRows = [...cellN.entries()]
      .map(([id, count]) => ({ id, road: cellBy.get(id)?.road ?? null, area: cellBy.get(id)?.area ?? "kondae", count }))
      .sort((a, b) => b.count - a.count);
    const groupRows = [...grp.entries()].map(([id, count]) => ({ id, name: GROUP_BY_ID[id]?.name ?? id, count })).sort((a, b) => b.count - a.count);
    const roads = [...new Set(cellRows.map((c) => c.road).filter((x): x is string => !!x))].slice(0, 2);
    // 추천 요일·시각은 금·토 밤(18시~새벽 5시, 새벽은 전날 밤으로 셈)에서만 — 그 밤 기록이 없으면 요일·시각 없이 골목·품목만
    const slots = new Map<number, number>(); // 요일 × 100 + 시
    for (const r of rows) {
      const s = nightSlot(r.created_at);
      if (QUEST_DAYS.includes(s.day) && NIGHT_BARS.includes(s.h)) bump(slots, s.day * 100 + s.h);
    }
    const slot = top(slots);
    const slotN = [...slots.values()].reduce((a, b) => a + b, 0);
    const ppl = people(rows);
    // 비교 기간의 같은 기업 숫자 — 못 읽으면 비교만 뺀다
    let prev: Report["prev"] = null;
    const pv = prevOf(period);
    if (pv) {
      try {
        const pr = (
          await readAll<Row>((a, b) =>
            db.from("pickups").select(COLS).eq("status", "collected").gte("collected_at", pv.from).lt("collected_at", pv.to).order("collected_at", { ascending: false }).order("id").range(a, b),
          )
        ).filter((r) => gid(r) === key);
        const idOf = (r: Row) => (r.item && CATALOG_BY_ID[r.item] ? r.item : "other");
        prev = {
          ...pv,
          count: pr.length,
          grams: pr.filter((r) => !NOT_RECYCLED.has(idOf(r))).reduce((s, r) => s + (GRAMS[idOf(r)] ?? 5), 0),
          users: people(pr).users,
          cells: new Set(pr.map((r) => r.cell_id).filter(Boolean)).size,
        };
      } catch {
        prev = null;
      }
    }
    report = {
      company,
      brands: [...(g?.names ?? new Map<string, number>()).entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ko")),
      count: rows.length,
      pending: wait.filter((r) => gid(r) === key).length,
      grams: itemRows.filter((i) => i.recycled).reduce((s, i) => s + i.grams, 0),
      crews: crews.size,
      users: ppl.users,
      teams: ppl.teams,
      cells: cellRows,
      hours,
      weekdays,
      items: itemRows,
      groups: groupRows,
      share: branded ? rows.length / branded : 0,
      rank: rows.length ? ranked.findIndex(([id]) => id === key) + 1 : 0,
      recent: rows.slice(0, 6).map((r) => ({
        id: r.id,
        item: CATALOG_BY_ID[r.item ?? ""]?.name ?? "기타 쓰레기",
        road: r.cell_id ? (cellBy.get(r.cell_id)?.road ?? null) : null,
        at: r.collected_at ?? r.created_at,
      })),
      quest: rows.length
        ? { roads, weekday: slot === undefined ? null : Math.floor(slot / 100), hour: slot === undefined ? null : slot % 100, n: slotN, group: groupRows[0]?.name ?? "" }
        : null,
      last: rows[0]?.id ?? null,
      prev,
    };
  }

  const body: ReportData = {
    now: now.getTime(),
    period,
    raids: (raids ?? []).filter((r) => !own || r.id === period.raid).map((r) => ({ id: r.id, name: r.name, status: r.status, starts_at: r.starts_at })),
    companies: own ? chips.filter((x) => x.id === own) : chips,
    totals: { collected: done.length, branded },
    report,
  };
  return json(body);
}
