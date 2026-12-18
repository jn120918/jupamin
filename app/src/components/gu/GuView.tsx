"use client";
// 구청 대시보드 — 기획안 4장 시나리오 C · 5-4 '구청용 휴지통·청결기동대 배치 추천'. 광진구 청소과·청결기동대가 보는 화면.
// 운영 암호 뒤(운영 콘솔과 같은 탭 기억). 주소에 ?demo=gu 가 있으면 구청 시연 계정(암호 없이, lib/accounts.ts). 위 어두운 띠 = 운영자 보기(기간·구역, 인쇄 땐 숨김), 아래 밝은 종이 = 구청이 받는 대시보드(월간 효과 리포트로 인쇄).
// 수거량은 운영 DB 실기록(/api/admin/gu, 10초마다), 위험·화장실·휴지통·민원은 공공데이터 파일, 해산 시각은 서울시 실시간 도시데이터(/api/live).
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Check, Clock, Download, Droplets, Lock, LogOut, Printer, Route, Send, Trash2, Truck, UserRound } from "lucide-react";
import GuMap, { GuLegend } from "@/components/gu/GuMap";
import InfoTip from "@/components/InfoTip";
import AskPanel from "@/components/report/AskPanel";
import Delta from "@/components/report/Delta";
import Tabs, { TabPanel } from "@/components/report/Tabs";
import DemoWait from "@/components/report/DemoWait";
import TourBack from "@/components/TourBack";
import { GU_ACCOUNT, accountName, demoHref, demoKey } from "@/lib/accounts";
import { adminCall as call } from "@/lib/admin-call";
import { guFacts, guFallback, type GuAskIn } from "@/lib/ask-facts";
import { BIN_FAR_M, GU_HOUR, GU_PERIODS, WASH_NEAR_M, guPlan, type GuContext, type GuData } from "@/lib/gu";
import { CONGEST_COLOR, LIVE_SOURCE, fmtCount, hhmm, hourOf } from "@/lib/live";
import { NIGHT_BARS, fmtWeight, nightName, pct } from "@/lib/report";
import { AREAS, riskAt, type AreaKey, type RiskCollection } from "@/lib/risk";
import { NIGHT_OPEN, TOILET_SOURCE, OPEN_LABEL, type ToiletCollection } from "@/lib/toilets";
import { SRC, ymDot } from "@/lib/sources";
import { useLive } from "@/lib/use-live";

const KEY = "jupamin-admin";
const POLL_MS = 10_000;
const WALK_M_PER_MIN = 67; // 시속 4km

type Meta = { hourly_factor: Record<AreaKey, number[]> };

const kst = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("ko-KR", { ...o, hour12: false, timeZone: "Asia/Seoul" }).format(new Date(iso));

export default function GuView() {
  const demo = useSearchParams().get("demo") || "";
  return <View key={demo} demo={demo} />;
}

function View({ demo }: { demo: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const p = sp.get("p") || "weekend";
  const area = (sp.get("a") === "ttukseom" ? "ttukseom" : "kondae") as AreaKey;
  const [code, setCode] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [data, setData] = useState<GuData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [risk, setRisk] = useState<RiskCollection | null>(null);
  const [toilets, setToilets] = useState<ToiletCollection | null>(null);
  const [ctx, setCtx] = useState<GuContext | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const live = useLive();

  // 공공데이터 파일(한 번)
  useEffect(() => {
    const get = <T,>(u: string) => fetch(u).then((r) => (r.ok ? (r.json() as Promise<T>) : null));
    get<RiskCollection>("/data/risk.geojson").then(setRisk).catch(() => {});
    get<ToiletCollection>("/data/toilets.geojson").then(setToilets).catch(() => {});
    get<GuContext>("/data/gu_context.json").then(setCtx).catch(() => {});
    get<Meta>("/data/risk_meta.json").then(setMeta).catch(() => {});
  }, []);

  // 고르는 사이 늦게 온 옛 기간 응답은 버린다
  const wantRef = useRef(p);
  useEffect(() => {
    wantRef.current = p;
  });
  const fetchGu = useCallback((k: string) => call<GuData>(k, `/api/admin/gu?p=${encodeURIComponent(p)}`).then((r) => ({ r, k, w: p })), [p]);
  const locked = useRef(false); // 잠근 뒤 늦게 온 응답이 다시 열지 않게
  const apply = useCallback(({ r, k, w }: Awaited<ReturnType<typeof fetchGu>>) => {
    if (locked.current) return;
    if (r.status === 401) {
      if (!demo) sessionStorage.removeItem(KEY);
      setCode(null);
      setError(r.data.message || "운영 암호가 맞지 않아요");
      return;
    }
    if (w !== wantRef.current) return;
    if (!r.ok) return setError(r.data.message || "불러오지 못했어요");
    if (!demo) sessionStorage.setItem(KEY, k); // 시연 계정은 주소에만(이 탭의 운영 암호를 건드리지 않음)
    setCode(k);
    setError(null);
    setData(r.data);
  }, [demo]);
  useEffect(() => {
    const saved = demo ? demoKey(demo) : sessionStorage.getItem(KEY);
    if (saved) fetchGu(saved).then(apply);
  }, [demo, fetchGu, apply]);
  useEffect(() => {
    if (!code) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") fetchGu(code).then(apply);
    }, POLL_MS);
    return () => clearInterval(t);
  }, [code, fetchGu, apply]);

  function go(next: { p?: string; a?: AreaKey }) {
    const q = new URLSearchParams();
    const np = next.p ?? p;
    const na = next.a ?? area;
    if (demo) q.set("demo", demo);
    if (np !== "weekend") q.set("p", np);
    if (na !== "kondae") q.set("a", na);
    router.replace(`/report/gu${q.size ? `?${q}` : ""}`, { scroll: false });
  }

  const cells = useMemo(() => risk?.features.filter((f) => f.properties.area === area) ?? [], [risk, area]);
  const counts = useMemo(() => new Map((data?.cells ?? []).filter((c) => c.area === area).map((c) => [c.id, c.count])), [data, area]);
  const tAll = useMemo(() => toilets?.features.filter((t) => t.properties.area === area) ?? [], [toilets, area]);
  const plan = useMemo(() => (cells.length ? guPlan(cells, counts, tAll, area === "kondae" ? (ctx?.bins ?? []) : []) : null), [cells, counts, tAll, ctx, area]);

  if (!code && demo) return <DemoWait test="gu-page" error={error} />;
  if (!code) {
    return (
      <main className="grid min-h-dvh place-items-center bg-ink2 px-5" data-testid="gu-page" data-auth="0">
        <form
          className="w-full max-w-sm rounded-[18px] border border-white/10 bg-ink p-6"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            locked.current = false;
            apply(await fetchGu(input.trim()));
            setBusy(false);
          }}
        >
          <h1 className="font-head text-[26px] text-white">구청 대시보드</h1>
          <p className="mt-1 text-[14px] text-on-dark2">광진구 청소과·청결기동대 화면이에요. 운영 암호를 넣어 주세요.</p>
          <input
            type="password"
            autoComplete="current-password"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="운영 암호"
            className="mt-5 h-12 w-full rounded-[11px] border border-white/20 bg-ink2 px-4 text-[16px] text-white outline-none focus:border-lime"
            data-testid="gu-code"
          />
          {error && (
            <p className="mt-2 text-[14px] text-coral" role="alert" data-testid="gu-error">
              {error}
            </p>
          )}
          <button disabled={busy || !input} className="mt-4 h-12 w-full rounded-[11px] bg-lime text-[16px] font-extrabold text-ink disabled:opacity-50" data-testid="gu-login">
            열기
          </button>
          <Link href={demoHref(GU_ACCOUNT.id)} className="mt-2 flex h-11 items-center justify-center text-[14px] font-bold text-on-dark2 underline" data-testid="gu-demo">
            시연 계정으로 보기
          </Link>
        </form>
      </main>
    );
  }

  const liveA = live?.areas[area];
  const stale = !!data && data.period.key !== p; // 기간을 바꾼 뒤 새 숫자가 오기 전(옛 숫자를 흐리게)
  return (
    <main
      className="min-h-dvh bg-ink2 pb-10 print:bg-white print:pb-0"
      data-testid="gu-page"
      data-auth="1"
      data-period={data?.period.key ?? ""}
      data-area={area}
      data-collected={data?.totals.collected ?? 0}
      data-ready={data && plan ? "1" : "0"}
    >
      {/* 운영자 띠(시연 계정이면 계정 띠) — 휴대폰은 줄을 바꿔 모두 보이고(구역·CSV는 짧은 이름), 띠가 높아져서 위에 붙이지 않는다 */}
      <div className="no-print top-0 z-30 border-b border-white/10 bg-ink/95 px-4 py-2.5 backdrop-blur sm:sticky">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center gap-2 *:flex-none">
          <TourBack keep={!demo}>
            <Link
              href={demo ? "/partner" : "/admin"}
              className="flex h-9 items-center gap-1.5 rounded-[9px] border border-white/20 px-2.5 text-[13px] font-bold text-on-dark2"
              data-testid="gu-back"
            >
              <ArrowLeft className="h-4 w-4" /> {demo ? "계정 고르기" : "운영 콘솔"}
            </Link>
          </TourBack>
          <span className="chip chip-od h-7 text-[12px]" data-testid="gu-who">
            {demo ? <UserRound className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />} {demo ? `${accountName(demo)} 시연 계정` : "운영자 보기"}
          </span>
          <Seg label="기간" items={GU_PERIODS.map((x) => [x.k, x.k === "night" && data ? nightName(data.now) : x.label])} on={p} onPick={(k) => go({ p: k })} test="gu-period" />
          <Seg label="지역" items={(Object.keys(AREAS) as AreaKey[]).map((a) => [a, AREAS[a].label, AREAS[a].short])} on={area} onPick={(k) => go({ a: k as AreaKey })} test="gu-area" />
          <button
            disabled={!data || !plan}
            onClick={() => data && plan && download(csv(data, area, plan, liveA?.dispersal ?? null), `줍파민_구청_${AREAS[area].short}_${data.period.label.replace(/[\s·]+/g, "_")}.csv`)}
            className="flex h-9 items-center gap-1.5 rounded-[9px] border border-white/20 px-2.5 text-[13px] font-bold text-on-dark2 disabled:opacity-50"
            data-testid="gu-csv"
          >
            <Download className="h-4 w-4" /> <span className="sm:hidden">CSV</span>
            <span className="hidden sm:inline">엑셀로 받기(CSV)</span>
          </button>
          <button onClick={() => print()} className="flex h-9 items-center gap-1.5 rounded-[9px] border border-white/20 px-2.5 text-[13px] font-bold text-on-dark2">
            <Printer className="h-4 w-4" /> 인쇄·PDF
          </button>
          {!demo && (
            <button
              onClick={() => {
                locked.current = true;
                sessionStorage.removeItem(KEY);
                setCode(null);
                setData(null);
              }}
              className="ml-auto flex h-9 items-center gap-1.5 rounded-[9px] border border-white/20 px-2.5 text-[13px] font-bold text-on-dark2"
            >
              <LogOut className="h-4 w-4" /> 잠그기
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="no-print mx-auto mt-3 max-w-[1360px] rounded-[10px] border border-coral/60 bg-coral/10 px-4 py-2 text-[14px] text-white" role="alert">
          {error}
        </p>
      )}

      {/* 인쇄: A3 한 쪽에 맞게 줄인다 */}
      <article
        className={`mx-auto mt-5 max-w-[1360px] rounded-[24px] bg-paper p-4 text-text transition-opacity sm:p-8 print:mt-0 print:max-w-none print:rounded-none print:p-0 print:[zoom:0.8] ${stale ? "opacity-60" : ""}`}
        aria-busy={stale}
        data-stale={stale ? "1" : "0"}
      >
        {!data || !plan ? (
          <div className="h-[560px] animate-pulse rounded-[14px] bg-white/60" />
        ) : (
          <Body d={data} area={area} plan={plan} counts={counts} cells={cells} toilets={tAll} ctx={ctx} meta={meta} live={liveA ?? null} code={code} />
        )}
      </article>
    </main>
  );
}

type Plan = NonNullable<ReturnType<typeof guPlan>>;
type LiveA = NonNullable<ReturnType<typeof useLive>>["areas"]["kondae"];

function Body({
  d,
  area,
  plan,
  counts,
  cells,
  toilets,
  ctx,
  meta,
  live,
  code,
}: {
  d: GuData;
  area: AreaKey;
  plan: Plan;
  counts: Map<string, number>;
  cells: RiskCollection["features"];
  toilets: ToiletCollection["features"];
  ctx: GuContext | null;
  meta: Meta | null;
  live: LiveA | null;
  code: string;
}) {
  const [tab, setTab] = useState<"plan" | "stats">("plan");
  const t = d.totals;
  const w = fmtWeight(t.grams);
  const cleanedWatch = plan.watch.filter((c) => counts.get(c.properties.id)).length;
  const cleanedHigh = plan.high.filter((c) => counts.get(c.properties.id)).length;
  const walkMin = Math.max(1, Math.round(plan.routeM / WALK_M_PER_MIN));
  const areaPickups = [...counts.values()].reduce((s, n) => s + n, 0);
  // 투입 시각: 오늘 해산 예상(서울시 실시간 도시데이터) → 없으면 이 기간 실제로 가장 많이 주운 밤 시각 다음 → 없으면 22시 다음
  const nightPeak = NIGHT_BARS.reduce((b, h) => (d.hours[h] > d.hours[b] ? h : b), NIGHT_BARS[0]);
  const after = d.hours[nightPeak] > 0 ? (nightPeak + 1) % 24 : (GU_HOUR + 1) % 24;
  const noGo = !live?.dispersal && !areaPickups; // 이 지역 기록이 없으면 시각을 정하지 않는다(수거 시각은 두 지역을 합친 값이라 다른 지역 기록으로 정하지 않게)
  const go = live?.dispersal ? { at: hhmm(live.dispersal.to), why: `오늘 ${hourOf(live.dispersal.from)}시~${hourOf(live.dispersal.to)}시에 약 ${fmtCount(live.dispersal.drop)} 명이 빠져나가요(서울시 실시간 인구 예측)` } : null;
  // 비교 기간(전체면 없음) — 이 구역에서 그때 치운 위험 칸
  const pv = d.prev;
  const prevCounts = new Map((pv?.cells ?? []).filter((c) => c.area === area).map((c) => [c.id, c.count]));
  const prevCleaned = plan.watch.filter((c) => prevCounts.get(c.properties.id)).length;
  const wt = (g: number) => {
    const x = fmtWeight(g);
    return `${x.v}${x.unit}`;
  };
  // AI 브리핑에 보낼 화면 숫자(이 화면이 보여 주는 것만)
  const askIn: GuAskIn = {
    d,
    area,
    plan,
    range: d.period.from ? ` (${kst(d.period.from, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })} ~ ${kst(d.period.to, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })})` : "",
    areaPickups,
    cleanedWatch,
    cleanedHigh,
    goAt: go ? go.at : noGo ? "기록이 쌓인 뒤" : `${String(after).padStart(2, "0")}:00`,
    goWhy: go
      ? go.why
      : noGo
        ? `이 기간 ${AREAS[area].short} 수거 기록이 아직 없어요`
        : d.hours[nightPeak] > 0
          ? `이 기간엔 ${nightPeak}시에 가장 많이 주웠어요`
          : `금·토 ${GU_HOUR}시에 쓰레기가 가장 많을 것으로 예측돼요`,
    walkMin,
    ctx,
    prevCleaned: pv ? prevCleaned : null,
  };
  // 기동대에 보내는 글(카톡·문자에 붙여 넣기) — 누를 때 만든다(지도 주소)
  const routeMsg = () =>
    [
      `[청결기동대 출동] ${AREAS[area].label} · ${kst(new Date(d.now).toISOString(), { month: "long", day: "numeric", weekday: "short" })}`,
      `출동 ${askIn.goAt} — ${askIn.goWhy}`,
      `동선 ${plan.route.length}곳 · ${plan.routeM.toLocaleString()}m · 걸어서 약 ${walkMin}분`,
      ...plan.route.map((s) => `${s.step}. ${s.cell.properties.road ?? s.cell.properties.id}${s.legM ? ` (앞 지점에서 ${s.legM}m)` : " (출발)"}`),
      ...(area === "kondae" && plan.binCands.length ? [`임시 휴지통 둘 곳: ${plan.binCands.map((b) => b.cell.properties.road ?? b.cell.properties.id).join(", ")}`] : []),
      `지도: ${location.href}`,
    ].join("\n");

  return (
    <div data-testid="gu-body">
      {/* 머리 */}
      <header className="flex flex-wrap items-end gap-x-6 gap-y-3 border-b border-line pb-6">
        <div>
          <p className="text-[14px] font-bold text-muted">광진구 청소과 · 청결기동대</p>
          <h1 className="font-head mt-1 text-[30px] leading-[1.15] sm:text-[40px]">{AREAS[area].label} 밤 청소 현황</h1>
          <p className="mt-2 text-[15px] text-muted" data-testid="gu-period-label">
            {d.period.label}
            {d.period.from ? ` (${kst(d.period.from, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })} ~ ${kst(d.period.to, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })})` : ""}
          </p>
          {pv && (
            <p className="text-[13.5px] text-muted" data-testid="gu-compare">
              비교: {pv.label} ({kst(pv.from, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })} ~ {kst(pv.to, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })})
            </p>
          )}
        </div>
        {live && (
          <div className="rounded-[14px] bg-ink px-4 py-3 text-[14px] text-on-dark2 sm:ml-auto" data-testid="gu-live">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: CONGEST_COLOR[live.now.level] }} />
              {live.place} 지금 인파 <b className="text-white">{live.now.level}</b>
              {live.dispersal ? <span className="chip chip-coral ml-1 h-7 px-2.5 text-[12.5px]">{hourOf(live.dispersal.to)}시쯤 인파 빠짐</span> : null}
              <InfoTip label="실시간 인파 출처" test="gu-live-info">
                {hhmm(live.now.at)} 기준 서울시 실시간 인구예요. &lsquo;인파 빠짐&rsquo;은 앞으로 12시간 예측에서 사람이 가장 많이 줄어드는 시각이에요.
                <span className="mt-1.5 block text-[11.5px] text-on-dark3">출처: {LIVE_SOURCE}</span>
              </InfoTip>
            </span>

          </div>
        )}
      </header>

      {/* 핵심 숫자 */}
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6 print:grid-cols-6" data-testid="gu-tiles">
        <Tile k="수거한 쓰레기" v={t.collected.toLocaleString()} u="개" sub={t.pending ? `${AREAS[area].short} ${areaPickups}개 · 수거함에 넣기 전 ${t.pending}개` : `그중 ${AREAS[area].short} ${areaPickups}개`} test="gu-tile-collected" delta={pv && <Delta now={t.collected} before={pv.collected} short={pv.short} fmt={(n) => `${n.toLocaleString()}개`} test="gu-delta-collected" />} />
        <Tile k="무게(추정)" v={w.v} u={w.unit} sub={`재활용 가능 ${t.grams ? pct(t.recycledGrams / t.grams) : "0%"}`} delta={pv && <Delta now={t.grams} before={pv.grams} short={pv.short} fmt={wt} />} />
        <Tile k="주운 청년" v={String(t.users)} u="명" sub={t.raids ? `행사 정리 ${t.raids}회` : "개인 참여"} delta={pv && <Delta now={t.users} before={pv.users} short={pv.short} fmt={(n) => `${n}명`} />} />
        <Tile k="치운 위험 구역" v={`${cleanedWatch}/${plan.watch.length}`} u="곳" sub={`고위험 구역 ${cleanedHigh}/${plan.high.length}곳`} test="gu-tile-cleaned" delta={pv && <Delta now={cleanedWatch} before={prevCleaned} short={pv.short} fmt={(n) => `${n}곳`} />} />
        <Tile k="아직 안 치운 곳" v={String(plan.remain.length)} u="곳" sub={`위험 구역 ${plan.watch.length}곳 중`} coral test="gu-tile-remain" delta={pv && <Delta now={plan.remain.length} before={plan.watch.length - prevCleaned} short={pv.short} fmt={(n) => `${n}곳`} lowerIsBetter />} />
        <Tile k="골목 가게 쿠폰" v={String(area === "kondae" ? t.coupons : 0)} u="장" sub={area === "kondae" ? `가게 매출 ${t.couponWon.toLocaleString("ko-KR")}원` : "건대 골목 가게만 해당"} test="gu-tile-coupons" delta={pv && area === "kondae" && <Delta now={t.coupons} before={pv.coupons} short={pv.short} fmt={(n) => `${n}장`} />} />
      </div>

      <AskPanel key={`${d.period.key}-${area}`} kind="gu" code={code} facts={guFacts(askIn)} fallback={(p) => guFallback(p, askIn)} hint="예: 뚝섬은 몇 시에 나가면 돼요?" />

      <Tabs
        items={[
          { k: "plan", label: "출동 계획", badge: plan.route.length ? `${plan.route.length}곳` : undefined },
          { k: "stats", label: "분석·효과" },
        ]}
        on={tab}
        onPick={setTab}
        test="gu-tab"
      />

      <TabPanel show={tab === "plan"} test="gu-panel-plan">
        <div className="mt-6 grid items-start gap-5 lg:grid-cols-[1.12fr_1fr] print:grid-cols-[1.12fr_1fr]" data-testid="gu-plan">
          {/* 지도 */}
          <section className="rounded-[20px] bg-white p-5 sm:p-6 print:break-inside-avoid">
            <h2 className="flex items-center gap-2 text-[19px] font-extrabold">
              쓰레기 위험 구역과 청결기동대 동선
              <span className="ml-auto">
                <InfoTip label="지도 보는 법" title="지도 보는 법" className="text-muted" test="gu-map-info">
                  구역 하나는 한 변 40m 육각형이에요(모두 {cells.length}곳). 색이 진할수록 금·토 {GU_HOUR}시에 쓰레기가 많이 나올 것으로 예측한 곳이고, 빗금 구역은 이 기간 청년이 치운
                  곳이에요. 구역에 마우스를 올리면 골목 이름과 수거량이 나와요.
                </InfoTip>
              </span>
            </h2>
            <div className="mt-4">
              <GuMap cells={cells} counts={counts} route={plan.route} binCands={plan.binCands} toilets={toilets} bins={area === "kondae" ? (ctx?.bins ?? []) : []} />
            </div>
            <GuLegend
              has={{
                clean: areaPickups > 0,
                route: plan.route.length > 0,
                cands: plan.binCands.length > 0,
                bins: area === "kondae" && !!ctx?.bins?.length,
                toilets: toilets.some((x) => NIGHT_OPEN.has(x.properties.open)),
              }}
            />
          </section>

          {/* 다음 출동: 언제 · 어디로 */}
          <section className="rounded-[20px] bg-white p-5 sm:p-6 print:break-inside-avoid">
            <h2 className="flex items-center gap-2 text-[19px] font-extrabold">
              <Truck className="h-5 w-5 text-coral-d" /> 다음 출동 추천: 언제, 어디로
            </h2>
            <div className="mt-4 rounded-[16px] bg-ink p-5 text-white" data-testid="gu-when">
              {noGo ? (
                <p className="font-head text-[24px] leading-tight">출동 시각은 기록이 쌓이면 정해요</p>
              ) : (
                <p className="flex flex-wrap items-baseline gap-x-2.5">
                  <b className="font-head text-[44px] leading-none text-lime sm:text-[52px]">{askIn.goAt}</b>
                  <span className="font-head text-[22px]">출동</span>
                </p>
              )}
              <p className="mt-3 flex items-start gap-1.5 text-[14.5px] leading-snug text-on-dark2">
                <Clock className="mt-[3px] h-4 w-4 flex-none" />
                {askIn.goWhy}
              </p>
              {plan.route.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-3 border-t border-white/10 pt-4">
                  <span className="flex items-center gap-1.5 text-[15px] font-bold">
                    <Route className="h-4 w-4 text-lime" /> 동선 {plan.route.length}곳 · {plan.routeM.toLocaleString()}m · 걸어서 약 {walkMin}분
                  </span>
                  <SendRoute text={routeMsg} />
                </div>
              )}
            </div>
            {plan.route.length ? (
              <ol className="mt-3 divide-y divide-line" data-testid="gu-route">
                {plan.route.map((s) => (
                  <li key={s.cell.properties.id} className="flex items-center gap-3 py-2.5 text-[15px]">
                    <span className={`font-num grid h-7 w-7 flex-none place-items-center rounded-full text-[13px] text-white ${s.step === 1 ? "bg-coral-d" : "bg-ink"}`}>{s.step}</span>
                    <b className="truncate">{s.cell.properties.road ?? s.cell.properties.id}</b>
                    <span className="ml-auto flex-none text-[13.5px] text-muted">
                      위험도 <b className="text-text">{Math.round(s.risk * 100)}점</b>
                      {s.legM ? ` · ${s.legM}m 이동` : " · 출발"}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 rounded-[12px] bg-lime-50 px-4 py-3 text-[15px]" data-testid="gu-route-empty">
                {plan.watch.length ? "위험 구역을 모두 치웠어요. 아침 정리만 하면 돼요" : "위험 구역이 없어요. 아침 정리만 하면 돼요"}
              </p>
            )}
          </section>

          {/* 임시 휴지통 */}
          <section className="rounded-[20px] bg-white p-5 sm:p-6 print:break-inside-avoid">
            <h2 className="flex items-center gap-2 text-[17px] font-extrabold">
              <Trash2 className="h-5 w-5" /> 임시 휴지통 둘 곳
              <InfoTip label="휴지통 후보 기준" title="고른 기준" className="text-muted" test="gu-bins-info">
                가장 가까운 가로휴지통이 {BIN_FAR_M}m 넘게 떨어진 구역 중에서 위험도가 높고 실제로 많이 주운 곳을 골목마다 하나씩 골랐어요. 가로휴지통 위치는 주소를 근처 가게 좌표로
                맞춘 근사값이에요.
              </InfoTip>
            </h2>
            {area === "kondae" ? (
              <ul className="mt-2 divide-y divide-line" data-testid="gu-bins">
                {plan.binCands.map((b) => (
                  <li key={b.cell.properties.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2.5 text-[15px]">
                    <span className="h-3.5 w-3.5 flex-none rounded-full border-2 border-dashed border-lime-d" />
                    <b className="flex-none">{b.cell.properties.road ?? b.cell.properties.id}</b>
                    <span className="basis-full pl-[26px] text-[13.5px] text-muted sm:ml-auto sm:basis-auto sm:pl-0 sm:text-right">
                      가까운 휴지통 {b.binM}m · 위험도 {Math.round(b.risk * 100)}점 · 수거 {b.count}개
                    </span>
                  </li>
                ))}
                {!plan.binCands.length && <li className="py-2.5 text-[15px] text-muted">휴지통이 {BIN_FAR_M}m 넘게 먼 위험 구역이 없어요</li>}
              </ul>
            ) : (
              <p className="mt-2 text-[15px] text-muted">한강공원은 한강사업본부가 쓰레기통을 따로 관리해요</p>
            )}
          </section>

          {/* 화장실 안내 표지 */}
          <section className="rounded-[20px] bg-white p-5 sm:p-6 print:break-inside-avoid">
            <h2 className="flex items-center gap-2 text-[17px] font-extrabold">
              <Droplets className="h-5 w-5" /> 화장실 안내 표지 붙일 곳
            </h2>
            <p className="mt-1.5 text-[14px] text-muted" data-testid="gu-wash-summary">
              {!plan.high.length ? (
                "고위험 구역이 없어 안내 표지를 붙일 곳이 없어요."
              ) : (
                <>
                  {plan.highNear === plan.high.length ? `고위험 구역 ${plan.high.length}곳 모두` : `고위험 구역 ${plan.high.length}곳 중 ${plan.highNear}곳은`} {WASH_NEAR_M}m 안에
                  밤에 여는 화장실이 있어요. 안내 표지부터 붙이면 돼요.
                </>
              )}
            </p>
            <ul className="mt-2 divide-y divide-line" data-testid="gu-wash">
              {plan.wash.slice(0, 4).map((x) => (
                <li key={x.toilet.properties.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2.5 text-[15px] sm:flex-nowrap">
                  <span className="h-3.5 w-3.5 flex-none rounded-full border-2 border-ink bg-white" />
                  <span className="min-w-0 flex-1 sm:truncate">
                    <b>{x.cell.properties.road ?? x.cell.properties.id}</b> → {x.toilet.properties.name}
                  </span>
                  <span className="basis-full pl-[26px] text-[13.5px] text-muted sm:ml-auto sm:flex-none sm:basis-auto sm:pl-0">
                    {x.dist}m · {x.toilet.properties.until ? `${x.toilet.properties.until}까지` : OPEN_LABEL[x.toilet.properties.open]} · {x.toilet.properties.kind}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </TabPanel>

      <TabPanel show={tab === "stats"} test="gu-panel-stats">
      <div className="mt-6 grid gap-5 lg:grid-cols-3 print:grid-cols-3">
        <section className="rounded-[20px] bg-white p-5 sm:p-6 print:break-inside-avoid" data-testid="gu-hours">
          <h2 className="flex items-center gap-1.5 text-[18px] font-extrabold">
            시간대별 쓰레기: 예측과 실제
            <InfoTip label="그래프 보는 법" className="text-muted" test="gu-hours-info">
              두 그래프 모두 가장 높은 시각을 꽉 차게 그려 모양만 비교해요. 예측은 생활인구와 S-DoT 유동인구로 계산한 금·토 시간대별 지수, 실제는 이 기간 청년이 주운 시각이에요.
            </InfoTip>
          </h2>
          <Bars label="실제로 주운 양" values={NIGHT_BARS.map((h) => d.hours[h])} fmt={(n) => `${n}개`} color="#5E8A12" test="gu-hours-actual" empty="이 기간 밤(18시~새벽 5시)에 주운 기록이 없어요" />
          <Bars label="예측(유동인구 기준)" values={NIGHT_BARS.map((h) => meta?.hourly_factor[area]?.[h] ?? 0)} fmt={(n) => `예측 지수 ${n.toFixed(2)}`} color="#E2754F" />
          <div className="font-num mt-1.5 flex text-[12.5px] text-muted">
            {NIGHT_BARS.map((h) => (
              <span key={h} className="flex-1 text-center">
                {h}
              </span>
            ))}
          </div>
        </section>

        <section className="rounded-[20px] bg-white p-5 sm:p-6 print:break-inside-avoid" data-testid="gu-items">
          <h2 className="text-[18px] font-extrabold">많이 나온 쓰레기</h2>
          {d.items.length ? (
            <ul className="mt-4 space-y-3.5">
              {d.items.slice(0, 6).map((it) => (
                <li key={it.id} className="text-[15px]">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-bold">{it.name}</span>
                    <span className={`rounded-full px-2 text-[12px] font-extrabold ${it.recycled ? "bg-lime-50 text-lime-d" : "bg-line text-muted"}`}>{it.recycled ? "재활용" : "일반쓰레기"}</span>
                    <span className="font-num ml-auto">{it.count}</span>
                  </div>
                  <div className="mt-1.5 h-2.5 rounded-full bg-paper">
                    <div className="h-2.5 rounded-full" style={{ width: `${(it.count / d.items[0].count) * 100}%`, background: it.recycled ? "#5E8A12" : "#8791A4" }} title={`${it.name} ${it.count}개`} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-[15px] text-muted">이 기간 수거 기록이 없어요</p>
          )}
        </section>

        <section className="rounded-[20px] bg-white p-5 sm:p-6 print:break-inside-avoid" data-testid="gu-baseline">
          <h2 className="text-[18px] font-extrabold">효과를 재는 기준</h2>
          {ctx?.cleanComplaints?.length ? (
            <>
              <p className="mt-1 flex items-center gap-1 text-[13.5px] text-muted">
                서울시 청소 민원(월별, 서울 전체)
                <InfoTip label="민원 자료 안내" className="text-muted" test="gu-baseline-info">
                  서울 전체 &lsquo;청소&rsquo; 분야 불편신고예요. 공개 자료는 구·분야 단위까지만 있어서, 골목 단위 민원은 광진구 자료를 받아 실증 전후로 비교해요.
                  <span className="mt-1.5 block text-[11.5px] text-on-dark3">
                    출처: {ctx.cleanSource}, {ymDot(ctx.cleanComplaints[0].ym)}~{ymDot(ctx.cleanComplaints[ctx.cleanComplaints.length - 1].ym)}
                  </span>
                </InfoTip>
              </p>
              <Bars label="" values={ctx.cleanComplaints.map((x) => x.n)} fmt={(n) => `${n.toLocaleString()}건`} color="#8791A4" titles={ctx.cleanComplaints.map((x) => x.ym)} />
              <div className="font-num mt-1.5 flex justify-between text-[12.5px] text-muted">
                <span>{ctx.cleanComplaints[0].ym}</span>
                <span>{ctx.cleanComplaints[ctx.cleanComplaints.length - 1].ym}</span>
              </div>
            </>
          ) : null}
          <ul className="mt-5 space-y-2 text-[14.5px]">
            <li>
              목표 ① 아침 청소 시간 <b>20% 줄이기</b> <span className="text-muted">(실증 때 측정)</span>
            </li>
            <li>목표 ② 골목 쓰레기 민원 줄이기 <span className="text-muted">(광진구 골목 민원으로 비교)</span></li>
            <li>
              목표 ③ 치운 위험 구역 늘리기 <span className="text-muted">(지금 {cleanedWatch}/{plan.watch.length}곳)</span>
            </li>
          </ul>
        </section>
      </div>
      </TabPanel>

      <p className="mt-6 flex items-center gap-1 text-[12.5px] text-muted">
        출처: 서울 열린데이터광장, 줍파민 수거 기록
        <InfoTip label="데이터 출처와 계산" title="데이터 출처와 계산" className="text-muted" test="gu-src">
          <span className="block">수거: 청년이 줍고 수거함 QR로 확인까지 끝낸 것(시연·시험 기록 포함)</span>
          <span className="block">위험도(100점 만점):</span>
          {[SRC.food, SRC.pop, SRC.sdot].map((s) => (
            <span key={s} className="block pl-2">
              {s}
            </span>
          ))}
          <span className="block">{ctx?.binsSource ?? "가로휴지통(OA-15069)"}</span>
          <span className="block">{TOILET_SOURCE}</span>
          <span className="block">인파 빠짐 시각: {LIVE_SOURCE}</span>
          <span className="mt-1.5 block text-on-dark3">
            동선은 아직 안 치운 위험 구역 중 위험도 상위 {plan.route.length}곳을, 가장 위험한 곳부터 가까운 곳 순서로 이었어요. 걷는 시간은 시속 4km로 계산해요.
          </span>
        </InfoTip>
      </p>
      <p className="mt-1 hidden text-[10.5px] leading-relaxed text-muted print:block">
        수거는 청년이 줍고 수거함 QR로 확인까지 끝낸 것(시연·시험 기록 포함), 위험도는 {SRC.food}, {SRC.pop}, {SRC.sdot}로 만들었어요. 휴지통은 {SRC.bins}(주소 근사), 화장실은 {SRC.toilet},
        인파 빠짐 시각은 서울시 실시간 도시데이터예요. 동선은 아직 안 치운 위험 구역을 가장 위험한 곳부터 가까운 곳 순서로 이었어요.
      </p>
    </div>
  );
}

/** 고르기 줄 — items: [열쇠, 이름, 휴대폰에서 쓸 짧은 이름(없으면 이름)] */
function Seg({ label, items, on, onPick, test }: { label: string; items: string[][]; on: string; onPick: (k: string) => void; test: string }) {
  return (
    <div className="flex gap-1 rounded-[10px] bg-ink2 p-1" role="radiogroup" aria-label={label}>
      {items.map(([k, l, s]) => (
        <button
          key={k}
          role="radio"
          aria-checked={on === k}
          onClick={() => onPick(k)}
          className={`h-8 rounded-[8px] px-3 text-[13px] font-extrabold whitespace-nowrap ${on === k ? "bg-white text-ink" : "text-on-dark2"}`}
          data-testid={`${test}-${k}`}
        >
          {s ? (
            <>
              <span className="sm:hidden">{s}</span>
              <span className="hidden sm:inline">{l}</span>
            </>
          ) : (
            l
          )}
        </button>
      ))}
    </div>
  );
}

/** 동선을 기동대에 보내기 — 휴대폰이면 공유 창, 컴퓨터면 글 복사(카톡·문자에 붙여 넣기) */
function SendRoute({ text }: { text: () => string }) {
  const [done, setDone] = useState<"ok" | "fail" | null>(null);
  async function send() {
    const body = text();
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ title: "청결기동대 출동", text: body });
        return;
      }
      await navigator.clipboard.writeText(body);
      setDone("ok");
    } catch (e) {
      if ((e as Error).name !== "AbortError") setDone("fail");
    }
    setTimeout(() => setDone(null), 2500);
  }
  return (
    <button
      onClick={send}
      className={`no-print ml-auto flex h-11 min-w-[164px] items-center justify-center gap-1.5 rounded-[12px] px-4 text-[15px] font-extrabold whitespace-nowrap ${done === "fail" ? "bg-coral text-white" : "bg-lime text-ink"}`}
      title="출동 시각과 동선을 카톡·문자에 붙일 글로 복사해요"
      data-testid="gu-send"
    >
      {done === "ok" ? <Check className="h-4 w-4" /> : <Send className="h-4 w-4" />}
      <span role="status" data-testid={done ? "gu-send-done" : undefined}>
        {done === "ok" ? "복사했어요" : done === "fail" ? "다시 눌러 주세요" : "기동대에 보내기"}
      </span>
    </button>
  );
}

function Tile({ k, v, u, sub, coral, test, delta }: { k: string; v: string; u: string; sub: ReactNode; coral?: boolean; test?: string; delta?: ReactNode }) {
  return (
    <div className={`rounded-[16px] px-4 py-4 sm:px-5 ${coral ? "bg-coral-50" : "bg-white"}`} data-testid={test}>
      <p className="text-[14px] font-bold text-muted">{k}</p>
      <p className={`font-num mt-1 text-[32px] leading-tight sm:text-[38px] ${coral ? "text-coral-d" : ""}`}>
        {v}
        <small className="ml-0.5 font-sans text-[0.42em] font-extrabold">{u}</small>
      </p>
      <p className="mt-0.5 text-[13px] leading-snug text-muted">{sub}</p>
      {delta}
    </div>
  );
}

/** 막대 하나 줄(가장 큰 값 = 100) — 마우스를 올리면 값 */
function Bars({ label, values, fmt, color, titles, test, empty }: { label: string; values: number[]; fmt: (n: number) => string; color: string; titles?: string[]; test?: string; empty?: string }) {
  const max = Math.max(...values, 0);
  return (
    <div className="mt-4" data-testid={test} data-sum={values.reduce((s, n) => s + n, 0)}>
      {label && <p className="text-[13px] font-bold text-muted">{label}</p>}
      <div className="mt-1 flex h-[84px] items-end gap-[3px] border-b border-line">
        {!max && empty && <p className="self-center text-[13.5px] text-muted">{empty}</p>}
        {values.map((n, i) => (
          <div key={i} className="flex h-full flex-1 items-end" title={`${titles?.[i] ?? `${NIGHT_BARS[i]}시`} · ${fmt(n)}`}>
            <span className="block w-full rounded-t-[3px]" style={{ height: max ? `${Math.max(n ? 4 : 0, (n / max) * 100)}%` : 0, background: color }} />
          </div>
        ))}
      </div>
    </div>
  );
}

function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** 월간 효과 리포트(CSV, 엑셀에서 바로 열림) */
function csv(d: GuData, area: AreaKey, plan: Plan, disp: { from: string; to: string; drop: number } | null) {
  const q = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
  const w = fmtWeight(d.totals.grams);
  const rows: (string | number)[][] = [
    ["줍파민 구청 대시보드 — 효과 리포트"],
    ["자치구 · 구역", `광진구 · ${AREAS[area].label}`],
    ["기간", `${d.period.label} (${d.period.from ? kst(d.period.from, { dateStyle: "medium", timeStyle: "short" }) : "처음"} ~ ${kst(d.period.to, { dateStyle: "medium", timeStyle: "short" })})`],
    ["수거한 쓰레기(개, 수거함 확인까지)", d.totals.collected],
    [`추정 무게(${w.unit})`, w.v],
    ["재활용으로 보낸 비율(무게)", d.totals.grams ? pct(d.totals.recycledGrams / d.totals.grams) : "0%"],
    ["참여 청년(명)", d.totals.users],
    ["치운 위험 구역(위험도 30 이상, 곳)", `${plan.watch.filter((c) => d.cells.some((x) => x.id === c.properties.id)).length}/${plan.watch.length}`],
    ["아직 안 치운 위험 구역(곳)", plan.remain.length],
    ["인파 보너스 받은 수거(개)", d.totals.boosted],
    ["골목 가게에서 쓴 쿠폰(장) · 가게로 간 금액(원)", `${d.totals.coupons} · ${d.totals.couponWon}`],
    ["인파 빠지는 시각(실시간 예측)", disp ? `${hourOf(disp.from)}시 → ${hourOf(disp.to)}시, 약 ${fmtCount(disp.drop)} 명 감소` : "없음"],
    ...(d.prev
      ? [
          [],
          [`비교: ${d.prev.label}`, `${kst(d.prev.from, { dateStyle: "medium", timeStyle: "short" })} ~ ${kst(d.prev.to, { dateStyle: "medium", timeStyle: "short" })}`],
          ["수거(개)", d.prev.collected],
          ["참여 청년(명)", d.prev.users],
          ["골목 가게에서 쓴 쿠폰(장)", d.prev.coupons],
        ]
      : []),
    [],
    ["청결기동대 동선", "구역 번호", "골목", "위험도(금·토 22시)", "앞 지점에서(m)"],
    ...plan.route.map((s) => [s.step, s.cell.properties.id, s.cell.properties.road ?? "", Math.round(s.risk * 100), s.legM]),
    ["합계(m)", plan.routeM],
    [],
    ["임시 휴지통 둘 곳", "구역 번호", "골목", "가장 가까운 휴지통(m)", "위험도(금·토 22시)", "수거(개)"],
    ...plan.binCands.map((b, i) => [i + 1, b.cell.properties.id, b.cell.properties.road ?? "", b.binM, Math.round(b.risk * 100), b.count]),
    [],
    ["화장실 안내 표지 붙일 곳", "고위험 구역 골목", "화장실", "거리(m)", "개방", "공공/민간"],
    ...plan.wash.map((x, i) => [i + 1, x.cell.properties.road ?? "", x.toilet.properties.name, x.dist, x.toilet.properties.until ?? OPEN_LABEL[x.toilet.properties.open], x.toilet.properties.kind]),
    [],
    ["구역 번호", "골목", "수거(개)", "위험도(금·토 22시)"],
    ...plan.watch.map((c) => [c.properties.id, c.properties.road ?? "", d.cells.find((x) => x.id === c.properties.id)?.count ?? 0, Math.round(riskAt(c, GU_HOUR) * 100)]),
    [],
    ["품목", "개수", "추정 무게(g)", "재활용"],
    ...d.items.map((i) => [i.name, i.count, Math.round(i.grams), i.recycled ? "예" : "아니오(일반쓰레기)"]),
    [],
    ["주운 시각(시)", "개수"],
    ...d.hours.map((n, h) => [h, n]),
    [],
    ["근거", "수거 = 청년이 줍고 수거함 QR로 확인까지 끝낸 것 · 위험도 = 열린데이터(음식점 인허가·생활인구·S-DoT)로 계산한 구역별 지수(금·토 22시, 100점 만점) · 휴지통 = OA-15069(주소 근사) · 화장실 = OA-22586 · 인파 빠짐 = OA-21285"],
    ["데이터 수집 기간", [SRC.food, SRC.pop, SRC.sdot, SRC.bins, SRC.toilet].join(" / ")],
    ["알림", "시연용 — 운영 DB 기록에 시연·테스트가 섞여 있음"],
  ];
  return "﻿" + rows.map((x) => x.map(q).join(",")).join("\r\n");
}
