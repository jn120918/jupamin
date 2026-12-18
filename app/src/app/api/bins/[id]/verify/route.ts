// 수거함 QR 인증 — 서명 검증 → 최근 2시간 '대기' 줍기를 모두 수집 완료·포인트(Supabase collect_pickups, 원자적)
// 점수 = 계열 점수 + 도감 새 칸 +20 + 계열을 다 모으면 +50 + 같은 품목 EVOLVE_AT 번째면 줍깨비 진화 +30 — 규칙은 catalog.ts(scoreRules) 하나에서 넘긴다
// 어뷰징 대책: 보상 시간(밤 21~03시·레이드·행사 시간) · 하룻밤 상한 · 칸 몫 — 막히면 점수만 0, 기록은 남음(rules.ts, 이유는 gate)
// 인파 보너스: 지금 그 구역 혼잡도(서울시 실시간 도시데이터)로 계열 점수 ×1.5·×2(live.ts CROWD_MULT) — 배수는 여기(서버)서만 정해 넘긴다
// 체험 수거함(id = "try"): 시연 주소로만 들어와 QR 카드가 없는 사람(본선 1차 투표 심사위원 등)도 끝까지 해 보게, 운영자가 행사 보상 시간을
//   열어 두었거나 레이드 중일 때만 QR 없이 넣어 준다. 넣는 곳은 골목 수거함 4곳 중 지금 덜 치운 곳. 평소 밤에는 닫혀 있어 QR 인증이 그대로 지켜진다.
import { nightStart } from "@/lib/alleys";
import { verifyBinToken } from "@/lib/bin-token";
import { hopaeLabel, type Bounty } from "@/lib/bounty";
import { houseOf } from "@/lib/partners";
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

  const trial = id === TRIAL;
  let bin: { id: string; label: string; cell_id: string } | null = null;
  if (trial) {
    if (!(await trialOpen(db))) return json({ code: "try_closed", message: "체험 수거함은 행사 중에만 열려요. 골목 수거함의 QR을 찍어 주세요" }, 403);
    bin = await trialBin(db, user.id, body?.retry === true).catch((e) => {
      console.error("trialBin", e);
      return null;
    });
    if (!bin) return json({ code: "db_error", message: "인증하지 못했어요" }, 500);
  } else {
    const { data } = await db.from("bins").select("id, label, cell_id, secret").eq("id", id).maybeSingle();
    if (!data || !verifyBinToken(data.secret, data.id, body?.t)) {
      return json({ code: "bad_qr", message: "수거함 QR이 맞지 않아요" }, 403);
    }
    bin = data;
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
  // 본가 방: 점수를 받은 줍기 중 본가가 사례금을 건 것에 사례금(DB apply_bounties — 예산 잠금·한 번만). 실패해도 점수는 그대로
  const bounties = await homecoming(db, user.id, rows, trial).catch((e) => {
    console.error("apply_bounties", e);
    return {} as Record<string, Bounty>;
  });
  const items = rows.map((r) => {
    const it = CATALOG_BY_ID[r.item] ?? CATALOG_BY_ID.other;
    const k = KKAEBI[it.id];
    const crowdExtra = r.gate ? 0 : Math.max(0, r.points - r.bonus - it.points); // 인파 보너스로 더해진 몫
    return {
      id: it.id, name: it.name, rarity: it.rarity, icon: it.icon, points: r.points, bonus: r.bonus, crowdExtra, newItem: r.new_item, setDone: r.set_done,
      gate: r.gate ?? null, evolved: !!r.evolved, kkaebi: k ? { name: k.name, evo: k.evo } : null, bounty: bounties[r.pickup_id] ?? null,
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
    points: rows.reduce((s, r) => s + r.points + (bounties[r.pickup_id]?.points ?? 0), 0),
    cellId: rows[0].cell_id,
    road: rows[0].road ?? bin.label,
    bin: { id: bin.id, label: bin.label },
    trial, // 체험 수거함으로 넣음(QR 없이)
    alleys,
    crowd,
    cell: last.cell_target ? { n: last.cell_n, target: last.cell_target } : undefined, // 이 칸 오늘 밤 점수 준 수 · 몫
  });
}

/** 체험 수거함이 지금 열려 있나(QR 찍기 화면이 단추를 보일지 묻는다) — 열린 동안만 { open: true } */
export async function GET(_req: Request, ctx: RouteContext<"/api/bins/[id]/verify">) {
  const { id } = await ctx.params;
  if (id !== TRIAL) return json({ code: "not_found", message: "없는 수거함이에요" }, 404);
  const open = await trialOpen(supabaseAdmin()).catch(() => false);
  return Response.json({ open }, { headers: { "cache-control": "no-store" } });
}

const TRIAL = "try";

/** 운영자가 연 행사 보상 시간(1·2·4·24시간 단추) 안이거나 레이드 중 — 평소 밤(21~03시)만으로는 열리지 않는다 */
async function trialOpen(db: ReturnType<typeof supabaseAdmin>) {
  const now = new Date().toISOString();
  const [rule, raid] = await Promise.all([
    db.from("play_rules").select("open_until").eq("id", 1).maybeSingle(),
    db.from("raids").select("id").eq("status", "live").lte("starts_at", now).gt("ends_at", now).limit(1),
  ]);
  if (rule.error || raid.error) throw rule.error ?? raid.error;
  const until = rule.data?.open_until ? Date.parse(rule.data.open_until) : 0;
  return until > Date.now() || (raid.data?.length ?? 0) > 0;
}

/** 체험으로 넣을 수거함: 지금(레이드면 그 레이드, 아니면 오늘 밤) 가장 덜 치운 골목 — 같으면 아무거나. 골목 사진이 고루 밝아진다.
 *  다시 보내기(retry)면 방금(3분 안) 넣은 수거함을 그대로 써서 lastBatch 가 그 결과를 찾게 한다 */
async function trialBin(db: ReturnType<typeof supabaseAdmin>, userId: string, retry: boolean) {
  let pick: string | undefined;
  if (retry) {
    const { data } = await db.from("pickups").select("bin_id").eq("user_id", userId).eq("status", "collected")
      .gte("collected_at", new Date(Date.now() - 3 * 60_000).toISOString()).order("collected_at", { ascending: false }).limit(1);
    pick = data?.[0]?.bin_id ?? undefined;
  }
  if (!pick) {
    const { list } = await alleyStates(db);
    const least = Math.min(...list.map((a) => a.count));
    const open = list.filter((a) => a.count === least);
    pick = open[Math.floor(Math.random() * open.length)]?.bin;
  }
  if (!pick) return null;
  const { data, error } = await db.from("bins").select("id, label, cell_id").eq("id", pick).maybeSingle();
  if (error) throw error;
  return data;
}

/** 칸 번호 앞 글자로 구역: K = 건대맛의거리, T = 뚝섬(본선장 칸 등은 실시간 장소가 없어 보너스 없음) */
function areaOfCell(cell: string | null): AreaKey | null {
  return cell?.startsWith("K") ? "kondae" : cell?.startsWith("T") ? "ttukseom" : null;
}

/** 본가로 귀가: 이번에 넣은 줍기에 사례금을 붙이고(새로 붙은 것), 다시 보내기면 이미 붙은 것을 읽어 온다. pickup_id → 사례금 */
async function homecoming(db: ReturnType<typeof supabaseAdmin>, userId: string, rows: Collected[], trial: boolean): Promise<Record<string, Bounty>> {
  const ids = rows.map((r) => r.pickup_id);
  // 체험 수거함(QR 없이): 호패와 사례금은 보여 주되 기업 궤짝(후원 예산)에서 빼지 않는다(via 'try')
  const { error } = await db.rpc("apply_bounties", { p_user: userId, p_ids: ids, p_via: trial ? "try" : "qr" });
  if (error) throw error;
  const { data, error: e2 } = await db.from("pickups").select("id, brand, bounty, bounty_campaign").in("id", ids).gt("bounty", 0);
  if (e2) throw e2;
  if (!data?.length) return {};
  const camps = [...new Set(data.map((p) => p.bounty_campaign as string))];
  const { data: cs, error: e3 } = await db.from("bounty_campaigns").select("id, partner_id, hopae, hopae_brand").in("id", camps);
  if (e3) throw e3;
  const out: Record<string, Bounty> = {};
  for (const p of data) {
    const c = cs?.find((x) => x.id === p.bounty_campaign);
    if (!c) continue;
    out[p.id] = { campaignId: c.id, partnerId: c.partner_id, house: houseOf(c.partner_id), hopae: hopaeLabel({ partnerId: c.partner_id, hopaeBrand: c.hopae_brand }, p.brand), points: p.bounty };
  }
  return out;
}

type Collected = {
  pickup_id: string; item: string; points: number; bonus: number; new_item: boolean; set_done: string | null; evolved?: boolean; cell_id: string; road: string | null;
  gate: Gate | null; cell_n: number; cell_target: number;
};

async function lastBatch(db: ReturnType<typeof supabaseAdmin>, userId: string, binId: string, cellId: string): Promise<Collected[]> {
  const { data } = await db.from("pickups").select("id, item, points, bounty, bonus, new_item, set_done, evolved, gate, cell_id, collected_at")
    .eq("user_id", userId).eq("bin_id", binId).eq("status", "collected")
    .gte("collected_at", new Date(Date.now() - 3 * 60_000).toISOString()).order("collected_at", { ascending: false }).order("created_at").limit(60);
  const at = data?.[0]?.collected_at;
  return (data ?? []).filter((r) => r.collected_at === at)
    .map((r) => ({ ...r, points: r.points - (r.bounty ?? 0), pickup_id: r.id, bonus: r.bonus ?? 0, cell_id: r.cell_id ?? cellId, road: null, cell_n: 0, cell_target: 0 }) as Collected);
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
