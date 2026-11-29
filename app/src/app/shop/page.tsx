import type { Metadata } from "next";
import { Suspense } from "react";
import ShopView from "@/components/shop/ShopView";

export const metadata: Metadata = { title: "상인 화면 | 줍파민", robots: { index: false, follow: false } };

export default function ShopPage() {
  return (
    <Suspense fallback={<main className="min-h-dvh bg-ink2" />}>
      <ShopView />
    </Suspense>
  );
}
