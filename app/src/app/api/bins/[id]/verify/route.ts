// 수거함 QR 인증 — 서명 검증 → 최근 2시간 '대기' 줍기를 모두 수집 완료·포인트(Supabase collect_pickups, 원자적)
// 점수 = 계열 점수 + 도감 새 칸 +20 + 계열을 다 모으면 +50 + 같은 품목 EVOLVE_AT 번째면 줍깨비 진화 +30 — 규칙은 catalog.ts(scoreRules) 하나에서 넘긴다
// 어뷰징 대책: 보상 시간(밤 21~03시·레이드·행사 시간) · 하룻밤 상한 · 칸 몫 — 막히면 점수만 0, 기록은 남음(rules.ts, 이유는 gate)
// 인파 보너스: 지금 그 구역 혼잡도(서울시 실시간 도시데이터)로 계열 점수 ×1.5·×2(live.ts CROWD_MULT) — 배수는 여기(서버)서만 정해 넘긴다
import { nightStart } from "@/lib/alleys";
import { verifyBinToken } from "@/lib/bin-token";
import { CATALOG_BY_ID, GROUP_BY_ID, NEW_BONUS, SET_BONUS, groupItems, scoreRules } from "@/lib/catalog";
import { KKAEBI } from "@/lib/kkaebi";
import { crowdNow } from "@/lib/live-server";
import type { AreaKey } from "@/lib/risk";
import { isEventDay, rewardRules, type Gate } from "@/lib/rules";
import { json, supabaseAdmin, userFromRequest } from "@/lib/supabase/server";

export async function POST(req: Request, ctx: RouteContext<"/api/bins/[id]/verify">) {
  const user = await userFromRequest(req);
  if (!user) return json({ code: "unauthorized", message: "로그인이 필요해요" }, 401);
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as { t?: string; retry?: boolean } | null;
  const db = supabaseAdmin();
  const crowdK = crowdNow("kondae"); // 시연 수거함은 모두 건대 칸 — 서울 API 를 미리 출발(최대 2.5초)
  // 하루 내내 연 행사(24시간 단추) 중이면 칸 몫을 넉넉히(rules.ts EVENT_CELL). 못 읽으면 평소 몫
  const eventDay = db
    .from("play_rules")
    .select("open_from, open_until")
    .eq("id", 1)
    .maybeSingle()
    .then(
      ({ data }) => isEventDay(data?.open_from, data?.open_until, Date.now()),
      () => false,
    );

  const { data: bin } = await db.from("bins").select("id, label, cell_id, secret").eq("id", id).maybeSingle();
  if (!bin || !verifyBinToken(bin.secret, bin.id, body?.t)) {
    return json({ code: "bad_qr", message: "수거함 QR이 맞지 않아요" }, 403);
  }

  const area = areaOfCell(bin.cell_id);
  const crowd = area === "kondae" ? await crowdK : await crowdNow(area);
  const p_rules = { ...scoreRules(), ...rewardRules(await eventDay), crowdMult: crowd.mult, crowdLevel: crowd.level ?? "" };
  const { data, error } = await db.rpc("collect_pickups", { p_user: user.id, p_bin: bin.id, p_rules });
  if (error) {
    console.error("collect_pickups", error);
    return json({ code: "db_error", message: "인증하지 못했어요" }, 500);
  }
  let rows = (Array.isArray(data) ? data : []) as Collected[];
  // 처리는 됐는데 응답을 못 받아 다시 보낸 경우: 방금(3분 안) 이 수거함에 넣은 것을 다시 보여 준다(점수는 그대로)
  if (!rows.length && body?.retry === true) rows = await lastBatch(db, user.id, bin.id, bin.cell_id);
  if (!rows.length) {
    // 왜 없는지 화면에서 알려 주려고: 이 사람(이 브라우저) 줍기가 하나도 없음 · 2시간 지난 대기 줍기가 있음
    const old = new Date(Date.now() - 2 * 3600_000).toISOString();
    const [all, stale] = await Promise.all([
      db.from("pickups").select("id", { count: "exact", head: true }).eq("user_id", user.id),
      db.from("pickups").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "pending").lte("created_at", old),
    ]);
    return json(
      {
        code: "no_pending", message: "인증할 줍기가 없어요. 먼저 쓰레기를 찍어 주세요", bin: { id: bin.id, label: bin.label },
        fresh: all.count === 0, stale: (stale.count ?? 0) > 0,
      },
      409,
    );
  }
  const items = rows.map((r) => {
    const it = CATALOG_BY_ID[r.item] ?? CATALOG_BY_ID.other;
    const k = KKAEBI[it.id];
    const crowdExtra = r.gate ? 0 : Math.max(0, r.points - r.bonus - it.points); // 인파 보너스로 더해진 몫
    return {
      id: it.id, name: it.name, rarity: it.rarity, icon: it.icon, points: r.points, bonus: r.bonus, crowdExtra, newItem: r.new_item, setDone: r.set_done,
      gate: r.gate ?? null, evolved: !!r.evolved, kkaebi: k ? { name: k.name, evo: k.evo } : null,
    };
  });
  const sets = rows
    .filter((r) => r.set_done)
    .map((r) => ({ id: r.set_done!, name: GROUP_BY_ID[r.set_done!]?.name ?? r.set_done!, size: groupItems(r.set_done!).length, scored: r.bonus >= NEW_BONUS + SET_BONUS }));
  const last = rows[rows.length - 1];
  const alleys = await alleyStates(db).catch((e) => {
    console.error("alleyStates", e);
    return null;
  });
  return json({
    items,
    sets,
    item: items[items.length - 1], // 마지막(가장 최근) 줍기 — 한 건일 때와 같은 자리
    points: rows.reduce((s, r) => s + r.points, 0),
    cellId: rows[0].cell_id,
    road: rows[0].road ?? bin.label,
    bin: { id: bin.id, label: bin.label },
    alleys,
    crowd,
    cell: last.cell_target ? { n: last.cell_n, target: last.cell_target } : undefined, // 이 칸 오늘 밤 점수 준 수 · 몫
  });
}

/** 칸 번호 앞 글자로 구역: K = 건대맛의거리, T = 뚝섬(본선장 칸 등은 실시간 장소가 없어 보너스 없음) */
function areaOfCell(cell: string | null): AreaKey | null {
  return cell?.startsWith("K") ? "kondae" : cell?.startsWith("T") ? "ttukseom" : null;
}

type Collected = {
  pickup_id: string; item: string; points: number; bonus: number; new_item: boolean; set_done: string | null; evolved?: boolean; cell_id: string; road: string | null;
  gate: Gate | null; cell_n: number; cell_target: number;
};

async function lastBatch(db: ReturnType<typeof supabaseAdmin>, userId: string, binId: string, cellId: string): Promise<Collected[]> {
  const { data } = await db.from("pickups").select("id, item, points, bonus, new_item, set_done, evolved, gate, cell_id, collected_at")
    .eq("user_id", userId).eq("bin_id", binId).eq("status", "collected")
    .gte("collected_at", new Date(Date.now() - 3 * 60_000).toISOString()).order("collected_at", { ascending: false }).order("created_at").limit(60);
  const at = data?.[0]?.collected_at;
  return (data ?? []).filter((r) => r.collected_at === at)
    .map((r) => ({ ...r, pickup_id: r.id, bonus: r.bonus ?? 0, cell_id: r.cell_id ?? cellId, road: null, cell_n: 0, cell_target: 0 }) as Collected);
}

/** 골목 사진용: 수거함 골목마다 정화 건수 — 진행 중 레이드가 있으면 그 레이드, 없으면 오늘 밤(방금 인증한 1건 포함) */
async function alleyStates(db: ReturnType<typeof supabaseAdmin>) {
  const now = new Date().toISOString();
  const [{ data: bins, error: e1 }, { data: live, error: e2 }] = await Promise.all([
    db.from("bins").select("id, label, cell_id").order("id"),
    db.from("raids").select("id").eq("status", "live").lte("starts_at", now).gt("ends_at", now).limit(1),
  ]);
  if (e1 || e2 || !bins) throw e1 ?? e2;
  const raidId = live?.[0]?.id as string | undefined;
  let q = db
    .from("pickups")
    .select("cell_id")
    .eq("status", "collected")
    .in(
      "cell_id",
      bins.map((b) => b.cell_id),
    );
  q = raidId ? q.eq("raid_id", raidId) : q.gte("collected_at", nightStart());
  const { data: rows, error } = await q;
  if (error) throw error;
  const count: Record<string, number> = {};
  for (const r of rows ?? []) count[r.cell_id] = (count[r.cell_id] ?? 0) + 1;
  return {
    scope: raidId ? "raid" : "night",
    list: bins.map((b) => ({ bin: b.id, road: b.label, count: count[b.cell_id] ?? 0 })),
  };
}
