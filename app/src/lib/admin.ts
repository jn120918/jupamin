// 운영자 확인 — 요청 머리글 x-admin-key 와 환경변수 ADMIN_PASSCODE 비교(서버 전용)
import "server-only";
import { timingSafeEqual } from "node:crypto";

export function isAdmin(req: Request) {
  const want = process.env.ADMIN_PASSCODE || "";
  const got = req.headers.get("x-admin-key") || "";
  if (!want || !got) return false;
  const a = Buffer.from(want);
  const b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}
