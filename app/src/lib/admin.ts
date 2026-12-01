// 운영자 확인 — 요청 머리글 x-admin-key 와 환경변수 ADMIN_PASSCODE 비교(서버 전용)
import "server-only";
import { timingSafeEqual } from "node:crypto";
import { DEMO_COMPANIES, DEMO_UNTIL, GU_ACCOUNT, demoKey } from "./accounts";

export function isAdmin(req: Request) {
  const want = process.env.ADMIN_PASSCODE || "";
  const got = req.headers.get("x-admin-key") || "";
  if (!want || !got) return false;
  const a = Buffer.from(want);
  const b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** 리포트를 볼 사람 — 운영자 · 구청 시연 계정 · 기업 시연 계정(그 기업 것만). 아니면 null */
export function viewerOf(req: Request): { role: "admin" } | { role: "gu" } | { role: "co"; company: string } | null {
  if (isAdmin(req)) return { role: "admin" };
  if (Date.now() >= DEMO_UNTIL) return null;
  const got = req.headers.get("x-admin-key") || "";
  if (got === demoKey(GU_ACCOUNT.id)) return { role: "gu" };
  const co = DEMO_COMPANIES.find((p) => got === demoKey(p.id));
  return co ? { role: "co", company: co.id } : null;
}

/** 거절 문구 — 시연 계정으로 온 요청이면 암호 얘기를 하지 않는다 */
export const denyMessage = (req: Request) => ((req.headers.get("x-admin-key") || "").startsWith("demo:") ? "이 시연 계정으로는 볼 수 없어요" : "운영 암호가 맞지 않아요");
