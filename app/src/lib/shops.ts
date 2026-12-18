// 골목 리턴 루프 — 모은 포인트로 받는 달빛야장 골목 가게 쿠폰(기획안 해법 ③ · P4 달빛상품권 민간 재원 매칭).
// 가게는 시연용 가상 가게: 이름만 지어냈고(서울 음식점 인허가 상호 135,246개와 겹치지 않음 — pipeline/build_shops.py),
// 골목·업종·위치는 실제 일반음식점 인허가(OA-23056, 2026.11.24 영업 중)에서 수거함 칸 가까운 가게를 골랐다.
// 혜택은 술 대신 안주·할인(미성년 참여 고려). 쿠폰 값(won)은 후원 브랜드 퀘스트 예산에서 가게로 정산하는 금액.

import { byId } from "@/lib/by-id";
import { meters } from "@/lib/toilets";
export type Offer = { id: string; label: string; cost: number; won: number };
export type Shop = { id: string; name: string; road: string; kind: string; lng: number; lat: number; cell: string; offers: Offer[] };

/** 혜택 두 단계(모든 가게 같음): 할인 → 메뉴 한 접시 */
export const COST = { discount: 50, treat: 150 } as const;
const discount: Offer = { id: "d1000", label: "1,000원 할인", cost: COST.discount, won: 1000 };
const treat = (label: string): Offer => ({ id: "treat", label, cost: COST.treat, won: 3000 });

export const SHOPS: Shop[] = [
  { id: "S01", name: "반딧불 포차", road: "동일로22길", kind: "소주방", lng: 127.068099, lat: 37.541688, cell: "K99_78", offers: [discount, treat("콘치즈 한 접시")] },
  { id: "S02", name: "도깨비 이자카야", road: "동일로22길", kind: "일식", lng: 127.067927, lat: 37.541619, cell: "K99_78", offers: [discount, treat("가라아게 반 접시")] },
  { id: "S03", name: "골목끝 호프", road: "아차산로33길", kind: "호프", lng: 127.070774, lat: 37.541711, cell: "K103_76", offers: [discount, treat("감자튀김 한 접시")] },
  { id: "S04", name: "새벽두시 국밥", road: "아차산로33길", kind: "음식점", lng: 127.070603, lat: 37.541722, cell: "K103_76", offers: [discount, treat("공깃밥·계란후라이")] },
  { id: "S05", name: "달마중 호프", road: "능동로19길", kind: "호프", lng: 127.071816, lat: 37.547439, cell: "K105_84", offers: [discount, treat("노가리 한 접시")] },
  { id: "S06", name: "별밤 꼬치", road: "능동로19길", kind: "한식", lng: 127.071816, lat: 37.547439, cell: "K105_84", offers: [discount, treat("꼬치 두 개")] },
  { id: "S07", name: "야장연구소", road: "능동로13길", kind: "소주방", lng: 127.069217, lat: 37.544865, cell: "K101_82", offers: [discount, treat("어묵탕 한 그릇")] },
  { id: "S08", name: "한잔골목 치킨", road: "능동로13길", kind: "치킨", lng: 127.069356, lat: 37.544742, cell: "K101_82", offers: [discount, treat("치즈볼 세 개")] },
];
export const SHOP_BY_ID = byId(Object.fromEntries(SHOPS.map((s) => [s.id, s]))) as Record<string, Shop>;
export const SHOP_ROADS = [...new Set(SHOPS.map((s) => s.road))];

/** 대표 메뉴 사진(scripts/make-shops.ts — 시연용 가상 가게라 생성 이미지) */
export const shopPhoto = (id: string) => `/shops/${id}.webp`;
export const shopThumb = (id: string) => `/shops/${id}-s.webp`;
/** 카카오맵 길찾기(도착지) 주소 */
export const shopWalkUrl = (s: Shop) => `https://map.kakao.com/link/to/${encodeURIComponent(s.name)},${s.lat},${s.lng}`;
// 수거함 칸의 가운데(risk.geojson 에서 잰 값 — 지도 파일을 다 받지 않고 거리만 재려고)
const CELL_AT = byId({
  K99_78: [127.068, 37.541739],
  K103_76: [127.070716, 37.541737],
  K105_84: [127.072079, 37.547355],
  K101_82: [127.069361, 37.544859],
}) as Record<string, [number, number] | undefined>;
/** 시연 수거함 4곳(pipeline/db.py DEMO_BINS — 골목마다 가장 지저분한 칸). 줍기는 넣은 수거함의 칸에 기록된다 */
export const BINS = [
  { id: "B01", cell: "K99_78", road: "동일로22길" },
  { id: "B02", cell: "K103_76", road: "아차산로33길" },
  { id: "B03", cell: "K105_84", road: "능동로19길" },
  { id: "B04", cell: "K101_82", road: "능동로13길" },
] as const;
export type DemoBin = (typeof BINS)[number];
/** [경도, 위도]에서 걷는 분(어림): 곧은 거리 × 1.3 ÷ 분당 67m */
export const walkMinAt = (at: [number, number], lat: number, lng: number) => Math.max(1, Math.round((meters(at[1], at[0], lat, lng) * 1.3) / 67));
/** [경도, 위도]에서 가장 가까운 시연 수거함과 걷는 분 */
export function nearestBin(at: [number, number]): { bin: DemoBin; min: number } {
  const all = BINS.map((bin) => {
    const c = CELL_AT[bin.cell]!;
    return { bin, min: walkMinAt(at, c[1], c[0]) };
  });
  return all.reduce((a, b) => (b.min < a.min ? b : a));
}
/** 수거함 칸에서 가게까지 걷는 분(어림): 곧은 거리 × 1.3(골목을 도는 만큼) ÷ 분당 67m. 모르는 칸이면 null */
export function walkMin(cell: string | undefined, s: Shop): number | null {
  const at = cell ? CELL_AT[cell] : undefined;
  return at ? Math.max(1, Math.round((meters(at[1], at[0], s.lat, s.lng) * 1.3) / 67)) : null;
}

export type Coupon = {
  id: string;
  shop_id: string;
  offer: string;
  cost: number;
  value_won: number;
  code: string;
  status: "active" | "used";
  created_at: string;
  used_at: string | null;
  request_id?: string | null; // 받을 때 보낸 요청 번호(같은 번호는 한 장만)
};
/** cells: 내가 치운 칸(최근 것 먼저) */
export type Wallet = { earned: number; spent: number; balance: number; coupons: Coupon[]; cells: string[] };
export type ShopStats = {
  shop: string;
  month: { guests: number; used: number; won: number }; // 이번 달(한국 시각 1일부터): 쿠폰 손님 수 · 사용 장수 · 정산 예정 금액
  waiting: number; // 받았지만 아직 안 쓴 쿠폰
  recent: { offer: string; value_won: number; used_at: string }[];
};

export const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
