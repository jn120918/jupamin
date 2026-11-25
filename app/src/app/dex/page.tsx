import type { Metadata } from "next";
import DexView from "@/components/app/DexView";

export const metadata: Metadata = { title: "도감 | 줍파민" };

export default function DexPage() {
  return <DexView />;
}
