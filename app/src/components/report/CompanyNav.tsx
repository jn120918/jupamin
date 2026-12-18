"use client";
// 기업 화면 위쪽 이동 줄 — 한 기업의 화면을 한곳에서 오간다: 클린 파트너 리포트 · 미션 1 자사 쓰레기 회수 후원(본가 방) · 미션 2 이웃 기부(금 나와라 뚝딱).
// 미션이 없는 기업은 그리지 않는다. 시연 계정(?demo=기업)이면 그 계정으로, 운영자면 ?c=기업 으로 잇는다.
import Link from "next/link";
import { BOUNTY_HOUSES } from "@/lib/accounts";
import { GOLD } from "@/lib/gold";

// 휴대폰에서 메뉴 줄이 넘치면 처음 그릴 때 지금 보는 탭이 보이게 가로로만 밀어 둔다(세로 스크롤은 건드리지 않음)
function revealOn(box: HTMLElement | null) {
  if (!box) return;
  const id = requestAnimationFrame(() => {
    const el = box.querySelector<HTMLElement>('[aria-current="page"]');
    if (!el || box.scrollWidth <= box.clientWidth + 1) return;
    const over = el.getBoundingClientRect().right - box.getBoundingClientRect().right;
    if (over > 0) box.scrollLeft += over + 16;
  });
  return () => cancelAnimationFrame(id);
}

export type CompanyTab = "report" | "bounty" | "gold";

export function companyTabs(id: string, demo: boolean) {
  const q = (base: string, extra = "") => (demo ? `${base}?demo=${encodeURIComponent(id)}${extra}` : `${base}?c=${encodeURIComponent(id)}`);
  const tabs: { k: CompanyTab; href: string; label: string; tag?: string }[] = [{ k: "report", href: q("/report/brand", "&p=all"), label: "클린 파트너 리포트" }];
  if (BOUNTY_HOUSES.includes(id)) tabs.push({ k: "bounty", href: q("/report/bounty"), tag: "미션", label: "자사 쓰레기 회수 후원" });
  if (id === GOLD.sponsorId) tabs.push({ k: "gold", href: demo ? `/report/gold?demo=${encodeURIComponent(id)}` : "/report/gold", tag: "미션", label: "이웃 기부(금 나와라 뚝딱)" });
  return tabs;
}

export default function CompanyNav({ id, demo, on, width = "max-w-[1360px]" }: { id: string; demo: boolean; on: CompanyTab; width?: string }) {
  const tabs = companyTabs(id, demo);
  if (tabs.length < 2) return null;
  const nth = (i: number) => tabs.slice(0, i + 1).filter((t) => t.tag).length; // 미션 번호
  return (
    <nav ref={revealOn} className={`mx-auto mt-2 flex ${width} gap-1.5 overflow-x-auto pb-0.5`} aria-label="기업 화면 메뉴" data-testid="company-nav" data-on={on}>
      {tabs.map((t, i) => {
        const tag = t.tag ? `${t.tag} ${nth(i)}` : "";
        return (
          <Link
            key={t.k}
            href={t.href}
            aria-current={t.k === on ? "page" : undefined}
            className={`flex h-10 flex-none items-center gap-1.5 rounded-[10px] px-3.5 text-[14px] font-extrabold whitespace-nowrap ${
              t.k === on ? "bg-white text-ink" : "border border-white/15 text-on-dark2 hover:text-white"
            }`}
            data-testid={`company-nav-${t.k}`}
          >
            {tag && <span className={`rounded-[6px] px-1.5 py-px text-[11.5px] ${t.k === on ? "bg-ink text-lime" : "bg-white/10 text-[#f2c14e]"}`}>{tag}</span>}
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
