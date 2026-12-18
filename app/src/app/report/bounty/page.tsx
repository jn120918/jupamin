import type { Metadata } from "next";
import { Suspense } from "react";
import BountyReportView from "@/components/bounty/BountyReportView";

export const metadata: Metadata = { title: "자사 쓰레기 회수 후원 | 줍파민", robots: { index: false, follow: false } };

export default function BountyReportPage() {
  return (
    <Suspense fallback={<main className="min-h-dvh bg-ink2" />}>
      <BountyReportView />
    </Suspense>
  );
}
