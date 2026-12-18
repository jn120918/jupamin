"use client";
// 참여자 화면 틀: 위 크루 띠 + 아래 탭(반딧불 맵 · 줍기 · 수거함 QR · 도감 · 쿠폰). 덱 12장 휴대폰 시안의 어두운 톤.
// 수거함 QR 탭은 늘 있고, 수거함을 기다리는 줍기가 있으면 빨간 숫자가 붙는다(줍기 → 수거함 순서가 탭에서 보이게).
// 촬영·QR 찍기 화면(카메라 화면)에서는 위 띠 오른쪽이 크루 이름 대신 모드 전환(줍기 | 수거함 QR) — 휴대폰 카메라 앱의 사진·동영상 전환처럼.
// 처음 온 사람(줍기를 한 번도 안 찍음)은 '줍기 촬영' 탭이 연두로 빛난다 — 어디서 시작할지 바로 보이게. 한 번 찍으면 꺼짐.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Camera, Map, QrCode, Ticket } from "lucide-react";
import type { ReactNode } from "react";
import { HouseBell } from "@/components/app/HouseBoard";
import TourBack from "@/components/TourBack";
import type { Me } from "@/lib/me";
import { usePending } from "@/lib/pending";

const TABS = [
  { href: "/map", label: "반딧불 맵", Icon: Map },
  { href: "/capture", label: "줍기 촬영", Icon: Camera },
  { href: "/scan", label: "수거함 QR", Icon: QrCode },
  { href: "/dex", label: "도감", Icon: BookOpen },
  { href: "/wallet", label: "쿠폰", Icon: Ticket },
];

function Badge({ n, className = "", id }: { n: number; className?: string; id: string }) {
  return (
    <b className={`font-num grid h-[18px] min-w-[18px] place-items-center rounded-full bg-coral px-1 text-[11px] leading-none text-white ${className}`} data-testid={id}>
      {n > 99 ? "99+" : n}
    </b>
  );
}

export default function AppShell({ me, points, children, overlay = false }: { me: Me | null; points?: number | null; children: ReactNode; overlay?: boolean }) {
  const path = usePathname() ?? "";
  const cam = path.startsWith("/capture") || path.startsWith("/scan");
  const { pending } = usePending(me?.userId);
  const n = pending?.count ?? 0;
  const fresh = pending ? !pending.picked : false; // 아직 모르면 빛내지 않음(다시 온 사람에게 깜빡이지 않게)
  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-ink">
      <header
        className={`z-20 flex items-center gap-2 px-4 pt-3 pb-2 ${overlay ? "pointer-events-none absolute inset-x-0 top-0" : ""}`}
        data-testid="crew-bar"
      >
        {/* 둘러보기(/tour)에서 온 브라우저면 로고 자리에 '둘러보기' 단추(components/TourBack) */}
        <TourBack>
          <span className="h-2.5 w-2.5 rounded-full bg-lime shadow-[0_0_10px_rgba(210,245,74,0.8)]" />
          <span className="font-head text-[18px] text-white">줍파민</span>
        </TourBack>
        {cam ? (
          <nav className="pointer-events-auto ml-auto flex rounded-full border border-white/15 bg-ink/75 p-[3px] backdrop-blur" aria-label="카메라 모드" data-testid="mode-switch">
            {[
              { href: "/capture", label: "줍기", Icon: Camera },
              { href: "/scan", label: "수거함 QR", Icon: QrCode },
            ].map(({ href, label, Icon }) => {
              const on = path.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  replace
                  aria-current={on ? "page" : undefined}
                  className={`relative flex h-8 items-center gap-1 rounded-full px-3 text-[13px] font-extrabold whitespace-nowrap transition-colors after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-[''] ${on ? "bg-lime text-ink" : "text-on-dark2"}`}
                  data-testid={`mode-${href.slice(1)}`}
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={2.6} aria-hidden />
                  {label}
                  {href === "/scan" && n > 0 && <Badge n={n} id="mode-badge" className="ml-0.5" />}
                </Link>
              );
            })}
          </nav>
        ) : (
          <div className="ml-auto flex min-w-0 items-center gap-2">
            <HouseBell />
            {me?.crew && (
              <span className="chip chip-od pointer-events-auto max-w-[55vw] truncate" data-testid="crew-name">
                {me.crew.name}
                {typeof points === "number" && <b className="font-num ml-1 text-lime">{points.toLocaleString()}P</b>}
              </span>
            )}
          </div>
        )}
      </header>
      <main className="relative min-h-0 flex-1">{children}</main>
      <nav className="z-20 grid grid-cols-5 border-t border-white/10 bg-ink2/95 pb-[env(safe-area-inset-bottom)]" aria-label="메뉴">
        {TABS.map(({ href, label, Icon }) => {
          const on = path.startsWith(href);
          const count = href === "/scan" ? n : 0;
          const glow = href === "/capture" && fresh && !on;
          return (
            <Link
              key={href}
              href={href}
              data-testid={`tab-${href.slice(1)}`}
              aria-label={count > 0 ? `${label} — 수거함을 기다리는 줍기 ${count}개` : glow ? `${label} — 여기서 시작해요` : undefined}
              data-glow={glow ? "1" : undefined}
              className={`relative flex h-[60px] flex-col items-center justify-center gap-1 text-[12px] font-bold whitespace-nowrap ${on ? "text-lime" : glow || count > 0 ? "text-white" : "text-on-dark3"}`}
            >
              <span className="relative grid place-items-center">
                {glow && <span className="scan-breathe absolute -inset-2.5 rounded-full bg-lime/25 blur-[6px]" aria-hidden />}
                <Icon className={`relative h-[22px] w-[22px] ${glow ? "drop-shadow-[0_0_6px_rgba(210,245,74,0.9)]" : ""}`} strokeWidth={on ? 2.6 : 2} aria-hidden />
              </span>
              {label}
              {count > 0 && <Badge n={count} id="tab-badge" className="absolute top-[5px] left-[calc(50%_+_5px)] shadow-[0_0_0_2px_#1a2333,0_0_12px_rgba(255,107,69,0.7)]" />}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
