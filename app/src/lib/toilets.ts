// 공중화장실 = 손 씻는 곳 — 서울시 공중화장실 위치정보(OA-22586, Open API mgisToiletPoi · 제공 시민건강국 감염병관리과).
// scripts/make-toilets.ts 가 위험 지수 구역 근처만 골라 public/data/toilets.geojson 으로 만든다(자주 안 바뀌어 파일로 둠 — 본선장 네트워크가 불안해도 동작).
// 쓰임: ① 줍기 → 수거함 → 손 씻기(수거함 인증 화면에서 밤에 연 가장 가까운 화장실) ② '화장실 공백 칸'(밤에 연 화장실이 멀리 있는 위험 칸) — 노상방뇨가
// 생기기 쉬운 곳, 상가 개방화장실 지정 같은 제안의 근거. 위험 지수 공식에는 넣지 않음(가중치 근거가 없어서 — docs/11).
import type { AreaKey, RiskFeature } from "@/lib/risk";
import { SRC } from "@/lib/sources";

/** 24h 상시 · late 자정 넘어서까지 · evening 22~24시 전에 닫음 · day 그보다 일찍 · station 지하철 운영 시간 · biz 가게 영업 시간 · unknown 적힌 게 없음 */
export type ToiletOpen = "24h" | "late" | "evening" | "day" | "station" | "biz" | "unknown";
export type ToiletProps = {
  id: string;
  name: string;
  area: AreaKey;
  kind: "공공" | "민간" | "";
  open: ToiletOpen;
  until: string | null; // 닫는 시각(예: "22:00", "익일 01:00")
  hours: string; // 개방 시간 원문
  addr: string;
};
export type ToiletFeature = { type: "Feature"; properties: ToiletProps; geometry: { type: "Point"; coordinates: [number, number] } };
export type ToiletCollection = {
  type: "FeatureCollection";
  meta: { source: string; fetched: string; total: number; kept: number };
  features: ToiletFeature[];
};

export const TOILET_SOURCE = `서울시 ${SRC.toilet}`; // 수집 기간 포함(lib/sources.ts)
/** 밤(21~02시)에 열려 있는 곳으로 치는 것 */
export const NIGHT_OPEN: ReadonlySet<ToiletOpen> = new Set(["24h", "late"]);
/** 화장실 공백 기준: 밤에 연 화장실까지 200m 넘으면(걸어서 3분 남짓 — 줍파민이 정한 기준, 법정 기준 아님) */
export const WASH_GAP_M = 200;

export const OPEN_LABEL: Record<ToiletOpen, string> = {
  "24h": "24시간",
  late: "자정 넘어서까지",
  evening: "밤 늦게 닫음",
  day: "낮에만",
  station: "지하철 운영 시간",
  biz: "가게 영업 시간",
  unknown: "개방 시간 모름",
};

/** "상시(24시간)|" · "정시(09:00~18:00)|" · "기타|05:00~익일01:00|" · "정시(영업시작~종료)|" → 밤 개방 구분 */
export function classifyHours(raw: string, name: string): { open: ToiletOpen; until: string | null; hours: string } {
  const hours = raw.replace(/\|/g, " ").replace(/\s+/g, " ").trim();
  if (/상시|24\s*시간/.test(hours)) return { open: "24h", until: null, hours };
  if (/영업\s*시작|영업\s*시간/.test(hours)) return { open: /역$/.test(name.trim()) ? "station" : "biz", until: null, hours };
  const m = hours.match(/(\d{1,2})\s*:\s*(\d{2})\s*~\s*(익일\s*)?(\d{1,2})\s*:\s*(\d{2})/);
  if (!m) return { open: "unknown", until: null, hours };
  const end = Number(m[4]);
  const endText = `${String(end).padStart(2, "0")}:${m[5]}`;
  if (m[3] || end <= 5) return { open: "late", until: `익일 ${endText}`, hours };
  if (end >= 24) return { open: "late", until: endText, hours };
  if (end >= 22) return { open: "evening", until: endText, hours };
  return { open: "day", until: endText, hours };
}

export function meters(lat1: number, lng1: number, lat2: number, lng2: number) {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(a));
}

/** 육각 칸 가운데 [경도, 위도] */
export function cellCenter(f: RiskFeature): [number, number] {
  const ring = f.geometry.coordinates[0].slice(0, -1);
  const s = ring.reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]);
  return [s[0] / ring.length, s[1] / ring.length];
}

/** [경도, 위도]에서 가장 가까운 (밤에 연) 화장실 */
export function nearestToilet(at: [number, number], toilets: ToiletFeature[], open: ReadonlySet<ToiletOpen> = NIGHT_OPEN) {
  let best: { f: ToiletFeature; dist: number } | null = null;
  for (const f of toilets) {
    if (!open.has(f.properties.open)) continue;
    const [x, y] = f.geometry.coordinates;
    const d = meters(at[1], at[0], y, x);
    if (!best || d < best.dist) best = { f, dist: Math.round(d) };
  }
  return best;
}

/** 화장실 공백 칸: 고른 칸들 중 밤에 연 화장실이 WASH_GAP_M 넘게 떨어진 칸(가장 가까운 거리와 함께) */
export function washGaps(cells: RiskFeature[], toilets: ToiletFeature[]) {
  return cells
    .map((c) => ({ cell: c, near: nearestToilet(cellCenter(c), toilets) }))
    .filter((x) => !x.near || x.near.dist > WASH_GAP_M);
}

/** 카카오맵 길찾기(도착지) 주소 */
export function walkUrl(f: ToiletFeature) {
  const [x, y] = f.geometry.coordinates;
  return `https://map.kakao.com/link/to/${encodeURIComponent(f.properties.name)},${y},${x}`;
}
