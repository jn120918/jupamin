import type { Metadata } from "next";
import PartnerView from "@/components/partner/PartnerView";

export const metadata: Metadata = { title: "기업·구청 화면 | 줍파민", robots: { index: false, follow: false } };

export default function PartnerPage() {
  return <PartnerView />;
}
