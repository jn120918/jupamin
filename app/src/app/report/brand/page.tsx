import type { Metadata } from "next";
import { Suspense } from "react";
import ReportView from "@/components/report/ReportView";

export const metadata: Metadata = { title: "클린 파트너 리포트 | 줍파민", robots: { index: false, follow: false } };

export default function BrandReportPage() {
  return (
    <Suspense fallback={<main className="min-h-dvh bg-ink2" />}>
      <ReportView />
    </Suspense>
  );
}
