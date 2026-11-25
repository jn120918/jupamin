import type { Metadata } from "next";
import { Suspense } from "react";
import BinView from "@/components/app/BinView";

export const metadata: Metadata = { title: "수거함 인증 | 줍파민" };

export default function BinPage() {
  return (
    <Suspense fallback={<main className="min-h-dvh bg-ink" />}>
      <BinView />
    </Suspense>
  );
}
