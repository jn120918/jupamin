// 수거함 QR 서명 — t = HMAC-SHA256(bins.secret, "jupamin-bin:{id}") 앞 24자리 (pipeline/make_qr.py 와 같은 규칙)
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

export function binToken(secret: string, binId: string) {
  return createHmac("sha256", secret).update(`jupamin-bin:${binId}`).digest("hex").slice(0, 24);
}

export function verifyBinToken(secret: string, binId: string, t: string | null | undefined) {
  if (!t || !/^[0-9a-f]{24}$/.test(t)) return false;
  const want = Buffer.from(binToken(secret, binId));
  const got = Buffer.from(t);
  return want.length === got.length && timingSafeEqual(want, got);
}
