// 본가 방(브랜드 사례금, docs/22) — 화면이 함께 쓰는 것. 줍깨비는 버려진 물건에서 태어나니 깨비마다 본가(만든 회사)가 있고,
// 본가가 "길 잃은 우리 집 깨비를 데려와 주시오" 하고 사례금을 건다. AI 가 읽은 브랜드 = 깨비가 찬 호패, 수거함 봉인 = 본가로 귀가.
// 청년 화면은 본가·호패·사례금, 기업 화면은 '자사 쓰레기 회수 후원'. 캠페인(본가 방)은 DB bounty_campaigns, 목록은 /api/bounty.
import { PARTNERS, type Partner } from "./partners";

/** 한 줍기에 붙은(붙을) 사례금. hopae = 호패에 쓸 이름(읽은 브랜드, 담배는 회사 이름), house = 본가 이름 */
export type Bounty = { campaignId: string; partnerId: string; house: string; hopae: string; points: number; blurry?: boolean };

/** 지금 열린 본가 방 하나. left = 남은 궤짝(0~1), items = 대상 품목 = 본가 족보 칸 */
export type BountyCampaign = {
  id: string; partnerId: string; house: string; hopaeBrand: boolean; items: string[]; points: number; left: number; line: string | null; endsAt: string;
};

export const partnerOf = (id: string): Partner | undefined => PARTNERS.find((p) => p.id === id);

/** 호패에 쓸 이름: 담배 본가는 회사 이름만(행사 후원 때 후원자 명칭 외 제품광고 금지, docs/22 11장) */
export const hopaeLabel = (c: { house: string; hopaeBrand: boolean }, brand: string | null) => (c.hopaeBrand && brand ? brand : c.house);

let cache: { at: number; p: Promise<BountyCampaign[]> } | null = null;
/** 열린 본가 방 목록(화면용, 1분 동안 다시 쓰기). 못 읽으면 빈 목록 — 본가 방이 없어도 나머지 화면은 그대로 */
export function loadCampaigns(): Promise<BountyCampaign[]> {
  if (cache && Date.now() - cache.at < 60_000) return cache.p;
  const p = fetch("/api/bounty")
    .then((r) => (r.ok ? r.json() : { campaigns: [] }))
    .then((d: { campaigns?: BountyCampaign[] }) => d.campaigns ?? [])
    .catch(() => {
      cache = null;
      return [] as BountyCampaign[];
    });
  cache = { at: Date.now(), p };
  return p;
}
