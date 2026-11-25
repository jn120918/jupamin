import type { Metadata } from "next";
import RiskView from "@/components/risk/RiskView";

export const metadata: Metadata = {
  title: "반딧불 맵 — 쓰레기 위험 지수 | 줍파민",
  description: "건대맛의거리·뚝섬한강공원 40m 육각 칸 × 시간대 쓰레기 위험 지수(서울 열린데이터 결합)",
};

export default function RiskPage() {
  return <RiskView />;
}
