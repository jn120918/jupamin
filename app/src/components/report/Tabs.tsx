// 기업 리포트·구청 대시보드 아래쪽을 나누는 탭. 탭 내용은 숨기기만 하고(지도·그래프가 다시 그려지지 않게) 인쇄할 때는 모두 보인다.
"use client";
import type { ReactNode } from "react";

export type TabItem<K extends string> = { k: K; label: string; badge?: string };

export default function Tabs<K extends string>({ items, on, onPick, test }: { items: TabItem<K>[]; on: K; onPick: (k: K) => void; test: string }) {
  return (
    <div className="no-print mt-4 flex gap-1 overflow-x-auto border-b border-line" role="tablist" data-testid={test}>
      {items.map((x) => (
        <button
          key={x.k}
          type="button"
          role="tab"
          aria-selected={on === x.k}
          onClick={() => onPick(x.k)}
          className={`-mb-px flex h-11 flex-none items-center gap-1.5 border-b-[3px] px-3.5 text-[14.5px] font-extrabold whitespace-nowrap transition-colors ${
            on === x.k ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"
          }`}
          data-testid={`${test}-${x.k}`}
        >
          {x.label}
          {x.badge && <span className={`rounded-full px-1.5 text-[11.5px] ${on === x.k ? "bg-ink text-white" : "bg-line text-muted"}`}>{x.badge}</span>}
        </button>
      ))}
    </div>
  );
}

/** 탭 내용 — 고르지 않은 탭은 화면에서만 숨긴다(인쇄에는 나옴) */
export function TabPanel({ show, children, test }: { show: boolean; children: ReactNode; test?: string }) {
  return (
    <div role="tabpanel" className={show ? "" : "hidden print:block"} data-testid={test}>
      {children}
    </div>
  );
}
