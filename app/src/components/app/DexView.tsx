"use client";
// 도감 — 칸 32종을 계열(세트)별로. 덱 12장 ③ 도감 시안.
// 칸마다 줍깨비(쓰레기가 도깨비가 된 캐릭터): 수집 = 컬러(같은 품목 EVOLVE_AT 번이면 진화 모습) · 인증 남음 = 흑백 · 아직 = 흐린 실루엣 + 품목 이름 · ★★★ 희귀는 '?'로 숨김
// 별 = 찾기 어려움(점수와 따로) · 점수는 계열마다 같음 · 새 칸 +20P · 계열을 다 모으면 +50P · 진화 +30P(서버가 계산)
// 칸을 누르면 상세: 줍깨비 · 도깨비 대장 말풍선 · 진화까지 · 내가 찍은 사진 · 언제 · 어느 골목 · 수거함 · 인식된 브랜드 · 재질·버리는 법
import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Check, MapPin, QrCode, X } from "lucide-react";
import AppShell from "@/components/app/AppShell";
import Hopae from "@/components/app/Hopae";
import Kkaebi, { Guide } from "@/components/app/Kkaebi";
import InfoTip from "@/components/InfoTip";
import { DEX, GROUPS, GROUP_BY_ID, NEW_BONUS, SET_BONUS, groupItems, stars, type CatalogItem } from "@/lib/catalog";
import { EVOLVE_AT, EVO_BONUS, KKAEBI, josa } from "@/lib/kkaebi";
import { useMe } from "@/lib/me";
import { GATE_SHORT, NIGHT_CAP, REWARD_FROM, REWARD_TO, type Gate } from "@/lib/rules";
import { supabase } from "@/lib/supabase/browser";
import { loadCampaigns, partnerOf, type BountyCampaign } from "@/lib/bounty";
import { FICTION_NOTE, displayBrand } from "@/lib/partners";

type Row = {
  id: string;
  item: string;
  status: string;
  brand: string | null;
  points: number;
  bonus: number | null;
  gate: Gate | null; // 점수를 못 받은 이유
  blurred: number | null; // 가린 얼굴·번호판 수
  new_item: boolean | null;
  evolved: boolean | null;
  bounty: number | null; // 본가 사례금(점수에 포함)
  bounty_campaign: string | null; // 어느 본가 방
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
  const [tab, setTab] = useState<"dex" | "house">("dex"); // 도감 · 본가 족보
  const [houses, setHouses] = useState<BountyCampaign[]>([]);
  useEffect(() => {
    let alive = true;
    void loadCampaigns().then((r) => alive && setHouses(r));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!me) return;
    let alive = true;
    let t: ReturnType<typeof setTimeout> | null = null;
    const load = () =>
      supabase()
      .from("pickups")
      .select("id, item, status, brand, points, bonus, gate, blurred, new_item, evolved, bounty, bounty_campaign, created_at, collected_at, photo_path, cells(road), bins(id, label)")
      .eq("user_id", me.userId)
      .neq("status", "rejected")
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (!alive) return;
        if (error) return void (t = setTimeout(load, 3000)); // 못 읽은 것을 빈 도감으로 보이지 않게
        const limit = Date.now() - 2 * 3600_000; // 2시간이 지난 대기는 이제 인증할 수 없음
        setRows((data as unknown as Row[]).map((r) => (r.status === "pending" && Date.parse(r.created_at) < limit ? { ...r, status: "expired" } : r)));
      });
    void load();
    return () => {
      alive = false;
      if (t) clearTimeout(t);
    };
  }, [me]);

  const byItem = useMemo(() => {
    const m: Record<string, Row[]> = {};
    for (const r of rows ?? []) (m[r.item] ??= []).push(r);
    return m;
  }, [rows]);
  const count = (id: string, status: string) => (byItem[id] ?? []).filter((r) => r.status === status).length;
  const has = (id: string) => count(id, "collected") > 0;
  const collected = DEX.filter((c) => has(c.id)).length;
  const rareLeft = DEX.filter((c) => c.rarity === 3 && !has(c.id)).length;
  const setsDone = GROUPS.filter((g) => groupItems(g.id).every((c) => has(c.id))).length;
  const others = count("other", "collected");
  const evolvedN = DEX.filter((c) => count(c.id, "collected") >= EVOLVE_AT).length;

  return (
    <AppShell me={me}>
      <div
        className="h-full overflow-y-auto px-4 pb-6"
        data-testid="dex-page"
        data-ready={rows ? "1" : "0"}
        data-collected={collected}
        data-total={DEX.length}
        data-sets={setsDone}
        data-evolved={evolvedN}
      >
        <div className="flex items-center gap-2 pt-1">
          <BookOpen className="h-5 w-5 text-lime" />
          <h1 className="font-head text-[20px] text-white">도감</h1>
          <span className="ml-auto text-[12.5px] font-bold text-on-dark2">세트 {setsDone}/{GROUPS.length}</span>
          <span className="font-num text-[22px] text-lime" data-testid="dex-progress">
            {collected}
            <small className="text-[13px] text-on-dark2">/{DEX.length}</small>
          </span>
        </div>
        <div className="mt-2 h-2 rounded bg-white/15">
          <div className="h-2 rounded bg-lime transition-[width] duration-500" style={{ width: `${(collected / DEX.length) * 100}%` }} />
        </div>
        {/* 점수 규칙 */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5" data-testid="dex-rules">
          <span className="chip h-6 border border-lime/50 text-[12px] text-lime">새 칸 +{NEW_BONUS}P</span>
          <span className="chip h-6 border border-lime/50 text-[12px] text-lime">세트 완성 +{SET_BONUS}P</span>
          <span className="chip h-6 border border-lime/50 text-[12px] text-lime">진화 +{EVO_BONUS}P</span>
          <InfoTip label="점수 규칙 전체" title="점수 규칙" test="dex-rules-info">
            <span className="block">한 번 주우면 10P, 유리·담배·음식은 20P.</span>
            <span className="block">처음 보는 칸 +{NEW_BONUS}P, 세트를 다 모으면 +{SET_BONUS}P.</span>
            <span className="block">같은 품목을 {EVOLVE_AT}번 넣으면 진화 +{EVO_BONUS}P.</span>
            <span className="block" data-testid="dex-crowd-rule">붐빌 때 넣으면 기본 점수 1.5배, 아주 붐비면 2배.</span>
            <span className="mt-1.5 block" data-testid="dex-time-rule">
              점수는 밤 {REWARD_FROM - 12}시부터 새벽 {REWARD_TO}시까지 찍은 것만 줘요. 레이드 중에는 언제나! 하룻밤 {NIGHT_CAP}개까지, 다 치운 칸은 빼고요.
            </span>
            <span className="block">같은 사진이나 집에서 내놓은 쓰레기는 점수가 없어요.</span>
            <span className="mt-1.5 block text-on-dark3">★ 개수는 찾기 어려운 정도예요. 수거함 QR까지 찍어야 도감에 올라가요.</span>
          </InfoTip>
        </div>
        <p className="mt-2 text-[12.5px] leading-snug text-on-dark2">
          숨은 희귀 <span className="text-coral">★★★</span> {rareLeft}종이 남았어!{evolvedN ? ` 진화 ${evolvedN}종 완료!` : ""}
        </p>

        {houses.length > 0 && (
          <div className="mt-3 grid grid-cols-2 gap-1 rounded-[12px] bg-white/[0.06] p-1" role="tablist" aria-label="도감 보기">
            {(["dex", "house"] as const).map((t) => (
              <button
                key={t}
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={`h-9 rounded-[9px] text-[14px] font-extrabold ${tab === t ? (t === "house" ? "bg-[#f2c14e] text-ink" : "bg-lime text-ink") : "text-on-dark2"}`}
                data-testid={`dex-tab-${t}`}
              >
                {t === "dex" ? "도감" : "본가 족보"}
              </button>
            ))}
          </div>
        )}

        {tab === "house" && houses.length > 0 ? (
          <Lineage list={houses.filter((c) => c.hopaeBrand)} rows={rows ?? []} />
        ) : (
          <>
        {GROUPS.map((g) => {
          const items = groupItems(g.id);
          const got = items.filter((c) => has(c.id)).length;
          const done = got === items.length;
          return (
            <section key={g.id} className="mt-4" data-testid={`dex-set-${g.id}`} data-done={done ? "1" : "0"} data-got={got}>
              <div className="flex items-center gap-2">
                <h2 className="text-[15px] font-extrabold text-white">{g.name}</h2>
                <span className="font-num text-[14px] text-on-dark2">
                  {got}/{items.length}
                </span>
                <span className="text-[12px] text-on-dark3">· {g.points}P</span>
                {done ? (
                  <span className="chip chip-lime ml-auto h-6 text-[12px]">
                    <Check className="h-3.5 w-3.5" /> 세트 완성 +{SET_BONUS}P
                  </span>
                ) : (
                  <span className="ml-auto text-[12px] text-on-dark3">다 모으면 +{SET_BONUS}P</span>
                )}
              </div>
              <ul className="mt-2 grid grid-cols-4 gap-1.5">
                {items.map((c) => (
                  <Cell key={c.id} c={c} got={count(c.id, "collected")} pending={count(c.id, "pending")} onOpen={() => setOpen(c)} />
                ))}
              </ul>
            </section>
          );
        })}

        <p className="mt-5 rounded-[12px] border border-dashed border-white/20 px-3 py-2.5 text-[12.5px] leading-snug text-on-dark2" data-testid="dex-other">
          정체를 알 수 없는 조각 <b className="font-num text-lime">{others}</b>개 — 도감엔 없어도 하나에 +10P!
        </p>
          </>
        )}
      </div>
      {open && <DexSheet item={open} rows={byItem[open.id] ?? []} onClose={() => setOpen(null)} />}
    </AppShell>
  );
}

function Cell({ c, got, pending, onOpen }: { c: CatalogItem; got: number; pending: number; onOpen: () => void }) {
  const st = got ? "collected" : pending ? "pending" : "empty";
  const rare = c.rarity === 3;
  const hidden = st === "empty" && rare; // 희귀 품목은 주울 때까지 정체를 숨김
  const k = KKAEBI[c.id];
  const evolved = got >= EVOLVE_AT;
  const label = st === "empty" || !k ? c.name : evolved ? k.evo : k.name;
  return (
    <li data-testid={`dex-cell-${c.id}`} data-state={st} data-evolved={evolved ? "1" : "0"}>
      <button
        onClick={onOpen}
        aria-label={hidden ? "희귀 품목 — 아직 못 모음" : `${c.name} ${label === c.name ? "" : label} — ${st === "collected" ? `수집 ${got}회` : st === "pending" ? "인증 남음" : "아직 못 모음"}`}
        className={`relative flex h-[112px] w-full flex-col items-center justify-center rounded-[12px] px-0.5 text-center ${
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
          <span className="font-num text-[24px] text-white/40">?</span>
        ) : (
          <Kkaebi
            id={c.id}
            evolved={evolved}
            look={st === "collected" ? "pure" : st === "pending" ? "lost" : "shadow"}
            className="h-[62px] w-[62px]"
            testId="dex-cell-kkaebi"
          />
        )}
        {!hidden && <span className={`mt-0.5 text-[11.5px] leading-tight font-bold ${st === "empty" ? "text-on-dark2/85" : "text-white"}`}>{label}</span>}
        <span className={`mt-0.5 text-[11px] leading-none ${hidden ? "text-coral" : st === "empty" ? "text-lime/55" : "text-lime"}`}>{stars(c.rarity)}</span>
        {c.season && st === "empty" && <span className="absolute top-1 left-1.5 text-[10px] font-bold text-coral">{c.season}</span>}
        {st === "pending" && <span className="absolute top-1 right-1.5 text-[10px] font-bold text-lime">인증 남음</span>}
        {evolved && <span className="absolute top-1 left-1 rounded-[5px] bg-lime px-1 text-[10px] leading-[15px] font-extrabold text-ink">진화</span>}
        {got > 1 && <span className="font-num absolute top-1 right-1.5 text-[11px] text-on-dark2">×{got}</span>}
      </button>
    </li>
  );
}

/** 칸 상세(아래에서 올라오는 창) */
function DexSheet({ item, rows, onClose }: { item: CatalogItem; rows: Row[]; onClose: () => void }) {
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const closeRef = useRef<HTMLButtonElement>(null);
  const got = rows.filter((r) => r.status === "collected").length;
  const pending = rows.filter((r) => r.status === "pending").length;
  const hidden = item.rarity === 3 && rows.length === 0;
  const group = GROUP_BY_ID[item.group];
  const k = KKAEBI[item.id];
  const met = rows.length > 0;
  const evolved = got >= EVOLVE_AT;
  const look = got ? "pure" : met ? "lost" : "shadow";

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
          <span className={`grid h-24 w-24 flex-none place-items-center rounded-[18px] ${hidden ? "bg-coral/15" : "bg-white/[0.06]"}`}>
            {hidden ? (
              <span className="font-num text-[34px] text-coral">?</span>
            ) : (
              <Kkaebi id={item.id} evolved={evolved} look={look} className="h-[88px] w-[88px]" testId="dex-sheet-kkaebi" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="dex-sheet-title" className="font-head text-[24px] leading-tight text-white">
              {hidden ? "희귀 품목" : met && k ? (evolved ? k.evo : k.name) : item.name}
            </h2>
            {!hidden && met && k && <p className="text-[13px] text-on-dark2">{item.name}에서 태어난 줍깨비</p>}
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {!hidden && <span className="chip chip-od h-6 text-[12px]">{item.material}</span>}
              <span className={`text-[14px] ${hidden ? "text-coral" : "text-lime"}`}>{stars(item.rarity)}</span>
              <span className="chip chip-lime h-6 text-[12.5px]" data-testid="dex-sheet-points">
                한 번에 +{item.points}P
              </span>
              {!got && <span className="chip h-6 border-[1.5px] border-lime text-[12.5px] text-lime">처음이면 +{NEW_BONUS}P</span>}
              {item.season && <span className="chip h-6 border-[1.5px] border-coral text-[12px] text-coral">{item.season} 한정</span>}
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
        {k && (
          <div className="mt-3 flex items-end gap-2" data-testid="dex-guide">
            <Guide className="h-[76px] w-[58px] flex-none" />
            <p className="flex-1 rounded-[14px] rounded-bl-[4px] bg-white px-3 py-2.5 text-[13.5px] leading-snug font-bold text-ink">
              {guideLine(item, got, met, hidden)}
            </p>
          </div>
        )}
        {k && !hidden && (
          <div
            className="mt-2.5 flex items-center gap-3 rounded-[14px] border border-white/10 bg-ink px-3 py-2"
            data-testid="dex-evo"
            data-got={Math.min(got, EVOLVE_AT)}
            data-evolved={evolved ? "1" : "0"}
          >
            <Kkaebi id={item.id} look={look} className="h-12 w-12 flex-none" />
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-bold text-on-dark2">
                진화 <b className="font-num text-lime">{Math.min(got, EVOLVE_AT)}</b>/{EVOLVE_AT} · 진화하면 +{EVO_BONUS}P
              </p>
              <div className="mt-1.5 h-1.5 rounded bg-white/15">
                <div className="h-1.5 rounded bg-lime transition-[width] duration-500" style={{ width: `${(Math.min(got, EVOLVE_AT) / EVOLVE_AT) * 100}%` }} />
              </div>
            </div>
            <span className="text-on-dark3" aria-hidden>
              →
            </span>
            <span className="relative h-12 w-12 flex-none">
              <Kkaebi id={item.id} evolved look={evolved ? "pure" : "shadow"} className="h-12 w-12" />
              {!evolved && <span className="font-num absolute inset-0 grid place-items-center text-[18px] text-white/50">?</span>}
            </span>
          </div>
        )}
        <p className="mt-3 text-[13px] text-on-dark2">
          {group.name} 세트 {groupItems(item.group).length}종을 다 모으면 +{SET_BONUS}P
        </p>
        {!hidden && item.note && (
          <p className="mt-1.5 text-[13px] text-on-dark2" data-testid="dex-sheet-note">
            버리는 법: <span className="text-white">{item.note}</span>
          </p>
        )}

        {rows.length === 0 ? (
          <p className="mt-4 rounded-[14px] border border-dashed border-white/20 px-4 py-4 text-[14.5px] leading-relaxed text-on-dark2" data-testid="dex-sheet-empty">
            {hidden
              ? `정체를 숨긴 희귀 줍깨비! 밤 골목에서 찾아 찍으면 이름이 나오고 +${item.points + NEW_BONUS}P!`
              : `아직 못 잡았어! 찍고 수거함에 넣으면 도감에 올라가요. 처음엔 +${item.points + NEW_BONUS}P!`}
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
                const late = r.status === "expired"; // 2시간이 지나 이제 인증할 수 없음
                return (
                  <li key={r.id} className="flex gap-3 rounded-[14px] border border-white/10 bg-ink px-3 py-3" data-testid="dex-record" data-status={r.status} data-gate={r.gate ?? ""}>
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
                        {done ? `${r.cells?.road ?? "골목"} · 수거함 ${r.bins?.id ?? ""}` : late ? "2시간 안에 못 넣었어요" : "아직 수거함에 안 넣었어요"}
                      </p>
                      {r.brand && (
                        <p className="mt-0.5 text-on-dark2">
                          <b className="text-lime">{displayBrand(r.brand)}</b>
                          {!!r.bounty && <span className="ml-1.5 text-[12px] font-bold text-[#f2c14e]">본가로 귀가, 사례금 +{r.bounty}P</span>}
                        </p>
                      )}
                      {!!r.blurred && <p className="mt-0.5 text-[12px] text-on-dark3">얼굴·번호판 {r.blurred}곳 가림</p>}
                    </div>
                    {done ? (
                      <span className="flex flex-col items-end gap-1 self-start">
                        <span className={`chip ${r.gate ? "chip-od" : "chip-lime"} h-7 text-[12.5px]`}>{r.gate ? GATE_SHORT[r.gate] : `+${r.points}P`}</span>
                        {!!r.bonus && (
                          <span className="text-[11px] font-bold text-lime">
                            {r.evolved ? "진화 " : ""}
                            {r.new_item ? "새 칸 " : ""}보너스 +{r.bonus}
                          </span>
                        )}
                      </span>
                    ) : late ? (
                      <span className="chip chip-od h-7 self-start text-[12px]">시간 지남</span>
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

/** 도깨비 대장 말풍선 */
function guideLine(item: CatalogItem, got: number, met: boolean, hidden: boolean) {
  const k = KKAEBI[item.id];
  if (hidden) return "이 녀석은 나도 몇 번 못 봤어. 밤 골목 깊숙한 데 숨어 있대!";
  if (!met) return `${josa(item.name, "이")} 버려진 골목엔 줍깨비가 숨어 있어. 찾아서 수거함에 넣어 줘!`;
  if (got >= EVOLVE_AT) return `${josa(k.name, "이")} ${josa(k.evo, "로")} 진화했어! ${k.evoMood}.`;
  if (!got) return `${josa(k.name, "을")} 잡았구나! ${k.mood}. 수거함에 넣어야 깨끗해져.`;
  return `${k.name}! ${k.mood}. ${josa(item.name, "을")} ${EVOLVE_AT}번 수거함에 넣으면 진화해. 지금 ${got}/${EVOLVE_AT}!`;
}

/** 본가 족보: 본가(브랜드)가 찾는 깨비 칸 — 그 본가 사례금을 받고 돌려보낸 깨비는 컬러 + 호패, 아직은 실루엣. 아래는 본가가 전하는 말(재활용 한 줄) */
function Lineage({ list, rows }: { list: BountyCampaign[]; rows: Row[] }) {
  return (
    <div data-testid="dex-houses" data-count={list.length}>
      <p className="mt-3 text-[12.5px] leading-snug text-on-dark2">본가가 찾는 깨비를 상표가 보이게 찍어 수거함에 넣으면, 호패를 찬 채로 족보에 올라가요.</p>
      {list.map((c) => {
        const mine = rows.filter((r) => r.status === "collected" && r.bounty_campaign === c.id);
        const slots = c.items.filter((id) => id in KKAEBI);
        const got = slots.filter((id) => mine.some((r) => r.item === id)).length;
        const logo = partnerOf(c.partnerId)?.logo;
        const face = slots.find((id) => mine.some((r) => r.item === id)) ?? slots[0];
        return (
          <section key={c.id} className="mt-4 rounded-[16px] border border-white/12 bg-white/[0.05] p-3" data-testid="dex-house" data-partner={c.partnerId} data-got={got}>
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-[72px] flex-none place-items-center rounded-[8px] bg-[#fffdf7] px-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- 작은 정적 로고 */}
                {logo ? <img src={logo.src} alt={c.house} className="max-h-5 w-auto max-w-full object-contain" /> : <b className="text-[11px] text-ink">{c.house}</b>}
              </span>
              <h2 className="truncate text-[15px] font-extrabold text-white">{c.house} 집안</h2>
              <span className="font-num text-[14px] text-on-dark2">
                {got}/{slots.length}
              </span>
              {got === slots.length ? (
                <span className="chip ml-auto h-6 flex-none border-[1.5px] border-[#f2c14e] text-[12px] text-[#f2c14e]" data-testid="dex-house-done">
                  족보 완성!
                </span>
              ) : (
                <span className="ml-auto flex-none text-[12px] font-bold text-[#f2c14e]">사례금 +{c.points}P</span>
              )}
            </div>
            <ul className="mt-2 grid grid-cols-5 gap-1.5">
              {slots.map((id) => {
                const has = mine.some((r) => r.item === id);
                return (
                  <li
                    key={id}
                    className={`relative flex h-[92px] flex-col items-center justify-center rounded-[10px] ${has ? "border border-[#f2c14e]/50 bg-[#f2c14e]/[0.08]" : "border border-dashed border-white/20"}`}
                    data-testid="dex-house-slot"
                    data-item={id}
                    data-state={has ? "got" : "empty"}
                  >
                    <Kkaebi id={id} look={has ? "pure" : "shadow"} className="h-[50px] w-[50px]" />
                    <span className={`mt-0.5 text-[10.5px] leading-tight font-bold ${has ? "text-white" : "text-on-dark2/80"}`}>{KKAEBI[id].name}</span>
                    {has && <Hopae label={c.house} size="sm" className="top-[20px] right-[1px]" testId="dex-house-hopae" />}
                  </li>
                );
              })}
            </ul>
            {c.line && face && (
              <div className="mt-3 flex items-center gap-2.5 rounded-[12px] bg-[#f4e9d2] px-3 py-2.5 text-[#2b1d10]" data-testid="dex-house-line">
                <Kkaebi id={face} look={got ? "pure" : "shadow"} className="h-12 w-12 flex-none" />
                <p className="text-[13px] leading-snug font-extrabold">
                  &ldquo;{c.line}&rdquo;
                  <span className="mt-0.5 block text-[11px] font-bold opacity-60">{c.house} 본가가 전하는 말</span>
                </p>
              </div>
            )}
          </section>
        );
      })}
      <p className="mt-3 text-[11.5px] text-on-dark3">본가와 사례금은 시연용 예시예요. {FICTION_NOTE}.</p>
    </div>
  );
}
