// 운영자: 행사 보상 시간 보기(GET) · 열기/닫기(POST { minutes: 60·120·240·1440 또는 0 }). 머리글 x-admin-key 필요.
// 열어 두면 밤이 아니어도 점수를 준다(본선 시연·낮 행사용). 시간이 지나면 저절로 닫힌다.
import { isAdmin } from "@/lib/admin";
import { getRewards } from "@/lib/rewards-server";
import { EVENT_MINUTES } from "@/lib/rules";
import { json, supabaseAdmin } from "@/lib/supabase/server";

async function read() {
  try {
    return json(await getRewards());
  } catch (e) {
    console.error("rules", e);
    return json({ code: "db_error", message: "보상 시간을 읽지 못했어요" }, 500);
  }
}

export async function GET(req: Request) {
  if (!isAdmin(req)) return json({ code: "forbidden", message: "운영 암호가 맞지 않아요" }, 401);
  return read();
}

export async function POST(req: Request) {
  if (!isAdmin(req)) return json({ code: "forbidden", message: "운영 암호가 맞지 않아요" }, 401);
  const body = (await req.json().catch(() => null)) as { minutes?: unknown } | null;
  const minutes = body?.minutes;
  if (minutes !== 0 && !(EVENT_MINUTES as readonly unknown[]).includes(minutes)) {
    return json({ code: "bad_minutes", message: "여는 시간은 1·2·4·24시간 중 하나예요" }, 400);
  }
  const db = supabaseAdmin();
  const now = new Date();
  const { data: cur, error: e1 } = await db.from("play_rules").select("open_from, open_until").eq("id", 1).maybeSingle();
  if (e1 || !cur) return json({ code: "db_error", message: "보상 시간을 바꾸지 못했어요" }, 500);
  const openNow = !!cur.open_until && Date.parse(cur.open_until) > now.getTime();
  if (minutes === 0 && !openNow) return read(); // 이미 닫힘
  // 열려 있을 때 다시 누르면 연 시각은 그대로 두고 끝만 바꾼다. 닫으면 끝 = 지금(그때까지 찍은 것은 나중에 넣어도 점수)
  const patch = {
    open_from: openNow ? cur.open_from : now.toISOString(),
    open_until: new Date(now.getTime() + Number(minutes) * 60_000).toISOString(),
    updated_at: now.toISOString(),
  };
  const { error } = await db.from("play_rules").update(patch).eq("id", 1);
  if (error) return json({ code: "db_error", message: "보상 시간을 바꾸지 못했어요" }, 500);
  return read();
}
