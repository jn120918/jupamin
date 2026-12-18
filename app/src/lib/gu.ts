// 구청 대시보드(/report/gu) — 기획안 4장 시나리오 C: 광진구 청소과가 월요일 아침 주말 칸별 수거량·잔존 쓰레기·민원을 보고
// 다음 주 청결기동대 동선과 임시 휴지통 위치를 정한다. 서버 집계(/api/admin/gu)와 화면이 함께 쓰는 정의·계산.
// 수거량 = 수거함 QR 인증까지 끝난 줍기(운영 DB 실기록). 위험·화장실·휴지통은 공공데이터 파일(risk.geojson · toilets.geojson · gu_context.json).
import { riskAt, type RiskFeature } from "@/lib/risk";
import { cellCenter, meters, nearestToilet, type ToiletFeature } from "@/lib/toilets";
import { periodOf as basePeriod, type Period, type Prev } from "@/lib/report";

/** 위험을 보는 시각: 금·토 22시(반딧불 맵 기본과 같음) */
export const GU_HOUR = 22;
/** 살필 칸 = 위험 0.3 이상(보통 이상), 위험 칸 = 0.6 이상(반딧불 맵과 같은 기준) */
export const WATCH = 0.3;
export const HIGH = 0.6;
/** 청결기동대 동선에 넣는 칸 수 */
export const ROUTE_N = 8;
/** 휴지통이 이보다 멀면 임시 휴지통 후보(위험 지수의 '휴지통 300m 밖 ×1.2'와 같은 기준) */
export const BIN_FAR_M = 300;
/** 화장실 안내 표지 후보: 위험 칸에서 밤에 연 화장실이 이 거리 안이면 '가까운데 모르는' 곳 */
export const WASH_NEAR_M = 150;

export type GuPeriodKey = "weekend" | "night" | "month" | "all";
export const GU_PERIODS: { k: GuPeriodKey; label: string }[] = [
  { k: "weekend", label: "주말" },
  { k: "night", label: "오늘 밤" },
  { k: "month", label: "이번 달" },
  { k: "all", label: "전체" },
];

const KST = 9 * 3600_000;
const DAY = 86_400_000;

/** 기간: 주말(가장 최근 금요일 18시 ~ 일요일 06시, 진행 중이면 지금까지) · 오늘 밤 · 이번 달 · 전체 */
export function guPeriod(key: string, now: Date): Period | null {
  if (key !== "weekend") return key === "night" || key === "month" || key === "all" ? basePeriod(key, now) : null;
  const k = new Date(now.getTime() + KST);
  const back = (k.getUTCDay() - 5 + 7) % 7; // 금요일까지 며칠 전
  let from = Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() - back, 18) - KST;
  if (from > now.getTime()) from -= 7 * DAY; // 금요일 18시 전이면 지난주
  const end = from + 36 * 3600_000; // 일요일 06시
  const live = now.getTime() < end;
  const f = new Date(from + KST);
  const e = new Date(end - DAY + KST); // 토요일 날짜(밤 둘: 금·토)
  return {
    key,
    label: `${live ? "이번 주말(진행 중)" : "지난 주말"} · ${f.getUTCMonth() + 1}월 ${f.getUTCDate()}~${e.getUTCDate()}일 밤`,
    from: new Date(from).toISOString(),
    to: new Date(live ? now.getTime() : end).toISOString(),
  };
}

export type GuCell = { id: string; road: string | null; area: string; count: number };
export type GuItem = { id: string; name: string; count: number; grams: number; recycled: boolean };
export type GuData = {
  now: number;
  period: Period;
  totals: {
    collected: number; grams: number; recycledGrams: number; users: number; crews: number; teams: number; boosted: number; raids: number; pending: number;
    coupons: number; couponWon: number; // 이 기간 골목 가게에서 쓴 쿠폰(건대 골목) · 가게로 간 금액
  };
  cells: GuCell[]; // 칸별 수거량 — 많은 순
  hours: number[]; // 24칸, 주운 시각(한국 시각)
  items: GuItem[]; // 많은 순
  prev: (Prev & { collected: number; grams: number; users: number; teams: number; coupons: number; cells: { id: string; area: string; count: number }[] }) | null; // 비교 기간(전체면 없음)
  last: string | null;
};
export type GuContext = {
  bins: { id: string; lng: number; lat: number }[];
  binsSource: string;
  cleanComplaints: { ym: string; n: number }[];
  cleanSource: string;
};

export type RouteStop = { cell: RiskFeature; step: number; risk: number; legM: number };
export type BinCand = { cell: RiskFeature; binM: number; risk: number; count: number };
export type WashHint = { cell: RiskFeature; toilet: ToiletFeature; dist: number };

/** 구청 추천 — 살필 칸 · 잔존(이 기간 아무도 안 치운 살필 칸) · 청결기동대 동선 · 임시 휴지통 후보 · 화장실 안내 표지 후보 */
export function guPlan(cells: RiskFeature[], counts: Map<string, number>, toilets: ToiletFeature[], bins: { lng: number; lat: number }[]) {
  const r = (c: RiskFeature) => riskAt(c, GU_HOUR);
  const watch = cells.filter((c) => r(c) >= WATCH).sort((a, b) => r(b) - r(a));
  const high = watch.filter((c) => r(c) >= HIGH);
  const remain = watch.filter((c) => !counts.get(c.properties.id));

  // 동선: 남은 칸 중 위험 상위 ROUTE_N 을 고르고, 가장 위험한 칸에서 출발해 가까운 칸으로 이어 간다
  const left = remain.slice(0, ROUTE_N);
  const route: RouteStop[] = [];
  let at: RiskFeature | undefined = left.shift();
  while (at) {
    const prev = route[route.length - 1];
    route.push({ cell: at, step: route.length + 1, risk: r(at), legM: prev ? Math.round(dist(prev.cell, at)) : 0 });
    const here: RiskFeature = at;
    left.sort((a, b) => dist(here, a) - dist(here, b));
    at = left.shift();
  }
  const routeM = route.reduce((s, x) => s + x.legM, 0);

  // 임시 휴지통 후보: 휴지통이 BIN_FAR_M 넘게 먼 칸 중 '위험 + 실제 수거' 점수 순, 골목마다 하나, 3곳
  const maxN = Math.max(1, ...cells.map((c) => counts.get(c.properties.id) ?? 0));
  const binOf = (c: RiskFeature) => {
    const [x, y] = cellCenter(c);
    return bins.length ? Math.min(...bins.map((b) => meters(y, x, b.lat, b.lng))) : Infinity;
  };
  const seenRoad = new Set<string>();
  const binCands: BinCand[] = cells
    .map((c) => ({ cell: c, binM: Math.round(binOf(c)), risk: r(c), count: counts.get(c.properties.id) ?? 0 }))
    .filter((x) => x.binM > BIN_FAR_M && (x.risk >= WATCH || x.count > 0))
    .sort((a, b) => b.risk + (0.5 * b.count) / maxN - (a.risk + (0.5 * a.count) / maxN))
    .filter((x) => {
      const road = x.cell.properties.road ?? x.cell.properties.id;
      if (seenRoad.has(road)) return false;
      seenRoad.add(road);
      return true;
    })
    .slice(0, 3);

  // 화장실 안내: 위험 칸에서 밤에 연 화장실이 WASH_NEAR_M 안 — 같은 화장실은 한 번만
  const seenToilet = new Set<string>();
  const wash: WashHint[] = [];
  for (const c of high) {
    const n = nearestToilet(cellCenter(c), toilets);
    if (!n || n.dist > WASH_NEAR_M || seenToilet.has(n.f.properties.id)) continue;
    seenToilet.add(n.f.properties.id);
    wash.push({ cell: c, toilet: n.f, dist: n.dist });
  }
  const highNear = high.filter((c) => {
    const n = nearestToilet(cellCenter(c), toilets);
    return n && n.dist <= WASH_NEAR_M;
  }).length;

  return { watch, high, remain, route, routeM, binCands, wash, highNear };
}

function dist(a: RiskFeature, b: RiskFeature) {
  const [ax, ay] = cellCenter(a);
  const [bx, by] = cellCenter(b);
  return meters(ay, ax, by, bx);
}
