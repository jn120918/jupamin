"use client";
// 도감 — 품목 30종. 수집(연두) · 인증 남음(연두 점선) · 아직(점선 ?) · ★★★ 희귀(코랄 점선). 덱 12장 ③ 도감 시안.
import { useEffect, useMemo, useState } from "react";
import { BookOpen } from "lucide-react";
import AppShell from "@/components/app/AppShell";
import ItemIcon from "@/components/app/ItemIcon";
import { CATALOG, stars } from "@/lib/catalog";
import { useMe } from "@/lib/me";
import { supabase } from "@/lib/supabase/browser";

type Row = { item: string; status: string };

export default function DexView() {
  const { me } = useMe();
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    if (!me) return;
    let alive = true;
    supabase()
      .from("pickups")
      .select("item, status")
      .eq("user_id", me.userId)
      .then(({ data }) => alive && setRows((data as Row[]) ?? []));
    return () => {
      alive = false;
    };
  }, [me]);

  const state = useMemo(() => {
    const m: Record<string, { collected: number; pending: number }> = {};
    for (const r of rows ?? []) {
      const s = (m[r.item] ??= { collected: 0, pending: 0 });
      if (r.status === "collected") s.collected++;
      else if (r.status === "pending") s.pending++;
    }
    return m;
  }, [rows]);
  const collected = CATALOG.filter((c) => state[c.id]?.collected).length;
  const rareLeft = CATALOG.filter((c) => c.rarity === 3 && !state[c.id]?.collected).length;

  return (
    <AppShell me={me}>
      <div className="h-full overflow-y-auto px-4 pb-6" data-testid="dex-page" data-ready={rows ? "1" : "0"} data-collected={collected}>
        <div className="flex items-center gap-2 pt-1">
          <BookOpen className="h-5 w-5 text-lime" />
          <h1 className="font-head text-[20px] text-white">도감</h1>
          <span className="font-num ml-auto text-[22px] text-lime" data-testid="dex-progress">
            {collected}
            <small className="text-[13px] text-on-dark2">/{CATALOG.length}</small>
          </span>
        </div>
        <div className="mt-2 h-2 rounded bg-white/15">
          <div className="h-2 rounded bg-lime transition-[width] duration-500" style={{ width: `${(collected / CATALOG.length) * 100}%` }} />
        </div>
        <p className="mt-2 text-[13px] text-on-dark2">
          <span className="text-coral">★★★</span> 희귀 품목 {rareLeft}종 남음 · 수거함 인증까지 해야 수집 완료
        </p>

        <ul className="mt-3 grid grid-cols-3 gap-2">
          {CATALOG.map((c) => {
            const s = state[c.id];
            const st = s?.collected ? "collected" : s?.pending ? "pending" : "empty";
            const rare = c.rarity === 3;
            return (
              <li
                key={c.id}
                data-testid={`dex-cell-${c.id}`}
                data-state={st}
                className={`relative flex h-[96px] flex-col items-center justify-center rounded-[12px] text-center ${
                  st === "collected"
                    ? "border border-white/16 bg-white/[0.08]"
                    : st === "pending"
                      ? "border-[1.5px] border-dashed border-lime/80 bg-lime/[0.06]"
                      : rare
                        ? "border-[1.5px] border-dashed border-coral bg-coral/[0.08]"
                        : "border-[1.5px] border-dashed border-white/25"
                }`}
              >
                {st === "empty" ? (
                  <span className="font-num text-[26px] text-white/40">?</span>
                ) : (
                  <ItemIcon name={c.icon} className="h-7 w-7 text-lime" />
                )}
                {st !== "empty" && <span className="mt-1 px-1 text-[12.5px] leading-tight font-bold text-white">{c.name}</span>}
                {(st !== "empty" || rare) && (
                  <span className={`mt-0.5 text-[12px] leading-none ${st === "empty" ? "text-coral" : "text-lime"}`}>{stars(c.rarity)}</span>
                )}
                {st === "empty" && <span className="sr-only">아직 못 모은 품목</span>}
                {st === "pending" && <span className="absolute top-1.5 right-1.5 text-[10.5px] font-bold text-lime">인증 남음</span>}
                {s && s.collected > 1 && <span className="font-num absolute top-1.5 right-2 text-[12px] text-on-dark2">×{s.collected}</span>}
              </li>
            );
          })}
        </ul>
      </div>
    </AppShell>
  );
}
