// 운영자 레이드 조작(서버 전용) — 시작·종료. 진행 중 레이드는 항상 하나.
import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";

/** 진행 중인 다른 레이드는 끝내고 이 레이드를 지금부터 minutes 분 동안 진행. 실패하면 오류 문구 */
export async function startRaid(id: string, minutes: number): Promise<string | null> {
  const db = supabaseAdmin();
  const now = new Date();
  await db.from("raids").update({ status: "ended", ends_at: now.toISOString() }).eq("status", "live").neq("id", id);
  const { data, error } = await db
    .from("raids")
    .update({ status: "live", minutes, starts_at: now.toISOString(), ends_at: new Date(now.getTime() + minutes * 60_000).toISOString() })
    .eq("id", id)
    .neq("status", "ended")
    .select("id")
    .maybeSingle();
  if (error) return "레이드를 시작하지 못했어요";
  if (!data) return "이미 끝난 레이드예요";
  return null;
}

/** 지금 끝내기(끝나는 시각을 지금으로 당김) */
export async function endRaid(id: string): Promise<string | null> {
  const db = supabaseAdmin();
  const now = new Date().toISOString();
  const { data: r } = await db.from("raids").select("status, ends_at").eq("id", id).maybeSingle();
  if (!r) return "레이드가 없어요";
  const ends = r.status === "live" && r.ends_at && r.ends_at < now ? r.ends_at : now;
  const { error } = await db.from("raids").update({ status: "ended", ends_at: ends }).eq("id", id);
  return error ? "레이드를 끝내지 못했어요" : null;
}
