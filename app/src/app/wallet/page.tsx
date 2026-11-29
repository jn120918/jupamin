import type { Metadata } from "next";
import WalletView from "@/components/app/WalletView";

export const metadata: Metadata = { title: "골목 쿠폰 | 줍파민" };

export default function WalletPage() {
  return <WalletView />;
}
