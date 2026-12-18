// AI 브리핑(POST { kind: "gu" | "brand", preset? , q?, facts }). 머리글 x-admin-key 필요 — 구청 화면은 구청 계정, 기업 화면은 기업 계정(운영 암호는 둘 다).
// facts 는 그 화면이 이미 보여 주는 집계 숫자다(화면이 만들어 보냄). 사진·사용자·개인 위치는 오지도, AI 로 가지도 않는다.
// AI 가 답하지 못하면 503 — 화면이 같은 숫자로 기본 요약을 보여 준다(components/report/AskPanel.tsx).
import { denyMessage, viewerOf } from "@/lib/admin";
import { ASK_FACTS_MAX, ASK_PRESETS, ASK_Q_MAX, type AskKind } from "@/lib/ask";
import { allow, askBrief, cacheKey, cached, remember } from "@/lib/ask-server";
import { json } from "@/lib/supabase/server";

export const maxDuration = 30;

export async function POST(req: Request) {
  const who = viewerOf(req);
  if (!who) return json({ code: "forbidden", message: denyMessage(req) }, 401);
  const body = (await req.json().catch(() => null)) as { kind?: string; preset?: string; q?: string; facts?: unknown } | null;
  const kind = body?.kind as AskKind;
  if (kind !== "gu" && kind !== "brand") return json({ code: "bad_kind", message: "어느 화면인지 알 수 없어요" }, 400);
  if (who.role !== "admin" && who.role !== (kind === "gu" ? "gu" : "co")) return json({ code: "forbidden", message: "이 계정으로는 물어볼 수 없어요" }, 403);

  const facts = body?.facts;
  const size = facts && typeof facts === "object" ? JSON.stringify(facts).length : 0;
  if (!size || size > ASK_FACTS_MAX) return json({ code: "bad_facts", message: "화면 숫자를 읽지 못했어요" }, 400);

  const preset = body?.preset ? ASK_PRESETS[kind].find((p) => p.id === body.preset) : null;
  if (body?.preset && !preset) return json({ code: "bad_preset", message: "모르는 질문이에요" }, 400);
  const question = preset ? preset.q : String(body?.q ?? "").replace(/\s+/g, " ").trim();
  if (!question) return json({ code: "empty", message: "질문을 적어 주세요" }, 400);
  if (question.length > ASK_Q_MAX && !preset) return json({ code: "too_long", message: `질문은 ${ASK_Q_MAX}자까지 적을 수 있어요` }, 400);

  const key = cacheKey(kind, facts, question);
  const hit = cached(key);
  if (hit) return json({ ...hit.answer, model: hit.model, ms: hit.ms, cached: true });

  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "local";
  const account = who.role === "co" ? `co:${who.company}` : who.role;
  if (!allow(`${account}|${ip}`)) return json({ code: "rate_limited", message: "질문이 많아서 잠깐 쉬어요. 10분 뒤에 다시 물어봐 주세요" }, 429);

  try {
    const r = await askBrief(kind, facts, question);
    remember(key, r);
    return json({ ...r.answer, model: r.model, ms: r.ms });
  } catch (e) {
    console.error("ask failed", (e as Error).message);
    return json({ code: "ai_down", message: "AI가 지금 답하지 못해요" }, 503);
  }
}
