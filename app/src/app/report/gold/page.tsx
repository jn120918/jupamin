import type { Metadata } from "next";
import { Suspense } from "react";
import GoldReportView from "@/components/report/GoldReportView";

export const metadata: Metadata = { title: "이웃 기부 미션 | 줍파민", robots: { index: false, follow: false } };

export default function GoldReportPage() {
  return (
    <Suspense fallback={<main className="min-h-dvh bg-ink2" />}>
      <GoldReportView />
    </Suspense>
  );
}
