"use client";
// '둘러보기' 단추 — 심사위원이 /tour 에서 들어간 화면(참가자 앱 · 전광판 · 기업·구청 화면 · 위험 지도)에서 둘러보기로 바로 돌아가게. /tour 를 연 브라우저에서만 보인다(lib/tour.ts).
// 꺼져 있으면 children(원래 자리의 로고·뒤로 링크)을 그대로 그린다. 켜지면 그 자리를 단추로 바꾸고, keep 이면 원래 것도 옆에 둔다.
// 보이는 높이 36px, 위아래로 넓힌 누르는 곳 44px. 전광판 머리(1920 기준으로 줄여 그림)는 size="stage".
import Link from "next/link";
import { useEffect, type ReactNode } from "react";
import { LayoutGrid } from "lucide-react";
import { markTour, useTourMode } from "@/lib/tour";

const SIZE = {
  md: "h-9 gap-1.5 px-3 text-[13px] after:-inset-y-1",
  stage: "h-[56px] gap-2.5 px-6 text-[24px] after:-inset-y-3",
};

type Props = { children?: ReactNode; keep?: boolean; fixed?: boolean; size?: keyof typeof SIZE; className?: string };

export default function TourBack({ children = null, keep = false, fixed = false, size = "md", className = "" }: Props) {
  const on = useTourMode();
  if (!on) return children;
  return (
    <>
      <Link
        href="/tour"
        className={`${fixed ? "fixed top-[max(12px,env(safe-area-inset-top))] left-3 z-50" : "relative"} pointer-events-auto inline-flex flex-none items-center rounded-full border border-lime/50 bg-ink/85 font-extrabold whitespace-nowrap text-lime backdrop-blur after:absolute after:inset-x-0 after:content-[''] ${SIZE[size]} ${className}`}
        data-testid="tour-back"
      >
        <LayoutGrid className={size === "stage" ? "h-6 w-6" : "h-4 w-4"} strokeWidth={2.4} aria-hidden />
        둘러보기
      </Link>
      {keep && children}
    </>
  );
}

/** /tour 에 둔다: 이 브라우저를 둘러보기 모드로 기억 */
export function TourMark() {
  useEffect(() => markTour(), []);
  return null;
}
