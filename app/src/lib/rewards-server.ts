// 지금 점수를 주는 때인지(서버 전용) — 밤 21~03시 · 진행 중 레이드 · 운영자가 연 행사 보상 시간(play_rules.open_until)
import "server-only";
import { isEventDay, rewardsAt, type Rewards } from "@/lib/rules";
import { supabaseAdmin } from "@/lib/supabase/server";

export async function getRewards(): Promise<Rewards & { eventUntil: number | null }> {
  const db = supabaseAdmin();
  const now = Date.now();
  const iso = new Date(now).toISOString();
  const [raid, rule] = await Promise.all([
    db.from("raids").select("ends_at").eq("status", "live").lte("starts_at", iso).gt("ends_at", iso).limit(1).maybeSingle(),
    db.from("play_rules").select("open_from, open_until").eq("id", 1).maybeSingle(),
  ]);
  if (raid.error || rule.error) throw raid.error ?? rule.error;
  const ms = (v: string | null | undefined) => (v ? Date.parse(v) : null);
  const event = ms(rule.data?.open_until);
  const day = isEventDay(rule.data?.open_from, rule.data?.open_until, now);
  return { ...rewardsAt(now, ms(raid.data?.ends_at), event), day, eventUntil: event && event > now ? event : null };
}
