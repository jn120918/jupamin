// 서버 시각 — 전광판·맵 카운트다운을 기기 시계와 상관없이 맞추려고 쓴다
import { connection } from "next/server";

export async function GET() {
  await connection(); // 빌드 때 미리 만들지 않고 매 요청마다 계산
  return Response.json({ now: Date.now() }, { headers: { "cache-control": "no-store" } });
}
