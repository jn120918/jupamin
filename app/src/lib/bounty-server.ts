// 본가 방 서버 쪽 — 캠페인 읽기, 찍은 직후 '사례금이 붙을지' 미리 보기. 실제 지급은 수거함 인증 때 DB apply_bounties(원자적).
import type { SupabaseClient } from "@supabase/supabase-js";
import { hopaeLabel, type Bounty, type BountyCampaign } from "./bounty";
import { houseOf } from "./partners";

type Row = {
  id: string; partner_id: string; hopae: string; hopae_brand: boolean; brand_keys: string[]; items: string[]; bounty_points: number;
  won_per_point: number; budget_won: number; spent_won: number; min_conf: number; card_line: string | null; ends_at: string;
};
const COLS = "id, partner_id, hopae, hopae_brand, brand_keys, items, bounty_points, won_per_point, budget_won, spent_won, min_conf, card_line, ends_at";

/** 지금 열린 본가 방(궤짝이 1개분 이상 남은 것) */
export async function liveCampaigns(db: SupabaseClient): Promise<Row[]> {
  const now = new Date().toISOString();
  const { data, error } = await db.from("bounty_campaigns").select(COLS).eq("status", "live").lte("starts_at", now).gt("ends_at", now)
    .order("bounty_points", { ascending: false }).order("created_at");
  if (error) throw error;
  return ((data ?? []) as Row[]).filter((c) => c.spent_won + c.bounty_points * c.won_per_point <= c.budget_won);
}

// 본가 이름은 DB hopae 대신 가상 기업 이름(partners.ts)
export function toPublic(c: Row): BountyCampaign {
  return {
    id: c.id, partnerId: c.partner_id, house: houseOf(c.partner_id), hopaeBrand: c.hopae_brand, items: c.items, points: c.bounty_points,
    left: Math.max(0, Math.min(1, 1 - c.spent_won / c.budget_won)), line: c.card_line, endsAt: c.ends_at,
  };
}

/** 이 줍기에 사례금이 붙을지(찍은 직후 화면용). 브랜드 확신이 기준 밑이면 blurry('호패가 흐림') — 수거함 인증 때와 같은 규칙 */
export async function bountyPreview(db: SupabaseClient, item: string, brand: string | null, brandKey: string | null, conf: number | null): Promise<Bounty | null> {
  if (!brandKey) return null;
  const c = (await liveCampaigns(db)).find((x) => x.brand_keys.includes(brandKey) && x.items.includes(item));
  if (!c) return null;
  return {
    campaignId: c.id, partnerId: c.partner_id, house: houseOf(c.partner_id), hopae: hopaeLabel({ partnerId: c.partner_id, hopaeBrand: c.hopae_brand }, brand),
    points: c.bounty_points, blurry: (conf ?? 0) < c.min_conf,
  };
}
