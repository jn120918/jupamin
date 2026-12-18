// 금 나와라 뚝딱(이웃 기부 미션) 진행 — 공개. 기존 줍기 기록을 읽기만 한다(lib/gold.ts). 사용자 번호는 내보내지 않고, 로그인한 본인에게만 내 몫(mine)을 붙인다.
// ?detail=1 이면 기업 화면(/report/gold)용 묶음 숫자(품목·시간대)를 더한다 — 개인을 알 수 있는 값은 없다.
import { connection } from "next/server";
import { CATALOG_BY_ID } from "@/lib/catalog";
import { KKAEBI } from "@/lib/kkaebi";
import { GOLD, computeGold, goldPhase, type GoldRow, type GoldState } from "@/lib/gold";
import { json, supabaseAdmin, userFromRequest } from "@/lib/supabase/server";

// 개발 때만: GOLD_FROM(시작 시각)을 당겨 실제 기록으로 셈을 맞춰 본다. 운영 배포에서는 무시한다.
const FROM = process.env.NODE_ENV !== "production" && process.env.GOLD_FROM ? process.env.GOLD_FROM : GOLD.startsAt;

const hourKst = (iso: string) => `${new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", hourCycle: "h23" }).format(new Date(iso)).replace(/\D/g, "")}시`;

export async function GET(req: Request) {
  await connection();
  const detail = new URL(req.url).searchParams.get("detail") === "1";
  const state = goldPhase(Date.now(), FROM);
  const base: GoldState = {
    id: GOLD.id,
    state,
    sponsor: GOLD.sponsor,
    sponsorId: GOLD.sponsorId,
    cause: GOLD.cause,
    startsAt: FROM,
    endsAt: GOLD.endsAt,
    pledgeWon: GOLD.pledgeWon,
    perPerson: GOLD.perPerson,
    n: 0,
    people: 0,
    stages: GOLD.stages.map((s) => ({ at: s.at, bonusWon: s.bonusWon, reachedAt: null })),
    mine: null,
  };
  if (state === "soon") return json({ mission: base });
  try {
    const { data, error } = await supabaseAdmin()
      .from("pickups")
      .select(detail ? "id,user_id,collected_at,item" : "id,user_id,collected_at")
      .eq("status", "collected")
      .is("gate", null)
      .gte("collected_at", new Date(FROM).toISOString())
      .lt("collected_at", new Date(GOLD.endsAt).toISOString())
      .order("collected_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(5000);
    if (error) throw error;
    const rows = (data ?? []) as unknown as (GoldRow & { item?: string })[];
    const me = req.headers.get("authorization") ? (await userFromRequest(req))?.id : null;
    const g = computeGold(rows, me);
    const out: GoldState = { ...base, n: g.n, people: g.people, stages: g.stages, mine: g.mine };
    if (detail) {
      // 한 사람 몫(perPerson)까지만 센 기록으로 품목·시간대를 묶는다
      const per = new Map<string, number>();
      const items = new Map<string, number>();
      const hours = new Map<string, number>();
      for (const r of rows) {
        const k = per.get(r.user_id) ?? 0;
        if (k >= GOLD.perPerson) continue;
        per.set(r.user_id, k + 1);
        const name = KKAEBI[r.item ?? ""]?.name ?? CATALOG_BY_ID[r.item ?? ""]?.name ?? "기타";
        items.set(name, (items.get(name) ?? 0) + 1);
        const h = hourKst(r.collected_at);
        hours.set(h, (hours.get(h) ?? 0) + 1);
      }
      const sort = (m: Map<string, number>) => [...m].map(([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n);
      out.detail = { all: rows.length, capped: rows.length - g.n, byItem: sort(items).slice(0, 8), byHour: [...hours].map(([h, n]) => ({ h, n })) };
    }
    return json({ mission: out });
  } catch (e) {
    console.error("gold", e);
    return json({ code: "db_error", message: "금빛을 읽지 못했어요", mission: null }, 500);
  }
}
