import type { Metadata } from "next";
import { Suspense } from "react";
import StageView from "@/components/stage/StageView";

export const metadata: Metadata = { title: "클린 레이드 전광판 | 줍파민" };

export default function StagePage() {
  return (
    <Suspense fallback={<main className="h-dvh bg-ink" />}>
      <StageView />
    </Suspense>
  );
}
