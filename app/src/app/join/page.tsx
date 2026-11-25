import type { Metadata } from "next";
import { Suspense } from "react";
import JoinView from "@/components/app/JoinView";

export const metadata: Metadata = { title: "시작하기 | 줍파민" };

export default function JoinPage() {
  return (
    <Suspense fallback={<main className="min-h-dvh bg-ink" />}>
      <JoinView />
    </Suspense>
  );
}
