// 골목 사진(AI 연출) — 건대맛의거리 밤 골목 '한 장'. 시연 수거함 골목 4곳을 치울수록 같은 사진이 한 단계씩 밝아지고 쓰레기가 줄어든다.
//   0 흑백·쓰레기 가득 → 1 살짝 색 · 조금 줄어듦 → 2 반쯤 색 · 절반 → 3 거의 컬러 · 몇 개만 → 4 원래 색 · 깨끗(정화 완료)
// 사진: public/alleys/street-{0..4}[-s].webp (scripts/make-alleys.ts). 실제 골목 사진이 아니므로 화면에 '연출 이미지'를 붙인다.
// 정화 기준: 골목(수거함 칸)에 수집 완료 1건 이상 — 레이드 중이면 그 레이드 안에서, 아니면 오늘 밤(06시 기준).
export const ALLEY_BINS = ["B01", "B02", "B03", "B04"];
export const LEVELS = 4;

export type AlleyState = { bin: string; road: string; count: number };

/** small: 480px(작은 칸) · 기본 1280px */
export const alleySrc = (level: number, small = false) => `/alleys/street-${level}${small ? "-s" : ""}.webp`;
export const hasAlley = (bin: string | null | undefined) => !!bin && ALLEY_BINS.includes(bin);
/** 정화한 골목 수 → 사진 단계(0~4). 골목이 4곳이 아니어도 비율로 맞춘다 */
export const alleyLevel = (clean: number, total: number) => (total > 0 ? Math.max(0, Math.min(LEVELS, Math.round((clean / total) * LEVELS))) : 0);

/** '오늘 밤'의 시작(서울 06:00). 새벽 2시면 전날 06:00 부터. */
export function nightStart(now = Date.now()) {
  const KST = 9 * 3600_000;
  const d = new Date(now + KST);
  let start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 6) - KST;
  if (now < start) start -= 86_400_000;
  return new Date(start).toISOString();
}
