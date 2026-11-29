"use client";
// 참여자 화면 틀: 위 크루 띠 + 아래 탭(반딧불 맵 · 줍기 · 도감 · 쿠폰). 덱 12장 휴대폰 시안의 어두운 톤.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Camera, Map, Ticket } from "lucide-react";
import type { ReactNode } from "react";
import type { Me } from "@/lib/me";

const TABS = [
  { href: "/map", label: "반딧불 맵", Icon: Map },
  { href: "/capture", label: "줍기 촬영", Icon: Camera },
  { href: "/dex", label: "도감", Icon: BookOpen },
  { href: "/wallet", label: "쿠폰", Icon: Ticket },
];

export default function AppShell({ me, points, children, overlay = false }: { me: Me | null; points?: number | null; children: ReactNode; overlay?: boolean }) {
  const path = usePathname();
  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-ink">
      <header
        className={`z-20 flex items-center gap-2 px-4 pt-3 pb-2 ${overlay ? "pointer-events-none absolute inset-x-0 top-0" : ""}`}
        data-testid="crew-bar"
      >
        <span className="h-2.5 w-2.5 rounded-full bg-lime shadow-[0_0_10px_rgba(210,245,74,0.8)]" />
        <span className="font-head text-[18px] text-white">줍파민</span>
        {me?.crew && (
          <span className="chip chip-od pointer-events-auto ml-auto max-w-[60%] truncate" data-testid="crew-name">
            {me.crew.name}
            {typeof points === "number" && <b className="font-num ml-1 text-lime">{points.toLocaleString()}P</b>}
          </span>
        )}
      </header>
      <main className="relative min-h-0 flex-1">{children}</main>
      <nav className="z-20 grid grid-cols-4 border-t border-white/10 bg-ink2/95 pb-[env(safe-area-inset-bottom)]" aria-label="메뉴">
        {TABS.map(({ href, label, Icon }) => {
          const on = path?.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              data-testid={`tab-${href.slice(1)}`}
              className={`flex h-[60px] flex-col items-center justify-center gap-1 text-[12.5px] font-bold ${on ? "text-lime" : "text-on-dark3"}`}
            >
              <Icon className="h-[22px] w-[22px]" strokeWidth={on ? 2.6 : 2} aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
