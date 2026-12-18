// 지금 보상 시간인가(공개) — 맵·촬영 화면이 '보상 시간 03시까지' 또는 '지금은 기록만'을 보여 주려고 읽는다
import { connection } from "next/server";
import { getRewards } from "@/lib/rewards-server";
import { json } from "@/lib/supabase/server";

export async function GET() {
  await connection();
  try {
    const { now, open, why, until, next, day } = await getRewards();
    return json({ now, open, why, until, next, day });
  } catch (e) {
    console.error("rewards", e);
    return json({ code: "db_error", message: "보상 시간을 읽지 못했어요" }, 500);
  }
}
