// 운영자: 레이드 시작·종료(POST { action: "start" | "end", minutes? }). 머리글 x-admin-key 필요.
import { isAdmin } from "@/lib/admin";
import { endRaid, startRaid } from "@/lib/raid-admin";
import { json, supabaseAdmin } from "@/lib/supabase/server";

export async function POST(req: Request, ctx: RouteContext<"/api/admin/raids/[id]">) {
  if (!isAdmin(req)) return json({ code: "forbidden", message: "운영 암호가 맞지 않아요" }, 401);
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as { action?: string; minutes?: number } | null;
  if (body?.action === "start") {
    const { data: r } = await supabaseAdmin().from("raids").select("minutes").eq("id", id).maybeSingle();
    if (!r) return json({ code: "not_found", message: "레이드가 없어요" }, 404);
    const minutes = [5, 10, 30].includes(Number(body.minutes)) ? Number(body.minutes) : (r.minutes ?? 5);
    const err = await startRaid(id, minutes);
    return err ? json({ code: "start_failed", message: err }, 409) : json({ id, status: "live" });
  }
  if (body?.action === "end") {
    const err = await endRaid(id);
    return err ? json({ code: "end_failed", message: err }, 409) : json({ id, status: "ended" });
  }
  return json({ code: "bad_action", message: "action 은 start 또는 end" }, 400);
}
