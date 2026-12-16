import type { Metadata } from "next";
import ScanView from "@/components/app/ScanView";

export const metadata: Metadata = { title: "수거함 QR 찍기 | 줍파민" };

export default function ScanPage() {
  return <ScanView />;
}
