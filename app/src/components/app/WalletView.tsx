"use client";
// 골목 쿠폰 지갑 — 모은 포인트를 달빛야장 골목 가게 쿠폰으로(기획안 해법 ③ 리턴 루프). 쿠폰 번호를 가게에 보여 주면 가게(상인 화면)가 사용 처리.
// 가게는 시연용 가상 가게(이름만 가상, 골목·업종·위치는 실제 인허가 — lib/shops.ts). 받기는 두 번 눌러 확인(실수로 포인트가 빠지지 않게).
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Store, Ticket } from "lucide-react";
import AppShell from "@/components/app/AppShell";
import InfoTip from "@/components/InfoTip";
import { useMe } from "@/lib/me";
import { SHOPS, SHOP_BY_ID, SHOP_ROADS, won, type Coupon, type Wallet } from "@/lib/shops";
import { api } from "@/lib/supabase/browser";

const POLL_MS = 4000;

export default function WalletView() {
  const { me } = useMe();
  const [w, setW] = useState<Wallet | null>(null);
  const [ask, setAsk] = useState<string | null>(null); // 한 번 누른 혜택(두 번째에 받기)
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ key: number; text: string } | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const prevUsed = useRef<Set<string> | null>(null);
  const seq = useRef(0); // 알림 번호(같은 글이어도 다시 뜨게)

  const fetchWallet = () => api<Wallet>("/api/wallet").then((r) => (r.ok ? r.data : null));
  const apply = useCallback((d: Wallet | null) => {
    if (!d) return;
    setW(d);
    // 가게가 방금 사용 처리한 쿠폰이 있으면 축하
    const used = new Set(d.coupons.filter((c) => c.status === "used").map((c) => c.id));
    if (prevUsed.current && [...used].some((id) => !prevUsed.current!.has(id))) setToast({ key: ++seq.current, text: "사용 완료! 맛있게 드세요" });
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
    if (ask !== key) return setAsk(key);
    setBusy(true);
    const r = await api<{ coupon: { id: string; code: string }; wallet: Wallet | null; message?: string }>("/api/wallet", {
      method: "POST",
      body: JSON.stringify({ shop, offer }),
    });
    setBusy(false);
    setAsk(null);
    if (!r.ok) return setToast({ key: ++seq.current, text: r.data.message || "쿠폰을 못 받았어요" });
    if (r.data.wallet) setW(r.data.wallet);
    else void fetchWallet().then(apply);
    setFresh(r.data.coupon.id);
    setToast({ key: ++seq.current, text: "쿠폰 받았다! 가게에 번호를 보여 줘요" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const bal = w?.balance ?? 0;
  const coupons = [...(w?.coupons ?? [])].sort((a, b) => Number(a.status === "used") - Number(b.status === "used"));

  return (
    <AppShell me={me}>
      <div className="h-full overflow-y-auto px-4 pb-8" data-testid="wallet-page" data-ready={w ? "1" : "0"} data-balance={bal}>
        <div className="flex items-center gap-2 pt-1">
          <Ticket className="h-5 w-5 text-lime" />
          <h1 className="font-head text-[20px] text-white">골목 쿠폰</h1>
        </div>

        {/* 쓸 수 있는 포인트 */}
        <section className="glass mt-3 rounded-[18px] px-4 py-3.5">
          <p className="flex items-center gap-1 text-[13px] font-bold text-on-dark2">
            쓸 수 있는 포인트
            <InfoTip label="포인트 안내" title="포인트" test="wallet-info">
              수거함까지 넣은 줍기 점수를 모아 쓰는 거예요. 지금까지 {w?.earned ?? 0}P를 모아 {w?.spent ?? 0}P를 썼어요. 쿠폰으로 바꿔도 크루 순위 점수는 그대로예요.
              쿠폰 값은 후원 기업이 가게에 대신 내요.
            </InfoTip>
          </p>
          <p className="font-num mt-0.5 text-[40px] leading-none text-lime" data-testid="wallet-balance">
            {w ? bal.toLocaleString() : "…"}
            <small className="ml-1 text-[18px]">P</small>
          </p>
          <p className="mt-1.5 text-[13px] text-on-dark2">모은 포인트로 골목 가게에서 한턱!</p>
        </section>

        {/* 내 쿠폰 */}
        {coupons.length > 0 && (
          <section className="mt-4" data-testid="wallet-coupons">
            <h2 className="text-[15px] font-extrabold text-white">내 쿠폰</h2>
            <ul className="mt-2 flex flex-col gap-2">
              {coupons.map((c) => (
                <CouponCard key={c.id} c={c} fresh={c.id === fresh} />
              ))}
            </ul>
          </section>
        )}

        {/* 가게 */}
        <section className="mt-5" data-testid="wallet-shops">
          <div className="flex items-center gap-1.5">
            <h2 className="text-[15px] font-extrabold text-white">달빛야장 골목 가게</h2>
            <span className="chip chip-od h-6 text-[11.5px]">가상 가게</span>
            <InfoTip label="가상 가게 안내" test="wallet-shops-info">
              시연용으로 지어낸 가게 이름이에요. 골목과 업종, 위치는 건대맛의거리 실제 음식점 인허가 데이터를 따랐어요.
            </InfoTip>
          </div>
          {SHOP_ROADS.map((road) => (
            <div key={road} className="mt-3">
              <p className="text-[12.5px] font-bold text-on-dark3">{road}</p>
              <ul className="mt-1.5 flex flex-col gap-2">
                {SHOPS.filter((s) => s.road === road).map((s) => (
                  <li key={s.id} className="rounded-[14px] border border-white/10 bg-white/[0.05] px-3.5 py-3" data-testid={`shop-${s.id}`}>
                    <p className="flex items-center gap-1.5">
                      <Store className="h-4 w-4 flex-none text-lime" />
                      <b className="text-[15.5px] text-white">{s.name}</b>
                      <span className="text-[12px] text-on-dark3">{s.kind}</span>
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {s.offers.map((o) => {
                        const key = `${s.id}:${o.id}`;
                        const short = o.cost - bal;
                        const confirm = ask === key;
                        return (
                          <button
                            key={o.id}
                            disabled={busy || short > 0}
                            onClick={() => take(s.id, o.id)}
                            className={`flex min-h-[52px] flex-col items-start justify-center rounded-[11px] px-3 py-1.5 text-left text-[13px] font-bold disabled:opacity-45 ${
                              confirm ? "bg-coral text-white" : "border border-white/20 text-on-dark"
                            }`}
                            data-testid={`offer-${s.id}-${o.id}`}
                          >
                            <span className="truncate">{confirm ? `${o.cost}P 쓰고 받기!` : o.label}</span>
                            <span className={`font-num text-[12px] ${confirm ? "text-white/85" : "text-lime"}`}>
                              {short > 0 ? `${short}P 더 모으면!` : confirm ? "한 번 더 누르면 받아요" : `${o.cost}P`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        {w && w.earned === 0 && (
          <Link href="/capture" className="mt-5 flex h-12 items-center justify-center rounded-[12px] bg-lime text-[15px] font-extrabold text-ink">
            먼저 쓰레기를 주워 포인트를 모아요!
          </Link>
        )}
      </div>

      {toast && (
        <p
          key={toast.key}
          className="feed-in pointer-events-none fixed inset-x-4 bottom-[84px] z-30 rounded-[14px] bg-lime px-4 py-3 text-center text-[15px] font-extrabold text-ink shadow-[0_8px_24px_rgba(4,7,14,0.5)]"
          role="status"
          data-testid="wallet-toast"
        >
          {toast.text}
        </p>
      )}
    </AppShell>
  );
}

function CouponCard({ c, fresh }: { c: Coupon; fresh: boolean }) {
  const shop = SHOP_BY_ID[c.shop_id];
  const used = c.status === "used";
  return (
    <li
      className={`rounded-[16px] px-4 py-3 ${used ? "border border-white/10 bg-white/[0.03] opacity-60" : "border-2 border-lime bg-lime/10"} ${fresh ? "feed-in" : ""}`}
      data-testid="wallet-coupon"
      data-status={c.status}
      data-code={c.code}
    >
      <div className="flex items-center gap-2">
        <b className="truncate text-[15px] text-white">{shop?.name ?? c.shop_id}</b>
        <span className="truncate text-[13px] text-on-dark2">{c.offer.split(" · ").slice(1).join(" · ") || c.offer}</span>
        {used && (
          <span className="ml-auto flex flex-none items-center gap-1 text-[12.5px] font-bold text-lime">
            <Check className="h-4 w-4" /> 사용 완료
          </span>
        )}
      </div>
      {!used && (
        <>
          <p className="font-num mt-1.5 text-[34px] leading-none tracking-[0.18em] text-lime" data-testid="wallet-code">
            {c.code}
          </p>
          <p className="mt-1 text-[12.5px] text-on-dark2">
            {shop?.road ?? ""} {shop?.name ?? ""}에서 이 번호를 보여 주세요! <span className="text-on-dark3">({won(c.value_won)} 상당)</span>
          </p>
        </>
      )}
    </li>
  );
}
