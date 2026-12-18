"use client";
// 상인 화면(기획안 4-1 '상인 화면' · 해법 ③): 손님이 보여 준 쿠폰 번호로 사용 처리 · 이번 달 줍파민 손님·정산 예정 금액.
// 운영 암호 뒤(시연에선 운영자가 가게 역할, 실제 서비스면 가게마다 로그인). 가게는 시연용 가상 가게(lib/shops.ts). 5초마다 현황 다시 읽기.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Check, LogOut, X } from "lucide-react";
import InfoTip from "@/components/InfoTip";
import { adminCall as call } from "@/lib/admin-call";
import { audioOn, sfx, unlock } from "@/lib/sfx";
import { SHOPS, SHOP_BY_ID, shopThumb, won, type ShopStats } from "@/lib/shops";
import { FOOD_AT } from "@/lib/sources";

const KEY = "jupamin-admin";
const POLL_MS = 5000;

const kst = (iso: string) =>
  new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Seoul" }).format(new Date(iso));

export default function ShopView() {
  const router = useRouter();
  const sp = useSearchParams();
  const sid = SHOP_BY_ID[sp.get("s") ?? ""] ? sp.get("s")! : SHOPS[0].id;
  const shop = SHOP_BY_ID[sid];
  const [code, setCode] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [statsRaw, setStats] = useState<ShopStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [num, setNum] = useState("");
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const fetchStats = useCallback((k: string) => call<ShopStats>(k, `/api/shop?s=${sid}`), [sid]);
  const locked = useRef(false); // 잠근 뒤 늦게 온 응답이 다시 열지 않게
  const apply = useCallback((k: string, r: Awaited<ReturnType<typeof fetchStats>>) => {
    if (locked.current) return;
    if (r.status === 401) {
      sessionStorage.removeItem(KEY);
      setCode(null);
      setError(r.data.message || "운영 암호가 맞지 않아요");
      return;
    }
    if (!r.ok) return setError(r.data.message || "불러오지 못했어요");
    sessionStorage.setItem(KEY, k);
    setCode(k);
    setError(null);
    setStats(r.data);
  }, []);
  useEffect(() => {
    const saved = sessionStorage.getItem(KEY);
    if (saved) fetchStats(saved).then((r) => apply(saved, r));
  }, [fetchStats, apply]);
  useEffect(() => {
    if (!code) return;
    const t = setInterval(() => document.visibilityState === "visible" && fetchStats(code).then((r) => apply(code, r)), POLL_MS);
    return () => clearInterval(t);
  }, [code, fetchStats, apply]);

  async function redeem() {
    if (!code) return;
    setBusy(true);
    const sent = call<{ offer: string; value_won: number }>(code, "/api/shop", { method: "POST", body: JSON.stringify({ shop: sid, code: num }) });
    unlock("coin"); // 요청을 먼저 보내고
    const r = await sent;
    setBusy(false);
    // 가게 이름은 위에 있으니 혜택만(정산 금액이 혜택 글과 다를 때만 덧붙임 — 예: '콘치즈 한 접시 · 정산 3,000원')
    const label = r.ok ? r.data.offer.split(" · ").slice(1).join(" · ") || r.data.offer : "";
    const extra = r.ok && !label.includes(won(r.data.value_won)) ? ` · 정산 ${won(r.data.value_won)}` : "";
    setResult(r.ok ? { ok: true, text: label + extra } : { ok: false, text: r.data.message || "사용 처리를 못 했어요" });
    if (r.ok) {
      if (audioOn()) sfx.coin();
      setNum("");
      fetchStats(code).then((x) => apply(code, x));
    }
  }

  // 가게를 바꾼 직후 이전 가게 숫자가 보이지 않게: 지금 고른 가게의 현황일 때만
  const stats = statsRaw?.shop === sid ? statsRaw : null;

  if (!code) {
    return (
      <main className="grid min-h-dvh place-items-center bg-ink2 px-5" data-testid="shop-page" data-auth="0">
        <form
          className="w-full max-w-sm rounded-[18px] border border-white/10 bg-ink p-6"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            locked.current = false;
            const k = input.trim();
            apply(k, await fetchStats(k));
            setBusy(false);
          }}
        >
          <h1 className="font-head text-[26px] text-white">상인 화면</h1>
          <p className="mt-1 text-[14px] text-on-dark2">운영 암호를 넣어 주세요</p>
          <input
            type="password"
            autoComplete="current-password"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="운영 암호"
            className="mt-5 h-12 w-full rounded-[11px] border border-white/20 bg-ink2 px-4 text-[16px] text-white outline-none focus:border-lime"
            data-testid="shop-code"
          />
          {error && (
            <p className="mt-2 text-[14px] text-coral" role="alert">
              {error}
            </p>
          )}
          <button disabled={busy || !input} className="mt-4 h-12 w-full rounded-[11px] bg-lime text-[16px] font-extrabold text-ink disabled:opacity-50" data-testid="shop-login">
            열기
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-ink2 px-4 pt-3 pb-10" data-testid="shop-page" data-auth="1" data-shop={sid} data-stats={stats?.shop ?? ""} data-used={stats?.month.used ?? 0}>
      <div className="mx-auto max-w-[560px]">
        <header className="flex items-center gap-2">
          <Link href="/admin" className="flex h-11 items-center gap-1.5 rounded-[9px] border border-white/20 px-2.5 text-[13px] font-bold text-on-dark2">
            <ArrowLeft className="h-4 w-4" /> 운영 콘솔
          </Link>
          <h1 className="font-head text-[22px] text-white">상인 화면</h1>
          <button
            onClick={() => {
              locked.current = true;
              sessionStorage.removeItem(KEY);
              setCode(null);
            }}
            className="ml-auto flex h-11 items-center gap-1.5 rounded-[9px] border border-white/20 px-2.5 text-[13px] font-bold text-on-dark2"
          >
            <LogOut className="h-4 w-4" /> 잠그기
          </button>
        </header>

        {/* 가게 고르기(시연용) */}
        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1" role="radiogroup" aria-label="가게">
          {SHOPS.map((s) => (
            <button
              key={s.id}
              role="radio"
              aria-checked={s.id === sid}
              onClick={() => {
                setResult(null);
                router.replace(`/shop?s=${s.id}`, { scroll: false });
              }}
              className={`flex h-11 flex-none items-center gap-2 rounded-[11px] pr-3 pl-1.5 text-[13px] font-extrabold whitespace-nowrap ${s.id === sid ? "bg-white text-ink" : "border border-white/15 text-on-dark2"}`}
              data-testid={`shop-pick-${s.id}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- 작은 정적 webp */}
              <img src={shopThumb(s.id)} alt="" className="h-8 w-8 rounded-[8px] object-cover" />
              {s.name}
            </button>
          ))}
        </div>

        <section className="mt-3 rounded-[18px] border border-white/10 bg-ink p-4">
          <div className="flex items-center gap-3">
            {/* 손님 휴대폰 쿠폰과 같은 사진 — 어느 가게 쿠폰인지 바로 알아보게 */}
            {/* eslint-disable-next-line @next/next/no-img-element -- 작은 정적 webp */}
            <img src={shopThumb(shop.id)} alt="" className="h-[60px] w-[60px] flex-none rounded-[13px] object-cover" data-testid="shop-photo" />
            <div className="min-w-0">
              <b className="block truncate text-[19px] leading-tight text-white" data-testid="shop-name">
                {shop.name}
              </b>
              <span className="mt-0.5 block truncate text-[13px] text-on-dark2">
                {shop.kind}, {shop.road}
              </span>
            </div>
            <span className="chip chip-od ml-auto h-6 flex-none text-[11.5px]">가상 가게</span>
            <InfoTip label="가상 가게 안내" test="shop-info">
              시연용으로 지어낸 가게 이름이에요. 골목과 업종, 위치는 {FOOD_AT}에 내려받은 건대맛의거리 실제 음식점 인허가 데이터를 따랐어요. 실제 서비스에선 가게마다 따로 로그인해요.
            </InfoTip>
          </div>

          <form
            className="mt-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (num.length === 6 && !busy) redeem();
            }}
          >
            <label className="text-[13px] font-bold text-on-dark2" htmlFor="coupon-num">
              손님 쿠폰 번호
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="coupon-num"
                value={num}
                onChange={(e) => {
                  setResult(null);
                  setNum(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6));
                }}
                inputMode="text"
                autoCapitalize="characters"
                autoComplete="off"
                placeholder="6자리"
                className="font-num h-14 min-w-0 flex-1 rounded-[12px] border border-white/20 bg-ink2 px-4 text-[26px] tracking-[0.2em] text-white outline-none placeholder:font-sans placeholder:tracking-normal focus:border-lime"
                data-testid="shop-input"
              />
              <button
                disabled={busy || num.length !== 6}
                className="h-14 flex-none rounded-[12px] bg-lime px-5 text-[16px] font-extrabold text-ink disabled:opacity-50"
                data-testid="shop-redeem"
              >
                사용 처리
              </button>
            </div>
          </form>
          {result && (
            <p
              className={`mt-3 flex items-center gap-2 rounded-[12px] px-3.5 py-3 text-[15px] font-bold ${result.ok ? "bg-lime text-ink" : "bg-coral/15 text-coral"}`}
              role="status"
              data-testid="shop-result"
              data-ok={result.ok ? "1" : "0"}
            >
              {result.ok ? <Check className="h-5 w-5" /> : <X className="h-5 w-5" />}
              {result.ok ? `사용 완료 · ${result.text}` : result.text}
            </p>
          )}
        </section>

        {/* 이번 달 */}
        <section className="mt-3 grid grid-cols-3 gap-2" data-testid="shop-stats">
          <Tile k="이번 달 손님" v={`${stats?.month.guests ?? 0}`} u="명" />
          <Tile k="쓴 쿠폰" v={`${stats?.month.used ?? 0}`} u="장" />
          <Tile
            k={
              <span className="flex items-center gap-1">
                정산 예정
                <InfoTip label="정산 안내" test="shop-settle-info">
                  쿠폰 값은 매달 후원 기업의 퀘스트 예산에서 가게로 정산해요. 가게는 할인해 준 만큼 돌려받고, 손님은 골목에서 한 번 더 먹고 가요.
                </InfoTip>
              </span>
            }
            v={(stats?.month.won ?? 0).toLocaleString("ko-KR")}
            u="원"
            lime
          />
        </section>
        <p className="mt-2 text-[13px] text-on-dark3">받아 가고 아직 안 쓴 쿠폰 {stats?.waiting ?? 0}장</p>

        <section className="mt-3 rounded-[18px] border border-white/10 bg-ink p-4">
          <b className="text-[15px] text-white">최근 사용</b>
          <ul className="mt-2 space-y-1.5 text-[13.5px]" data-testid="shop-recent">
            {(stats?.recent ?? []).map((x, i) => (
              <li key={i} className="flex items-center gap-2 text-on-dark2">
                <span className="truncate text-white">{x.offer.split(" · ").slice(1).join(" · ") || x.offer}</span>
                <span className="font-num ml-auto flex-none">{won(x.value_won)}</span>
                <span className="w-[86px] flex-none text-right text-[12px] text-on-dark3">{kst(x.used_at)}</span>
              </li>
            ))}
            {!stats?.recent.length && <li className="text-on-dark3">이번 달엔 아직 없어요</li>}
          </ul>
        </section>
      </div>
    </main>
  );
}

function Tile({ k, v, u, lime }: { k: ReactNode; v: string; u: string; lime?: boolean }) {
  return (
    <div className="flex flex-col justify-between rounded-[14px] border border-white/10 bg-ink px-3 py-2.5">
      <div className="text-[12px] font-bold text-on-dark2">{k}</div>
      <p className={`font-num mt-0.5 text-[24px] leading-tight ${lime ? "text-lime" : "text-white"}`}>
        {v}
        <small className="ml-0.5 text-[13px]">{u}</small>
      </p>
    </div>
  );
}
