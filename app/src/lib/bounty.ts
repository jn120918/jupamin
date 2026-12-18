// 본가 방(브랜드 사례금, docs/22) — 화면이 함께 쓰는 것. 줍깨비는 버려진 물건에서 태어나니 깨비마다 본가(만든 회사)가 있고,
// 본가가 "길 잃은 우리 집 깨비를 데려와 주시오" 하고 사례금을 건다. AI 가 읽은 브랜드 = 깨비가 찬 호패, 수거함 봉인 = 본가로 귀가.
// 청년 화면은 본가·호패·사례금, 기업 화면은 '자사 쓰레기 회수 후원'. 캠페인(본가 방)은 DB bounty_campaigns, 목록은 /api/bounty.
import { OTHER_BRAND, PARTNERS, displayBrand, houseOf, type Partner } from "./partners";

/** 한 줍기에 붙은(붙을) 사례금. hopae = 호패에 쓸 이름(읽은 브랜드, 담배는 회사 이름), house = 본가 이름 */
export type Bounty = { campaignId: string; partnerId: string; house: string; hopae: string; points: number; blurry?: boolean; copy?: boolean }; // copy: 화면·인쇄물 사진(사례금 없음)

/** 지금 열린 본가 방 하나. left = 남은 궤짝(0~1), items = 대상 품목 = 본가 족보 칸 */
export type BountyCampaign = {
  id: string; partnerId: string; house: string; hopaeBrand: boolean; items: string[]; points: number; left: number; line: string | null; endsAt: string;
};

export const partnerOf = (id: string): Partner | undefined => PARTNERS.find((p) => p.id === id);

/** 호패에 쓸 이름: 읽은 브랜드의 가상 이름(5자 이하, 띄어쓰기 없음)이 아니면 본가 이름(가상). 담배 본가는 늘 회사 이름만(후원자 명칭 외 제품광고 금지, docs/22 11장) */
export const hopaeLabel = (c: { partnerId: string; hopaeBrand: boolean }, brand: string | null) => {
  const b = displayBrand(brand);
  return c.hopaeBrand && b && b !== OTHER_BRAND && b.length <= 5 && !/\s/.test(b) ? b : houseOf(c.partnerId);
};

/** 술·담배 본가: 목록 맨 뒤, 빨간 점·띠로 알리지 않고, 담배는 족보에도 넣지 않는다(밤에 청년에게 먼저 띄우지 않게) */
const quietRank = (partnerId: string) => {
  const s = partnerOf(partnerId)?.sector ?? "";
  return s.includes("담배") ? 2 : s === "주류" ? 1 : 0;
};
export const isQuietHouse = (c: { partnerId: string }) => quietRank(c.partnerId) > 0;

/** 새 본가 방 알림(DB 없이 이 휴대폰에만): 열어 본 방 id 를 담아 두고, 없는 id 가 새 방 */
export const SEEN_KEY = "jupamin.seenHouses";
export const SEEN_EVENT = "jupamin:houses-seen";
export const BOARD_EVENT = "jupamin:house-board"; // 본가 방 창 열기(종 · 지도 띠 · 지도 칸 창의 참여 기업 단추)
export const seenHouses = (raw: string | null) => new Set<string>((raw ?? "").split(",").filter(Boolean));
export function markHousesSeen(ids: string[]) {
  try {
    const all = seenHouses(localStorage.getItem(SEEN_KEY));
    ids.forEach((id) => all.add(id));
    localStorage.setItem(SEEN_KEY, [...all].join(","));
  } catch {}
  dispatchEvent(new Event(SEEN_EVENT));
}

let cache: { at: number; p: Promise<BountyCampaign[]> } | null = null;
/** 열린 본가 방 목록(화면용, 1분 동안 다시 쓰기). 못 읽으면 빈 목록 — 본가 방이 없어도 나머지 화면은 그대로 */
export function loadCampaigns(): Promise<BountyCampaign[]> {
  if (cache && Date.now() - cache.at < 60_000) return cache.p;
  const p = fetch("/api/bounty")
    .then((r) => (r.ok ? r.json() : { campaigns: [] }))
    .then((d: { campaigns?: BountyCampaign[] }) => (d.campaigns ?? []).sort((a, b) => quietRank(a.partnerId) - quietRank(b.partnerId)))
    .catch(() => {
      cache = null;
      return [] as BountyCampaign[];
    });
  cache = { at: Date.now(), p };
  return p;
}
