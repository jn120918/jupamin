// 지금 열린 본가 방(공개) — 수배서의 '본가에서 붙인 방', 도감의 '본가 족보'가 읽는다. 궤짝은 남은 비율만 보낸다(금액은 기업 리포트에서)
import { connection } from "next/server";
import { liveCampaigns, toPublic } from "@/lib/bounty-server";
import { json, supabaseAdmin } from "@/lib/supabase/server";

export async function GET() {
  await connection();
  try {
    const list = await liveCampaigns(supabaseAdmin());
    return json({ campaigns: list.map(toPublic) });
  } catch (e) {
    console.error("bounty", e);
    return json({ code: "db_error", message: "본가 방을 읽지 못했어요", campaigns: [] }, 500);
  }
}
