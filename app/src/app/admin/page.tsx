import type { Metadata } from "next";
import AdminView from "@/components/admin/AdminView";

export const metadata: Metadata = { title: "운영 콘솔 | 줍파민", robots: { index: false, follow: false } };

export default function AdminPage() {
  return <AdminView />;
}
