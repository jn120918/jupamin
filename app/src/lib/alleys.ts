// 골목 사진(AI 연출) — 시연 수거함 골목 4곳. 지저분한 흑백 사진이 정화되면 색을 되찾은 깨끗한 사진으로 바뀐다.
// 사진: public/alleys/{b01..b04}-{gray,dirty,clean}[-s].webp (scripts/make-alleys.ts). 실제 골목 사진이 아니므로 화면에 '연출 이미지'를 붙인다.
// 정화 기준: 그 골목 수거함 칸에 수집 완료 1건 이상 — 레이드 중이면 그 레이드 안에서, 아니면 오늘 밤(06시 기준).
export const ALLEYS = [
  { bin: "B01", road: "동일로22길" },
  { bin: "B02", road: "아차산로33길" },
  { bin: "B03", road: "능동로19길" },
  { bin: "B04", road: "능동로13길" },
] as const;

export type AlleyState = { bin: string; road: string; count: number };

/** small: 400px(작은 칸) · 기본 1280px */
export const alleySrc = (bin: string, kind: "gray" | "dirty" | "clean", small = false) => `/alleys/${bin.toLowerCase()}-${kind}${small ? "-s" : ""}.webp`;
export const hasAlley = (bin: string | null | undefined) => !!bin && ALLEYS.some((a) => a.bin === bin);
export const alleyByRoad = (road: string | null | undefined) => ALLEYS.find((a) => a.road === road) ?? null;

/** '오늘 밤'의 시작(서울 06:00). 새벽 2시면 전날 06:00 부터. */
export function nightStart(now = Date.now()) {
  const KST = 9 * 3600_000;
  const d = new Date(now + KST);
  let start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 6) - KST;
  if (now < start) start -= 86_400_000;
  return new Date(start).toISOString();
}
