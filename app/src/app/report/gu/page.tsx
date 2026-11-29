import type { Metadata } from "next";
import { Suspense } from "react";
import GuView from "@/components/gu/GuView";

export const metadata: Metadata = { title: "구청 대시보드 | 줍파민", robots: { index: false, follow: false } };

export default function GuPage() {
  return (
    <Suspense fallback={<main className="min-h-dvh bg-ink2" />}>
      <GuView />
    </Suspense>
  );
}
