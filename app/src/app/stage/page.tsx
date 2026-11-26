import type { Metadata } from "next";
import StageIndex from "@/components/stage/StageIndex";

export const metadata: Metadata = { title: "전광판 | 줍파민" };

export default function StageIndexPage() {
  return <StageIndex />;
}
