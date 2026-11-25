import type { Metadata } from "next";
import { Suspense } from "react";
import MapView from "@/components/app/MapView";

export const metadata: Metadata = { title: "반딧불 맵 | 줍파민" };

export default function MapPage() {
  return (
    <Suspense fallback={<main className="h-dvh bg-ink" />}>
      <MapView />
    </Suspense>
  );
}
