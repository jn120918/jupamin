// 수거함 QR 인증 — 서명 검증 → 최근 2시간 '대기' 줍기를 모두 수집 완료·포인트(Supabase collect_pickups, 원자적)
// 점수 = 계열 점수 + 도감 새 칸 +20 + 계열을 다 모으면 +50 + 같은 품목 EVOLVE_AT 번째면 줍깨비 진화 +30 — 규칙은 catalog.ts(scoreRules) 하나에서 넘긴다
// 인파 보너스: 지금 그 구역 혼잡도(서울시 실시간 도시데이터)로 계열 점수 ×1.5·×2(live.ts CROWD_MULT) — 배수는 여기(서버)서만 정해 넘긴다
import { nightStart } from "@/lib/alleys";
import { verifyBinToken } from "@/lib/bin-token";
import { CATALOG_BY_ID, GROUP_BY_ID, groupItems, scoreRules } from "@/lib/catalog";
import { KKAEBI } from "@/lib/kkaebi";
import { crowdNow } from "@/lib/live-server";
import type { AreaKey } from "@/lib/risk";
import { json, supabaseAdmin, userFromRequest } from "@/lib/supabase/server";

export async function POST(req: Request, ctx: RouteContext<"/api/bins/[id]/verify">) {
  const user = await userFromRequest(req);
  if (!user) return json({ code: "unauthorized", message: "로그인이 필요해요" }, 401);
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as { t?: string } | null;
  const db = supabaseAdmin();
  const crowdK = crowdNow("kondae"); // 시연 수거함은 모두 건대 칸 — 서울 API 를 미리 출발(최대 2.5초)

  const { data: bin } = await db.from("bins").select("id, label, cell_id, secret").eq("id", id).maybeSingle();
  if (!bin || !verifyBinToken(bin.secret, bin.id, body?.t)) {
    return json({ code: "bad_qr", message: "수거함 QR 이 맞지 않아요" }, 403);
  }

  const area = areaOfCell(bin.cell_id);
  const crowd = area === "kondae" ? await crowdK : await crowdNow(area);
  const p_rules = { ...scoreRules(), crowdMult: crowd.mult, crowdLevel: crowd.level ?? "" };
  const { data, error } = await db.rpc("collect_pickups", { p_user: user.id, p_bin: bin.id, p_rules });
  if (error) {
    console.error("collect_pickups", error);
    return json({ code: "db_error", message: "인증하지 못했어요" }, 500);
  }
  const rows = (Array.isArray(data) ? data : []) as Collected[];
  if (!rows.length) {
    return json({ code: "no_pending", message: "인증할 줍기가 없어요. 먼저 쓰레기를 찍어 주세요", bin: { id: bin.id, label: bin.label } }, 409);
  }
  const items = rows.map((r) => {
    const it = CATALOG_BY_ID[r.item] ?? CATALOG_BY_ID.other;
    const k = KKAEBI[it.id];
    const crowdExtra = Math.max(0, r.points - r.bonus - it.points); // 인파 보너스로 더해진 몫
    return {
      id: it.id, name: it.name, rarity: it.rarity, icon: it.icon, points: r.points, bonus: r.bonus, crowdExtra, newItem: r.new_item, setDone: r.set_done,
      evolved: !!r.evolved, kkaebi: k ? { name: k.name, evo: k.evo } : null,
    };
  });
  const sets = rows
    .filter((r) => r.set_done)
    .map((r) => ({ id: r.set_done!, name: GROUP_BY_ID[r.set_done!]?.name ?? r.set_done!, size: groupItems(r.set_done!).length }));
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
  });
}

/** 칸 번호 앞 글자로 구역: K = 건대맛의거리, T = 뚝섬(본선장 칸 등은 실시간 장소가 없어 보너스 없음) */
function areaOfCell(cell: string | null): AreaKey | null {
  return cell?.startsWith("K") ? "kondae" : cell?.startsWith("T") ? "ttukseom" : null;
}

type Collected = {
  pickup_id: string; item: string; points: number; bonus: number; new_item: boolean; set_done: string | null; evolved?: boolean; cell_id: string; road: string | null;
};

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
