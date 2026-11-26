"use client";
// 도감 — 품목 30종. 덱 12장 ③ 도감 시안.
// 칸: 수집(실선) · 인증 남음(연두 점선) · 아직(일반 품목은 이름을 흐리게, ★★★ 희귀는 '?'로 숨김 · 코랄 점선)
// 칸을 누르면 상세: 내가 찍은 사진 · 언제 · 어느 골목 · 수거함 · 인식된 브랜드 · 인증 상태
import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, MapPin, QrCode, X } from "lucide-react";
import AppShell from "@/components/app/AppShell";
import ItemIcon from "@/components/app/ItemIcon";
import { CATALOG, pointsFor, stars, type CatalogItem } from "@/lib/catalog";
import { useMe } from "@/lib/me";
import { supabase } from "@/lib/supabase/browser";

type Row = {
  id: string;
  item: string;
  status: string;
  brand: string | null;
  points: number;
  created_at: string;
  collected_at: string | null;
  photo_path: string | null;
  cells: { road: string | null } | null;
  bins: { id: string; label: string } | null;
};

const when = (iso: string) =>
  new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Seoul" }).format(
    new Date(iso),
  );

export default function DexView() {
  const { me } = useMe();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [open, setOpen] = useState<CatalogItem | null>(null);

  useEffect(() => {
    if (!me) return;
    let alive = true;
    supabase()
      .from("pickups")
      .select("id, item, status, brand, points, created_at, collected_at, photo_path, cells(road), bins(id, label)")
      .eq("user_id", me.userId)
      .neq("status", "rejected")
      .order("created_at", { ascending: false })
      .then(({ data }) => alive && setRows((data as unknown as Row[]) ?? []));
    return () => {
      alive = false;
    };
  }, [me]);

  const byItem = useMemo(() => {
    const m: Record<string, Row[]> = {};
    for (const r of rows ?? []) (m[r.item] ??= []).push(r);
    return m;
  }, [rows]);
  const count = (id: string, status: string) => (byItem[id] ?? []).filter((r) => r.status === status).length;
  const collected = CATALOG.filter((c) => count(c.id, "collected") > 0).length;
  const rareLeft = CATALOG.filter((c) => c.rarity === 3 && !count(c.id, "collected")).length;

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
          <span className="text-coral">★★★</span> 희귀 품목 {rareLeft}종 남음 · 수거함 인증까지 해야 수집 완료 · 칸을 누르면 기록
        </p>

        <ul className="mt-3 grid grid-cols-3 gap-2">
          {CATALOG.map((c) => {
            const got = count(c.id, "collected");
            const st = got ? "collected" : count(c.id, "pending") ? "pending" : "empty";
            const rare = c.rarity === 3;
            const hidden = st === "empty" && rare; // 희귀 품목은 주울 때까지 정체를 숨김
            return (
              <li key={c.id} data-testid={`dex-cell-${c.id}`} data-state={st}>
                <button
                  onClick={() => setOpen(c)}
                  aria-label={hidden ? "희귀 품목 — 아직 못 모음" : `${c.name} — ${st === "collected" ? `수집 ${got}회` : st === "pending" ? "인증 남음" : "아직 못 모음"}`}
                  className={`relative flex h-[96px] w-full flex-col items-center justify-center rounded-[12px] text-center ${
                    st === "collected"
                      ? "border border-white/16 bg-white/[0.08]"
                      : st === "pending"
                        ? "border-[1.5px] border-dashed border-lime/80 bg-lime/[0.06]"
                        : rare
                          ? "border-[1.5px] border-dashed border-coral bg-coral/[0.08]"
                          : "border-[1.5px] border-dashed border-white/25"
                  }`}
                >
                  {hidden ? (
                    <span className="font-num text-[26px] text-white/40">?</span>
                  ) : (
                    <ItemIcon name={c.icon} className={`h-7 w-7 ${st === "empty" ? "text-white/25" : "text-lime"}`} />
                  )}
                  {!hidden && (
                    <span className={`mt-1 px-1 text-[12.5px] leading-tight font-bold ${st === "empty" ? "text-white/35" : "text-white"}`}>{c.name}</span>
                  )}
                  <span className={`mt-0.5 text-[12px] leading-none ${hidden ? "text-coral" : st === "empty" ? "text-lime/30" : "text-lime"}`}>{stars(c.rarity)}</span>
                  {st === "pending" && <span className="absolute top-1.5 right-1.5 text-[10.5px] font-bold text-lime">인증 남음</span>}
                  {got > 1 && <span className="font-num absolute top-1.5 right-2 text-[12px] text-on-dark2">×{got}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {open && <DexSheet item={open} rows={byItem[open.id] ?? []} onClose={() => setOpen(null)} />}
    </AppShell>
  );
}

/** 칸 상세(아래에서 올라오는 창) */
function DexSheet({ item, rows, onClose }: { item: CatalogItem; rows: Row[]; onClose: () => void }) {
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const closeRef = useRef<HTMLButtonElement>(null);
  const got = rows.filter((r) => r.status === "collected").length;
  const pending = rows.filter((r) => r.status === "pending").length;
  const hidden = item.rarity === 3 && rows.length === 0;

  // 내 사진(비공개 저장소, 본인 폴더) — 10분짜리 서명 주소
  useEffect(() => {
    const paths = rows.map((r) => r.photo_path).filter((p): p is string => !!p);
    if (!paths.length) return;
    let alive = true;
    supabase()
      .storage.from("pickups")
      .createSignedUrls(paths, 600)
      .then(({ data }) => {
        if (!alive || !data) return;
        const m: Record<string, string> = {};
        for (const d of data) if (d.path && d.signedUrl) m[d.path] = d.signedUrl;
        setPhotos(m);
      });
    return () => {
      alive = false;
    };
  }, [rows]);

  // Esc 로 닫기, 열리면 닫기 버튼에 초점
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end" data-testid="dex-sheet" data-item={item.id}>
      <button aria-label="닫기" className="absolute inset-0 bg-ink/70 backdrop-blur-[2px]" onClick={onClose} tabIndex={-1} />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="dex-sheet-title"
        className="feed-in relative max-h-[78dvh] overflow-y-auto rounded-t-[24px] border-t border-white/15 bg-ink2 px-5 pt-3 pb-[calc(20px+env(safe-area-inset-bottom))]"
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-white/20" aria-hidden />
        <div className="flex items-start gap-3">
          <span className={`grid h-14 w-14 flex-none place-items-center rounded-[14px] ${hidden ? "bg-coral/15" : "bg-lime/15"}`}>
            {hidden ? <span className="font-num text-[28px] text-coral">?</span> : <ItemIcon name={item.icon} className="h-8 w-8 text-lime" />}
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="dex-sheet-title" className="font-head text-[24px] leading-tight text-white">
              {hidden ? "희귀 품목" : item.name}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {!hidden && <span className="chip chip-od h-6 text-[12px]">{item.material}</span>}
              <span className={`text-[14px] ${hidden ? "text-coral" : "text-lime"}`}>{stars(item.rarity)}</span>
              <span className="chip chip-lime h-6 text-[12.5px]">한 번에 +{pointsFor(item.rarity)}P</span>
            </div>
          </div>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="닫기"
            className="grid h-11 w-11 flex-none place-items-center rounded-full border border-white/20 text-on-dark2"
            data-testid="dex-sheet-close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {rows.length === 0 ? (
          <p className="mt-5 rounded-[14px] border border-dashed border-white/20 px-4 py-4 text-[14.5px] leading-relaxed text-on-dark2" data-testid="dex-sheet-empty">
            {hidden
              ? "아직 정체가 숨겨진 희귀 품목이에요. 밤 골목에서 찾아 찍으면 이름이 공개되고 +30P예요."
              : `아직 못 주웠어요. 찾아서 찍고 수거함 QR까지 찍으면 도감에 등록돼요(+${pointsFor(item.rarity)}P).`}
          </p>
        ) : (
          <>
            <p className="mt-4 text-[14px] font-bold text-on-dark2" data-testid="dex-sheet-summary">
              수집 <b className="font-num text-lime">{got}</b>회{pending ? ` · 인증 남음 ${pending}` : ""}
            </p>
            <ul className="mt-2 flex flex-col gap-2">
              {rows.map((r) => {
                const url = r.photo_path ? photos[r.photo_path] : undefined;
                const done = r.status === "collected";
                return (
                  <li key={r.id} className="flex gap-3 rounded-[14px] border border-white/10 bg-ink px-3 py-3" data-testid="dex-record" data-status={r.status}>
                    <div className="h-16 w-16 flex-none overflow-hidden rounded-[10px] bg-ink3">
                      {url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={url} alt={`${item.name} 사진`} className="h-full w-full object-cover" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 text-[13.5px] leading-snug">
                      <p className="font-bold text-white">{when(done && r.collected_at ? r.collected_at : r.created_at)}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-on-dark2">
                        <MapPin className="h-3.5 w-3.5 flex-none" />
                        {done ? `${r.cells?.road ?? "골목"} · 수거함 ${r.bins?.id ?? ""}` : "아직 버리기 인증 전"}
                      </p>
                      <p className="mt-0.5 text-on-dark2">
                        브랜드: {r.brand ? <b className="text-lime">{r.brand}</b> : <span className="text-on-dark3">보이지 않음</span>}
                      </p>
                    </div>
                    {done ? (
                      <span className="chip chip-lime h-7 self-start text-[12.5px]">+{r.points}P</span>
                    ) : (
                      <span className="chip h-7 self-start border-[1.5px] border-coral text-[12px] text-coral">
                        <QrCode className="h-3.5 w-3.5" /> 인증 남음
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
