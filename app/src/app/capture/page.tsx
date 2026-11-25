import type { Metadata } from "next";
import CaptureView from "@/components/app/CaptureView";

export const metadata: Metadata = { title: "줍기 촬영 | 줍파민" };

export default function CapturePage() {
  return <CaptureView />;
}
