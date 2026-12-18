"use client";
// 골목 쿠폰 지갑 — 모은 포인트를 달빛야장 골목 가게 쿠폰으로(기획안 해법 ③ 리턴 루프). 쿠폰 번호를 가게에 보여 주면 가게(상인 화면)가 사용 처리.
// 가게는 시연용 가상 가게(이름만 가상, 골목·업종·위치는 실제 인허가 — lib/shops.ts).
// 화면 순서: 포인트(다음 혜택까지 막대) → 내 쿠폰(표) → 가게 목록(사진 · 내가 켠 골목 먼저). 가게를 누르면 아래 창에서 혜택을 고르고 한 번에 받는다.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CookingPot, Navigation, Ticket, TicketPercent, X } from "lucide-react";
import AppShell from "@/components/app/AppShell";
import InfoTip from "@/components/InfoTip";
import { useMe } from "@/lib/me";
import { COST, SHOPS, SHOP_BY_ID, SHOP_ROADS, shopPhoto, shopThumb, shopWalkUrl, walkMin, type Coupon, type Shop, type Wallet } from "@/lib/shops";
import { audioOn, sfx, unlock } from "@/lib/sfx";
import { api } from "@/lib/supabase/browser";
import { FOOD_AT } from "@/lib/sources";

const POLL_MS = 4000;
const uuid = () => crypto.randomUUID?.() ?? "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16));

export default function WalletView() {
  const { me } = useMe();
  const [w, setW] = useState<Wallet | null>(null);
  const [open, setOpen] = useState<string | null>(null); // 혜택을 고르는 중인 가게
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ key: number; text: string } | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [filter, setFilter] = useState("all"); // all · lit · 골목 이름
  const prevUsed = useRef<Set<string> | null>(null);
  const seq = useRef(0); // 알림 번호(같은 글이어도 다시 뜨게)
  const page = useRef<HTMLDivElement>(null);
  const rev = useRef(0); // 쿠폰을 받은 뒤, 그 전에 떠난 다시 읽기가 옛 내용으로 덮지 않게
  const ask = useRef<{ key: string; id: string } | null>(null); // 답을 못 받은 요청 — 다시 눌러도 같은 번호

  const fetchWallet = () => {
    const n = rev.current;
    return api<Wallet>("/api/wallet").then((r) => (r.ok && n === rev.current ? r.data : null));
  };
  const apply = useCallback((d: Wallet | null) => {
    if (!d) return;
    setW(d);
    // 가게가 방금 사용 처리한 쿠폰이 있으면 축하
    const used = new Set(d.coupons.filter((c) => c.status === "used").map((c) => c.id));
    if (prevUsed.current && [...used].some((id) => !prevUsed.current!.has(id))) {
      setToast({ key: ++seq.current, text: "사용 완료! 맛있게 드세요" });
      if (audioOn()) sfx.coin();
    }
    prevUsed.current = used;
  }, []);

  useEffect(() => {
    if (!me) return;
    let alive = true;
    let t: ReturnType<typeof setTimeout> | null = null;
    const load = () =>
      fetchWallet().then((d) => {
        if (!alive) return;
        if (d) apply(d);
        else t = setTimeout(load, 3000); // 못 읽으면 다시(0P 로 보이지 않게)
      });
    load();
    return () => {
      alive = false;
      if (t) clearTimeout(t);
    };
  }, [me, apply]);
  // 안 쓴 쿠폰이 있으면 가게 사용 처리를 기다리며 다시 읽기
  const hasActive = !!w?.coupons.some((c) => c.status === "active");
  useEffect(() => {
    if (!hasActive) return;
    const t = setInterval(() => document.visibilityState === "visible" && fetchWallet().then(apply), POLL_MS);
    return () => clearInterval(t);
  }, [hasActive, apply]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  async function take(shop: string, offer: string) {
    const key = `${shop}:${offer}`;
    if (ask.current?.key !== key) ask.current = { key, id: uuid() };
    const id = ask.current.id;
    setBusy(true);
    const sent = api<{ coupon: { id: string; code: string }; wallet: Wallet | null; message?: string }>("/api/wallet", {
      method: "POST",
      body: JSON.stringify({ shop, offer, request: id }),
    });
    unlock("coin"); // 요청을 먼저 보내고
    const r = await sent;
    rev.current++;
    // 응답이 끊겼어도 서버는 만들었을 수 있다 — 지갑을 다시 읽어 확인
    const now = r.ok && r.data.wallet ? r.data.wallet : r.ok || r.status === 0 ? await fetchWallet() : null;
    const got = r.ok ? r.data.coupon.id : (now?.coupons.find((c) => c.request_id === id)?.id ?? null);
    setBusy(false);
    if (now) apply(now);
    if (r.status !== 0 || got) ask.current = null;
    if (!got) return setToast({ key: ++seq.current, text: r.data.message || "쿠폰을 못 받았어요" }); // 창은 그대로 — 다시 누를 수 있게
    setOpen(null);
    setFresh(got);
    setToast({ key: ++seq.current, text: "쿠폰 받았다! 가게에 번호를 보여 줘요" });
    if (audioOn()) sfx.coin();
    page.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  const bal = w?.balance ?? 0;
  const coupons = [...(w?.coupons ?? [])].sort((a, b) => Number(a.status === "used") - Number(b.status === "used"));
  const active = coupons.filter((c) => c.status === "active");
  const used = coupons.filter((c) => c.status === "used");

  // 내가 켠 골목의 가게 먼저(최근에 치운 칸부터), 나머지는 방금 쓴 수거함에서 가까운 순
  const cells = w?.cells ?? [];
  const list = SHOPS.map((s) => ({ s, lit: cells.indexOf(s.cell), min: walkMin(cells[0], s) })).sort(
    (a, b) => Number(b.lit >= 0) - Number(a.lit >= 0) || (a.lit >= 0 ? a.lit - b.lit : 0) || (a.min ?? 0) - (b.min ?? 0),
  );
  const anyLit = list.some((x) => x.lit >= 0);
  const on = filter === "lit" && !anyLit ? "all" : filter;
  const shown = list.filter((x) => on === "all" || (on === "lit" ? x.lit >= 0 : x.s.road === on));
  const sheet = open ? list.find((x) => x.s.id === open) : undefined;

  return (
    <AppShell me={me}>
      <div ref={page} className="h-full overflow-y-auto px-4 pb-8" data-testid="wallet-page" data-ready={w ? "1" : "0"} data-balance={bal}>
        <div className="mx-auto w-full max-w-[560px]">
          <div className="flex items-center gap-2 pt-1">
            <Ticket className="h-5 w-5 text-lime" />
            <h1 className="font-head text-[20px] text-white">골목 쿠폰</h1>
          </div>

          <Balance w={w} />

          {/* 내 쿠폰 */}
          {coupons.length > 0 && (
            <section className="mt-5" data-testid="wallet-coupons">
              <h2 className="text-[16px] font-extrabold text-white">내 쿠폰</h2>
              <ul className="mt-2.5 flex flex-col gap-2.5">
                {active.map((c) => (
                  <TicketCard key={c.id} c={c} fresh={c.id === fresh} />
                ))}
                {used.map((c) => (
                  <UsedCard key={c.id} c={c} />
                ))}
              </ul>
            </section>
          )}

          {/* 가게 */}
          <section className="mt-6" data-testid="wallet-shops">
            <div className="flex items-center gap-1.5">
              <h2 className="text-[16px] font-extrabold text-white">달빛야장 골목 가게</h2>
              <span className="chip chip-od h-6 text-[11.5px]">가상 가게</span>
              <InfoTip label="가상 가게 안내" test="wallet-shops-info">
                시연용으로 지어낸 가게예요. 골목과 업종, 위치는 {FOOD_AT}에 내려받은 건대맛의거리 실제 음식점 인허가 데이터를 따랐어요. 걷는 시간은 내가 마지막으로 쓴 수거함 골목에서 잰 어림값이에요.
              </InfoTip>
            </div>
            <p className="mt-1 text-[13.5px] text-on-dark2">
              어느 가게나 <b className="text-on-dark">{COST.discount}P면 1,000원 할인</b>, {COST.treat}P면 메뉴 하나!
            </p>
            <div className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]" role="radiogroup" aria-label="가게 거르기">
              {[["all", "전체"], ...(anyLit ? [["lit", "내가 켠 골목"]] : []), ...SHOP_ROADS.map((r) => [r, r])].map(([id, label]) => (
                <button
                  key={id}
                  role="radio"
                  aria-checked={on === id}
                  onClick={() => setFilter(id)}
                  className="flex h-11 flex-none items-center"
                  data-testid={`shop-filter-${id}`}
                >
                  <span className={`flex h-9 items-center rounded-full px-3.5 text-[13.5px] font-bold whitespace-nowrap ${on === id ? "bg-on-dark text-ink" : "border border-white/20 text-on-dark2"}`}>{label}</span>
                </button>
              ))}
            </div>
            <ul className="mt-2">
              {shown.map(({ s, lit, min }) => {
                const ok = bal >= COST.discount;
                return (
                  <li key={s.id} className="border-t border-white/10 first:border-t-0" data-testid={`shop-${s.id}`} data-lit={lit >= 0 ? "1" : "0"}>
                    <button onClick={() => setOpen(s.id)} className="grid w-full grid-cols-[88px_1fr_auto] items-center gap-3 py-2.5 text-left" data-testid={`shop-open-${s.id}`}>
                      <span className="relative block aspect-square overflow-hidden rounded-[13px] bg-ink3">
                        {/* eslint-disable-next-line @next/next/no-img-element -- 작은 정적 webp */}
                        <img src={shopThumb(s.id)} alt="" loading="lazy" className="h-full w-full object-cover" />
                        {lit >= 0 && <span className="absolute inset-x-0 bottom-0 bg-lime py-[3px] text-center text-[11.5px] font-extrabold text-ink">내가 켠 골목</span>}
                      </span>
                      <span className="min-w-0">
                        <b className="block truncate text-[16.5px] font-extrabold text-white">{s.name}</b>
                        <span className="block truncate text-[13px] text-on-dark2">{min === null ? `${s.kind}, ${s.road}` : `${s.kind}, 걸어서 ${min}분`}</span>
                        <span className="mt-1 flex items-baseline gap-1.5 text-[13.5px] font-bold text-on-dark">
                          <span className="truncate">{s.offers[1].label}</span>
                          <span className={`font-num flex-none ${bal >= COST.treat ? "text-lime" : "text-on-dark3"}`}>{s.offers[1].cost}P</span>
                        </span>
                      </span>
                      <span className={`grid h-10 min-w-[64px] place-items-center rounded-[11px] px-2.5 text-[13.5px] font-extrabold whitespace-nowrap ${ok ? "bg-lime text-ink" : "border border-white/20 text-on-dark2"}`}>
                        {!w ? "…" : ok ? "받기" : `${COST.discount - bal}P 더`}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {w && w.earned === 0 && (
            <Link href="/capture" className="mt-5 flex h-12 items-center justify-center rounded-[12px] bg-lime text-[15px] font-extrabold text-ink">
              먼저 쓰레기를 주워 포인트를 모아요!
            </Link>
          )}
        </div>
      </div>

      {sheet && w && <OfferSheet key={sheet.s.id} shop={sheet.s} min={sheet.min} bal={bal} busy={busy} onTake={(o) => take(sheet.s.id, o)} onClose={() => setOpen(null)} />}

      {toast && (
        <p
          key={toast.key}
          className="feed-in pointer-events-none fixed inset-x-4 bottom-[84px] z-50 mx-auto max-w-[528px] rounded-[14px] bg-lime px-4 py-3 text-center text-[15px] font-extrabold text-ink shadow-[0_8px_24px_rgba(4,7,14,0.5)]"
          role="status"
          data-testid="wallet-toast"
        >
          {toast.text}
        </p>
      )}
    </AppShell>
  );
}

/** 쓸 수 있는 포인트 + 다음 혜택까지 막대(50P 할인 · 150P 메뉴) */
function Balance({ w }: { w: Wallet | null }) {
  const bal = w?.balance ?? 0;
  const next = bal >= COST.treat ? "메뉴 하나도 받을 수 있어요!" : bal >= COST.discount ? `메뉴까지 ${COST.treat - bal}P 남았어요` : `1,000원 할인까지 ${COST.discount - bal}P 남았어요`;
  const mark = (COST.discount / COST.treat) * 100;
  const stop = (on: boolean) => `absolute top-1/2 grid h-[26px] w-[26px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-ink2 ${on ? "bg-lime text-ink" : "bg-ink3 text-on-dark3"}`;
  return (
    <section className="mt-3 rounded-[16px] bg-ink2 px-4 pt-3.5 pb-3">
      <p className="flex items-center gap-1 text-[13px] font-bold text-on-dark2">
        쓸 수 있는 포인트
        <InfoTip label="포인트 안내" title="포인트" test="wallet-info">
          수거함까지 넣은 줍기 점수를 모아 쓰는 거예요. 지금까지 {w?.earned ?? 0}P를 모아 {w?.spent ?? 0}P를 썼어요. 쿠폰으로 바꿔도 리그 점수는 그대로예요.
          쿠폰 값은 후원 기업이 가게에 대신 내요.
        </InfoTip>
      </p>
      <div className="mt-1 flex items-end justify-between gap-3">
        <p className="font-num text-[36px] leading-none text-lime" data-testid="wallet-balance">
          {w ? bal.toLocaleString() : "…"}
          <small className="ml-1 text-[17px]">P</small>
        </p>
        <p className="text-right text-[14px] leading-snug font-bold text-on-dark" data-testid="wallet-next">
          {w ? next : ""}
        </p>
      </div>
      <div className="relative mt-4 mr-3.5 h-2 rounded-full bg-ink3" aria-hidden>
        <span className="absolute inset-y-0 left-0 rounded-full bg-lime transition-[width] duration-500" style={{ width: `${Math.min(100, (bal / COST.treat) * 100)}%` }} />
        <span className={stop(bal >= COST.discount)} style={{ left: `${mark}%` }}>
          <TicketPercent className="h-3.5 w-3.5" />
        </span>
        <span className={stop(bal >= COST.treat)} style={{ left: "100%" }}>
          <CookingPot className="h-3.5 w-3.5" />
        </span>
      </div>
      <div className="relative mt-2.5 h-[17px] text-[12px] text-on-dark2">
        <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `calc(${mark}% - ${(14 * mark) / 100}px)` }}>
          {COST.discount}P 할인
        </span>
        <span className="absolute right-0 whitespace-nowrap">{COST.treat}P 메뉴</span>
      </div>
    </section>
  );
}

const offerLabel = (c: Coupon) => c.offer.split(" · ").slice(1).join(" · ") || c.offer;

/** 안 쓴 쿠폰 — 사진 · 번호 · 길찾기가 한 장에(가운데가 파인 표 모양) */
function TicketCard({ c, fresh }: { c: Coupon; fresh: boolean }) {
  const shop = SHOP_BY_ID[c.shop_id];
  return (
    <li className={`wallet-ticket grid grid-cols-[var(--photo)_minmax(0,1fr)] overflow-hidden rounded-[16px] bg-lime text-ink ${fresh ? "feed-in" : ""}`} data-testid="wallet-coupon" data-status="active" data-code={c.code}>
      {/* eslint-disable-next-line @next/next/no-img-element -- 작은 정적 webp */}
      <span className="relative bg-ink3">{shop && <img src={shopThumb(shop.id)} alt="" className="absolute inset-0 h-full w-full object-cover" />}</span>
      <div className="min-w-0 border-l-2 border-dashed border-ink/30 py-3 pr-3.5 pl-4 max-[359px]:pr-3 max-[359px]:pl-3.5">
        <p className="flex items-baseline justify-between gap-2 text-[14.5px]">
          <b className="truncate font-extrabold">{shop?.name ?? c.shop_id}</b>
          <span className="flex-none truncate text-[13px] font-bold text-ink/75">{offerLabel(c)}</span>
        </p>
        <p className="font-num mt-1.5 text-[32px] leading-none tracking-[0.1em] max-[359px]:text-[27px] max-[359px]:tracking-[0.06em]" data-testid="wallet-code">
          {c.code}
        </p>
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="min-w-0 text-[12.5px] leading-tight font-bold text-ink/80">
            {shop?.road}
            <br />
            번호를 보여 주세요!
          </span>
          {shop && (
            <a
              href={shopWalkUrl(shop)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-10 flex-none items-center gap-1 rounded-[10px] bg-ink px-3 text-[13px] font-extrabold text-white"
              data-testid="wallet-go"
            >
              <Navigation className="h-3.5 w-3.5" aria-hidden /> <span className="max-[359px]:sr-only">길찾기</span>
            </a>
          )}
        </div>
      </div>
    </li>
  );
}

function UsedCard({ c }: { c: Coupon }) {
  const shop = SHOP_BY_ID[c.shop_id];
  return (
    <li className="flex items-center gap-3 rounded-[14px] bg-white/[0.05] px-3 py-2.5" data-testid="wallet-coupon" data-status="used" data-code={c.code}>
      {/* eslint-disable-next-line @next/next/no-img-element -- 작은 정적 webp */}
      <span className="h-10 w-10 flex-none overflow-hidden rounded-[9px] bg-ink3">{shop && <img src={shopThumb(shop.id)} alt="" className="h-full w-full object-cover opacity-70" />}</span>
      <span className="min-w-0">
        <b className="block truncate text-[14.5px] text-on-dark">{shop?.name ?? c.shop_id}</b>
        <span className="block truncate text-[12.5px] text-on-dark2">{offerLabel(c)}</span>
      </span>
      <span className="ml-auto flex flex-none items-center gap-1 text-[13px] font-bold text-lime">
        <Check className="h-4 w-4" /> 사용 완료
      </span>
    </li>
  );
}

/** 혜택 고르는 아래 창 — 무엇을 얼마에 받고 얼마가 남는지 보고 한 번에 받는다 */
function OfferSheet({ shop, min, bal, busy, onTake, onClose }: { shop: Shop; min: number | null; bal: number; busy: boolean; onTake: (offer: string) => void; onClose: () => void }) {
  const [pick, setPick] = useState<string | null>(() => shop.offers.find((o) => o.cost <= bal)?.id ?? null);
  const sel = shop.offers.find((o) => o.id === pick && o.cost <= bal) ?? null;
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    // 창이 열린 동안 탭 키가 뒤 화면으로 새지 않게 · 위아래 키로 혜택 고르기
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close.current();
      const all = [...(box.current?.querySelectorAll<HTMLElement>("button:not([disabled])") ?? [])];
      if (e.key === "Tab" && all.length) {
        const i = all.indexOf(document.activeElement as HTMLElement);
        const next = e.shiftKey ? (i <= 0 ? all.length - 1 : i - 1) : i === all.length - 1 ? 0 : i + 1;
        e.preventDefault();
        all[next].focus();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const radios = all.filter((x) => x.getAttribute("role") === "radio");
        if (!radios.length) return;
        const i = radios.indexOf(document.activeElement as HTMLElement);
        const x = radios[(i + (e.key === "ArrowDown" ? 1 : -1) + radios.length) % radios.length];
        e.preventDefault();
        x.focus();
        x.click();
      }
    };
    addEventListener("keydown", key);
    return () => {
      removeEventListener("keydown", key);
      before?.focus?.();
    };
  }, []);
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end" data-testid="wallet-sheet" data-shop={shop.id}>
      <button className="sheet-dim absolute inset-0 cursor-default bg-[#05080e]/65" onClick={onClose} tabIndex={-1} aria-label="닫기" />
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={`${shop.name} 쿠폰 고르기`}
        tabIndex={-1}
        className="sheet-up relative mx-auto max-h-[92dvh] w-full max-w-[560px] overflow-y-auto rounded-t-[24px] bg-ink2 pb-[env(safe-area-inset-bottom)] outline-none"
      >
        <div className="relative h-[min(200px,28dvh)]">
          {/* eslint-disable-next-line @next/next/no-img-element -- 작은 정적 webp */}
          <img src={shopPhoto(shop.id)} alt={shop.offers[1].label} className="h-full w-full object-cover" />
          <span className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-ink2 to-transparent" />
          <span className="absolute top-2.5 left-1/2 h-1.5 w-11 -translate-x-1/2 rounded-full bg-white/70 shadow-[0_1px_4px_rgba(0,0,0,0.5)]" aria-hidden />
          <button onClick={onClose} className="absolute top-3 right-3 grid h-11 w-11 place-items-center rounded-full bg-ink/70 text-white" aria-label="닫기" data-testid="wallet-sheet-close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="relative -mt-3 px-5 pb-5">
          <h3 className="font-head text-[25px] text-white">{shop.name}</h3>
          <p className="mt-0.5 text-[14px] text-on-dark2">{min === null ? `${shop.kind}, ${shop.road}` : `${shop.road}, 걸어서 ${min}분`}</p>
          <div className="mt-4 grid gap-2.5" role="radiogroup" aria-label="혜택">
            {shop.offers.map((o) => {
              const short = o.cost - bal;
              const chosen = sel?.id === o.id;
              return (
                <button
                  key={o.id}
                  role="radio"
                  aria-checked={chosen}
                  disabled={busy || short > 0}
                  onClick={() => setPick(o.id)}
                  className={`grid min-h-[52px] w-full grid-cols-[20px_1fr_auto] items-center gap-3 rounded-[13px] border-[1.5px] px-4 text-left text-[15.5px] font-bold ${chosen ? "border-lime text-white" : short > 0 ? "border-white/10 text-on-dark2" : "border-white/20 text-on-dark"}`}
                  data-testid={`offer-${shop.id}-${o.id}`}
                >
                  <span className={`h-5 w-5 rounded-full ${chosen ? "border-[6px] border-lime" : "border-2 border-white/30"}`} />
                  <span className="truncate">{o.label}</span>
                  <span className={short > 0 ? "text-[13.5px] text-coral" : "font-num text-[16px] text-lime"}>{short > 0 ? `${short}P 더 모으기` : `${o.cost}P`}</span>
                </button>
              );
            })}
          </div>
          <button
            disabled={busy || !sel}
            onClick={() => sel && onTake(sel.id)}
            className="mt-4 h-[54px] w-full rounded-[13px] bg-lime text-[17px] font-extrabold text-ink disabled:bg-ink3 disabled:text-on-dark3"
            data-testid="wallet-take"
          >
            {busy ? "받는 중…" : sel ? `${sel.cost}P로 쿠폰 받기` : `${shop.offers[0].cost - bal}P 더 모으면 받을 수 있어요`}
          </button>
          <p className="mt-2 text-center text-[13px] text-on-dark2">
            {sel ? `받고 나면 ${(bal - sel.cost).toLocaleString()}P가 남아요. 리그 순위는 그대로!` : "쿠폰 값은 후원 기업이 가게에 대신 내요"}
          </p>
        </div>
      </div>
    </div>
  );
}
