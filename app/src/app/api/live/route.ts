// 서울 실시간 데이터(지금 인파 · 12시간 예측 · 해산 시각 · 근처 행사) — 반딧불 맵·위험 지수 지도·전광판이 2분마다 읽는다.
// 서울 API 는 서버에서 몇 분씩 모아 두고(live-server.ts), 응답도 Vercel CDN 에 2분 캐시해 여러 명이 동시에 열어도 서울 API 를 덜 부른다.
import { connection } from "next/server";
import { getLive } from "@/lib/live-server";

export async function GET() {
  await connection(); // 빌드 때 미리 만들지 않고 요청 때 계산
  const data = await getLive();
  return Response.json(data, {
    status: data.ok ? 200 : 503,
    headers: { "cache-control": data.ok ? "public, max-age=60, s-maxage=120, stale-while-revalidate=600" : "no-store" },
  });
}
