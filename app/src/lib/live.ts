// 서울 실시간 데이터 — 서울시 실시간 도시데이터(OA-21285: 지금 인파 + 12시간 예측) · 문화행사 정보(OA-15486: 근처 행사).
// /api/live(서버, live-server.ts)가 모아 준 모양과 화면 공통 도구. 인증키는 서버에서만 쓰고, 이 파일은 브라우저에서도 읽힌다.
import type { AreaKey } from "@/lib/risk";

export const CONGEST = ["여유", "보통", "약간 붐빔", "붐빔"] as const;
export type Congest = (typeof CONGEST)[number];

/** 한 시점 인구. at = "2026-11-29 21:00"(서울 시각, API 원문 그대로) */
export type LivePoint = { at: string; level: Congest; min: number; max: number };
/** 해산: 한 시간 사이 인구가 가장 크게 빠지는 구간 */
export type Dispersal = { from: string; to: string; drop: number };
export type LiveArea = {
  area: AreaKey;
  place: string; // 서울시 주요 121장소 이름
  code: string; // POI015 등
  now: LivePoint;
  msg: string; // 서울시가 붙인 혼잡 안내 문구
  young: number; // 지금 20·30대 비율(%)
  forecast: LivePoint[]; // 앞으로 12시간 예측
  dispersal: Dispersal | null;
};
export type LiveEvent = {
  title: string;
  place: string;
  kind: string; // 전시/미술, 축제-문화/예술 …
  period: string; // 2026-09-18~2026-11-29
  time: string; // 운영 시간 원문(정해진 칸이 없어 글 그대로)
  dist: number; // 구역 가운데에서 m
  night: boolean; // 18시 이후 시각이 적혀 있으면 밤 행사
  endsToday: boolean;
  url: string | null;
};
export type LiveData = {
  ok: boolean;
  fetchedAt: number;
  day: string; // 서울 기준 오늘 2026-11-29
  areas: Partial<Record<AreaKey, LiveArea>>;
  events: Partial<Record<AreaKey, LiveEvent[]>>;
  errors: string[];
};

/** 수거함 인증 때 쓴 혼잡도(인파 보너스) — 서울 API 가 안 되면 place·level·at 이 null, mult 1 */
export type Crowd = { place: string | null; level: Congest | null; mult: number; at: string | null };

/** 위험 지수 구역 ↔ 서울시 실시간 도시데이터 장소 */
export const LIVE_PLACE: Record<AreaKey, string> = { kondae: "건대입구역", ttukseom: "뚝섬한강공원" };
export const LIVE_SOURCE = "서울시 실시간 도시데이터(OA-21285)";
export const EVENT_SOURCE = "서울시 문화행사 정보(OA-15486)";

/** 혼잡도 색 — 여유 라임 · 보통 회색 · 약간 붐빔 연코랄 · 붐빔 코랄(docs/07 색표 안에서) */
export const CONGEST_COLOR: Record<Congest, string> = { 여유: "#D2F54A", 보통: "#B4BCCB", "약간 붐빔": "#FF8A66", 붐빔: "#FF6B45" };

/**
 * 인파 보너스: 수거함 인증 순간 그 구역 혼잡도로 기본 점수(계열 점수)에 곱한다 — 사람이 몰릴수록 쓰레기가 빨리 쌓이니
 * 지금 치우면 더 쳐준다(택시 할증처럼). 새 칸·세트·진화 보너스에는 곱하지 않음. 실제 계산은 서버(collect_pickups)
 */
export const CROWD_MULT: Record<Congest, number> = { 여유: 1, 보통: 1, "약간 붐빔": 1.5, 붐빔: 2 };
/** 혼잡도 기준 시각이 이보다 오래되면 보너스 없음(서울 API 가 멈춰 옛 값이 남은 경우) */
export const CROWD_MAX_AGE_MS = 40 * 60_000;

/** 기본 점수 × 배수(반올림) — 서버 SQL round(p × mult) 와 같게 */
export const crowdPoints = (base: number, mult: number) => Math.round(base * mult);

/** "2026-11-29 19:55"(서울 시각) → epoch ms */
export const seoulTime = (at: string) => Date.parse(`${at.replace(" ", "T")}:00+09:00`);

export function congestOf(s: string | undefined): Congest {
  return (CONGEST as readonly string[]).includes(s ?? "") ? (s as Congest) : "보통";
}

const mid = (p: LivePoint) => (p.min + p.max) / 2;
export const hhmm = (at: string) => at.slice(11, 16);
export const hourOf = (at: string) => Number(at.slice(11, 13));

/** 해산 시각: 지금 → 12시간 예측에서 한 시간 사이 인구가 가장 크게 빠지는 구간(도착 시각이 밤 19~03시인 것만) */
export function dispersalOf(now: LivePoint, forecast: LivePoint[]): Dispersal | null {
  const s = [now, ...forecast];
  let best: Dispersal | null = null;
  for (let i = 1; i < s.length; i++) {
    const h = hourOf(s[i].at);
    if (!(h >= 19 || h <= 3)) continue;
    const drop = mid(s[i - 1]) - mid(s[i]);
    if (drop > 0 && (!best || drop > best.drop)) best = { from: s[i - 1].at, to: s[i].at, drop };
  }
  return best;
}

/** 3.0~3.2만 명 / 2,000~2,500명 */
export function fmtPop(min: number, max: number) {
  if (max >= 10000) return `${(min / 10000).toFixed(1)}~${(max / 10000).toFixed(1)}만 명`;
  return `${min.toLocaleString("ko-KR")}~${max.toLocaleString("ko-KR")}명`;
}

/** 6천 / 1.2만 / 500 */
export function fmtCount(n: number) {
  if (n >= 10000) return `${(n / 10000).toFixed(1)}만`;
  if (n >= 1000) return `${Math.round(n / 1000)}천`;
  return `${Math.round(n / 100) * 100}`;
}

export function fmtDist(m: number) {
  return m >= 1000 ? `${(m / 1000).toFixed(1)}km` : `${m}m`;
}
