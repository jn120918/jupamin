"use client";
// 클린 파트너 리포트(기업이 받는 것) — 기획안 8-3-4 · 덱 21장 시안을 운영 DB 실기록으로. 본선 큐시트 4:15 '방금 결과가 들어간 리포트 한 장'.
// 운영 암호 뒤(운영 콘솔과 같은 탭 기억). 위 어두운 띠 = 운영자 보기(기업·기간 고르기, 인쇄 땐 숨김), 아래 밝은 종이 = 기업이 받는 리포트.
// 브랜드는 국내 제조·유통사로 묶어 기업 하나에 한 장(partners.ts) — 로고 · 회수된 자사 브랜드 · 공개된 그 기업 활동과 이어지는 점.
// 주소에 ?demo=기업 이 있으면 그 기업의 시연 계정(암호 없이, lib/accounts.ts). 기업에게는 자기 수치만 보인다(다른 기업 목록은 운영자 띠에만). 5초마다 다시 읽고, 새 회수가 들어오면 '방금 +1'.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft, BadgeCheck, Download, ExternalLink, Eye, EyeOff, Handshake, Image as ImageIcon, ImageOff, Lock, LogOut, Printer, Scale, Sparkles,
  UserRound,
} from "lucide-react";
import InfoTip from "@/components/InfoTip";
import AskPanel from "@/components/report/AskPanel";
import Delta from "@/components/report/Delta";
import Tabs, { TabPanel } from "@/components/report/Tabs";
import DemoWait from "@/components/report/DemoWait";
import CompanyNav from "@/components/report/CompanyNav";
import TourBack from "@/components/TourBack";
import HexMap from "@/components/report/HexMap";
import { LogoMark, setLogosOn, useLogosOn } from "@/components/report/Logo";
import { accountName, demoAccount, demoKey, demoParam } from "@/lib/accounts";
import { FICTION_NOTE } from "@/lib/partners";
import { adminCall as call } from "@/lib/admin-call";
import { brandFacts, brandFallback } from "@/lib/ask-facts";
import { NIGHT_BARS, WEEKDAYS, fmtWeight, nightName, pct, questWhen, type Report, type ReportCompanyChip, type ReportData } from "@/lib/report";
import { AREAS, type AreaKey } from "@/lib/risk";
import { FOOD_AT } from "@/lib/sources";

const KEY = "jupamin-admin";
const POLL_MS = 5000;
const MIX = ["#45700A", "#A9C96A", "#C9CFC2", "#E3E6DC"]; // 무엇이: 1·2·3위 · 그 밖
const TAG_GROUPS: { k: "poc" | "wish" | null; label: string }[] = [
  { k: "poc", label: "실증 후보" },
  { k: "wish", label: "추가 제안" },
  { k: null, label: "그 밖" },
];

const kst = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("ko-KR", { ...o, hour12: false, timeZone: "Asia/Seoul" }).format(new Date(iso));
function ago(iso: string, now: number) {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (s < 60) return "방금";
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 6 * 3600) return `${Math.floor(s / 3600)}시간 전`;
  return kst(iso, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}
const hourLabel = (h: number) => `${h}시`;

/** ESG 요약(CSV, 엑셀에서 바로 열림) */
function csv(d: ReportData, r: Report) {
  const w = fmtWeight(r.grams);
  const q = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
  const c = r.company;
  const rows: (string | number)[][] = [
    ["줍파민 클린 파트너 리포트 — ESG 요약"],
    ["기업", c.name],
    ...(c.sub ? [["묶음", c.sub]] : []),
    ["기간", `${d.period.label} (${d.period.from ? kst(d.period.from, { dateStyle: "medium" }) : "처음"} ~ ${kst(d.period.to, { dateStyle: "medium" })})`],
    ["회수된 자사 브랜드", r.brands.map((b) => `${b.name} ${b.count}`).join(" · ") || "없음"],
    ["회수한 자사 포장재(개)", r.count],
    [`재활용으로 보낸 양(${w.unit}, 추정)`, w.v],
    ["참여 청년(명)", r.users],
    ["회수한 골목 구역(곳)", r.cells.length],
    ["상표를 알아본 쓰레기 중 우리 제품 비율", pct(r.share)],
    ["수거함에 넣기 전(개)", r.pending],
    ...(r.prev
      ? [
          [`비교: ${r.prev.label}`, `${kst(r.prev.from, { dateStyle: "medium" })} ~ ${kst(r.prev.to, { dateStyle: "medium" })}`],
          ["회수한 자사 포장재(개)", r.prev.count],
          ["참여 청년(명)", r.prev.users],
        ]
      : []),
    [],
    ["품목", "개수", "추정 무게(g)", "재활용"],
    ...r.items.map((i) => [i.name, i.count, Math.round(i.grams), i.recycled ? "예" : "아니오(일반쓰레기)"]),
    [],
    ["구역 번호", "골목", "개수"],
    ...r.cells.map((c) => [c.id, c.road ?? "", c.count]),
    [],
    ["주운 시각(시)", "개수"],
    ...r.hours.map((n, h) => [h, n]),
    [],
    ...(c.facts.length ? [[], ["공개된 기업 활동", "시기", "출처"], ...c.facts.map((f) => [`[${f.kind}] ${f.t}`, f.when, `${f.src} ${f.url}`])] : []),
    [],
    ["근거", "회수 = 청년이 줍고 수거함 QR로 확인까지 끝낸 것 · 무게 = 품목별 빈 용기 평균 무게 추정 · 브랜드 = AI 가 상표 글자·로고를 읽은 것(제조·수입·유통사 기준으로 기업에 묶고, 화면에는 시연용 가상 기업·상표로 보임) · 구역 = 건대 일대 음식점 인허가 데이터(OA-23056·23059, " + FOOD_AT + " 내려받음)로 만든 한 변 40m 육각형"],
    ["공개 범위", "기업별 수치는 참여 기업에만 비공개 제공 · 개인 위치는 40m 구역 단위 · 사진·개인 정보는 포함하지 않음"],
    ["알림", `시연용 리포트 — ${FICTION_NOTE}`],
  ];
  return "﻿" + rows.map((x) => x.map(q).join(",")).join("\r\n");
}

export default function ReportView() {
  const demo = demoAccount(useSearchParams().get("demo") || "");
  return <View key={demo} demo={demo} />; // 계정이 바뀌면 처음부터(앞 계정 숫자가 남지 않게)
}

function View({ demo }: { demo: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const p = sp.get("p") || "month";
  const c = sp.get("c") || "";
  const b = sp.get("b") || ""; // 브랜드로 열기(서버가 그 브랜드의 기업을 고른다)
  const logos = useLogosOn();
  const [code, setCode] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [data, setData] = useState<ReportData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showOps, setShowOps] = useState(true);
  const [flash, setFlash] = useState<{ key: number; item: string; road: string | null } | null>(null);
  const seen = useRef<{ view: string; last: string | null } | null>(null);

  // 고르는 사이 늦게 도착한 옛 기간·기업 응답은 버린다
  const want = `${p}|${c}|${b}`;
  const wantRef = useRef(want);
  useEffect(() => {
    wantRef.current = want;
  });

  const fetchReport = useCallback(
    (k: string) =>
      call<ReportData>(k, `/api/admin/report?p=${encodeURIComponent(p)}&c=${encodeURIComponent(c)}&b=${encodeURIComponent(b)}`).then((r) => ({ r, k, w: `${p}|${c}|${b}` })),
    [p, c, b],
  );
  const locked = useRef(false); // 잠근 뒤 늦게 온 응답이 다시 열지 않게
  const apply = useCallback(({ r, k, w }: Awaited<ReturnType<typeof fetchReport>>) => {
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
    // 같은 기업·기간에서 마지막 회수가 바뀌면 '방금 +1'
    const rep = r.data.report;
    const view = `${r.data.period.key}|${rep?.company.id ?? ""}`;
    const prev = seen.current;
    if (prev && prev.view === view && rep?.last && rep.last !== prev.last && rep.recent[0]) {
      setFlash({ key: Date.now(), item: rep.recent[0].item, road: rep.recent[0].road });
    }
    seen.current = { view, last: rep?.last ?? null };
  }, [demo]);

  // 시연 계정이거나 이 탭에서 운영 콘솔을 열었으면 바로(기간·기업을 바꿔도 다시)
  useEffect(() => {
    const saved = demo ? demoKey(demo) : sessionStorage.getItem(KEY);
    if (saved) fetchReport(saved).then(apply);
  }, [demo, fetchReport, apply]);

  // 5초마다 다시 읽기(화면이 보일 때만)
  useEffect(() => {
    if (!code) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") fetchReport(code).then(apply);
    }, POLL_MS);
    return () => clearInterval(t);
  }, [code, fetchReport, apply]);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 6000);
    return () => clearTimeout(t);
  }, [flash]);

  // 기간만 바꾸면 보던 기업 그대로(브랜드로 열었어도 그 기업 id 로 이어 감)
  function go(next: { p?: string; c?: string }) {
    const q = new URLSearchParams();
    const np = next.p ?? p;
    const nc = demo ? "" : (next.c ?? (data?.report?.company.id || c)); // 시연 계정은 자기 기업만
    if (demo) q.set("demo", demoParam(demo));
    if (np !== "month") q.set("p", np);
    if (nc) q.set("c", demoParam(nc));
    else if (b) q.set("b", b);
    setFlash(null);
    router.replace(`/report/brand${q.size ? `?${q}` : ""}`, { scroll: false });
  }

  if (!code && demo) return <DemoWait test="report-page" error={error} />;
  if (!code) {
    return (
      <main className="grid min-h-dvh place-items-center bg-ink2 px-5" data-testid="report-page" data-auth="0">
        <form
          className="w-full max-w-sm rounded-[18px] border border-white/10 bg-ink p-6"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            locked.current = false;
            apply(await fetchReport(input.trim()));
            setBusy(false);
          }}
        >
          <h1 className="font-head text-[26px] text-white">클린 파트너 리포트</h1>
          <p className="mt-1 text-[14px] text-on-dark2">참여 기업에게만 보내는 리포트예요. 운영 암호를 넣어 주세요.</p>
          <input
            type="password"
            autoComplete="current-password"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="운영 암호"
            className="mt-5 h-12 w-full rounded-[11px] border border-white/20 bg-ink2 px-4 text-[16px] text-white outline-none focus:border-lime"
            data-testid="report-code"
          />
          {error && (
            <p className="mt-2 text-[14px] text-coral" role="alert" data-testid="report-error">
              {error}
            </p>
          )}
          <button
            disabled={busy || !input}
            className="mt-4 h-12 w-full rounded-[11px] bg-lime text-[16px] font-extrabold text-ink disabled:opacity-50"
            data-testid="report-login"
          >
            열기
          </button>
          <Link href="/partner" className="mt-2 flex h-11 items-center justify-center text-[14px] font-bold text-on-dark2 underline" data-testid="report-demo">
            시연 계정으로 보기
          </Link>
        </form>
      </main>
    );
  }

  const r = data?.report ?? null;
  const live = p !== "all" && !(p.startsWith("raid:") && data?.raids.find((x) => `raid:${x.id}` === p)?.status === "ended") && !(data && Date.parse(data.period.to) < data.now); // 낮의 지난밤은 끝난 기간
  const now = data?.now ?? 0;
  const stale = !!data && data.period.key !== p; // 기간을 바꾼 뒤 새 숫자가 오기 전(옛 숫자를 흐리게)

  return (
    <main
      className="min-h-dvh bg-ink2 pb-10 print:bg-white print:pb-0"
      data-testid="report-page"
      data-auth="1"
      data-period={data?.period.key ?? ""}
      data-company={r?.company.id ?? ""}
      data-company-name={r?.company.name ?? ""}
      data-count={r?.count ?? 0}
      data-logos={logos ? "1" : "0"}
    >
      {/* 운영자 띠(시연 계정이면 계정 띠) — 인쇄·발표 땐 접기. 휴대폰은 줄을 바꿔 모두 보이고(옆으로 밀지 않음), 띠가 높아져서 위에 붙이지 않는다 */}
      <div className="no-print top-0 z-30 border-b border-white/10 bg-ink/95 px-4 py-2.5 backdrop-blur sm:sticky">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center gap-2 *:flex-none">
          <TourBack keep={!demo}>
            <Link
              href={demo ? "/partner" : "/admin"}
              className="flex h-9 items-center gap-1.5 rounded-[9px] border border-white/20 px-2.5 text-[13px] font-bold text-on-dark2"
              data-testid="report-back"
            >
              <ArrowLeft className="h-4 w-4" /> {demo ? "계정 고르기" : "운영 콘솔"}
            </Link>
          </TourBack>
          <span className="chip chip-od h-7 text-[12px]" data-testid="report-who">
            {demo ? <UserRound className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />} {demo ? `${accountName(demo)} 시연 계정` : "운영자 보기"}
          </span>
          <div className="flex max-w-full flex-wrap gap-1 rounded-[10px] bg-ink2 p-1" role="radiogroup" aria-label="기간">
            {[
              ["month", "이번 달"],
              ["night", data ? nightName(data.now) : "오늘 밤"],
              ["all", "전체"],
            ].map(([k, label]) => (
              <button
                key={k}
                role="radio"
                aria-checked={p === k}
                onClick={() => go({ p: k })}
                className={`h-8 rounded-[8px] px-3 text-[13px] font-extrabold whitespace-nowrap ${p === k ? "bg-white text-ink" : "text-on-dark2"}`}
                data-testid={`report-period-${k}`}
              >
                {label}
              </button>
            ))}
            {!demo && (
              <select
                value={p.startsWith("raid:") ? p : ""}
                onChange={(e) => e.target.value && go({ p: e.target.value })}
                className={`h-8 max-w-[180px] rounded-[8px] px-2 text-[13px] font-extrabold outline-none ${p.startsWith("raid:") ? "bg-white text-ink" : "bg-transparent text-on-dark2"}`}
                aria-label="행사 고르기"
                data-testid="report-period-raid"
              >
                <option value="">행사별로 보기…</option>
                {(data?.raids ?? []).map((x) => (
                  <option key={x.id} value={`raid:${x.id}`}>
                    {x.name} {x.starts_at ? `(${kst(x.starts_at, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })})` : "(대기)"}
                  </option>
                ))}
              </select>
            )}
          </div>
          {!demo && (
            <>
              <button
                onClick={() => setShowOps((v) => !v)}
                className="flex h-9 items-center gap-1.5 rounded-[9px] border border-white/20 px-2.5 text-[13px] font-bold text-on-dark2"
                aria-pressed={!showOps}
              >
                {showOps ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} {showOps ? "기업 목록 접기" : "기업 목록"}
              </button>
              <button
                onClick={() => setLogosOn(!logos)}
                className="flex h-9 items-center gap-1.5 rounded-[9px] border border-white/20 px-2.5 text-[13px] font-bold text-on-dark2"
                aria-pressed={logos}
                title="기업 로고 보이기 — 끄면 글자 머리"
                data-testid="report-logo-toggle"
              >
                {logos ? <ImageIcon className="h-4 w-4" /> : <ImageOff className="h-4 w-4" />} 로고 {logos ? "켬" : "끔"}
              </button>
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
            </>
          )}
        </div>
        {(demo || r?.company.id) && <CompanyNav id={demo || r?.company.id || ""} demo={!!demo} on="report" />}
        {showOps && !demo && (
          <div className="mx-auto mt-2 flex max-w-[1360px] items-center gap-2 overflow-x-auto pb-0.5" data-testid="report-companies">
            <span className="flex-none text-[12px] font-bold text-on-dark3">
              회수 {data?.totals.collected ?? 0}개 중 브랜드 확인 {data?.totals.branded ?? 0}개
            </span>
            {TAG_GROUPS.map((g) => {
              const xs = (data?.companies ?? []).filter((x) => (g.k ? x.tags.includes(g.k) : !x.tags.includes("poc") && !x.tags.includes("wish")));
              if (!xs.length) return null;
              return [
                <span key={`h-${g.label}`} className="ml-1 flex-none border-l border-white/15 pl-3 text-[12px] font-extrabold text-on-dark2">
                  {g.label}
                </span>,
                ...xs.map((x) => <CompanyChip key={x.id} x={x} on={x.id === r?.company.id} logos={logos} onClick={() => go({ c: x.id })} />),
              ];
            })}
          </div>
        )}
      </div>

      {error && (
        <p className="no-print mx-auto mt-3 max-w-[1360px] rounded-[10px] border border-coral/60 bg-coral/10 px-4 py-2 text-[14px] text-white" role="alert">
          {error}
        </p>
      )}

      {/* 기업이 받는 리포트 */}
      {/* 인쇄: A3 한 쪽에 맞게 줄인다(전체·이번 달 PDF가 1쪽인지 재서 정한 값) */}
      <article
        className={`mx-auto mt-5 max-w-[1360px] rounded-[24px] bg-paper p-4 text-text transition-opacity sm:p-8 print:mt-0 print:max-w-none print:rounded-none print:p-0 print:[zoom:0.84] ${stale ? "opacity-60" : ""}`}
        aria-busy={stale}
        data-stale={stale ? "1" : "0"}
      >
        {!data ? (
          <div className="h-[520px] animate-pulse rounded-[14px] bg-white/60" />
        ) : !r ? (
          <div className="grid min-h-[360px] place-items-center text-center" data-testid="report-empty">
            <div>
              <p className="font-head text-[24px]">이 기간에 브랜드가 보이는 회수 기록이 없어요</p>
              <p className="mt-2 text-[15px] text-muted">
                {data.period.label} 회수 {data.totals.collected}개 중 상표를 읽은 것이 없어요. 상표가 보이게 찍으면 브랜드를 알아봐요.
              </p>
            </div>
          </div>
        ) : (
          <ReportBody d={data} r={r} live={live} now={now} flash={flash} logos={logos} code={code} />
        )}
      </article>
    </main>
  );
}

type Flash = { key: number; item: string; road: string | null } | null;
function ReportBody({ d, r, live, now, flash, logos, code }: { d: ReportData; r: Report; live: boolean; now: number; flash: Flash; logos: boolean; code: string | null }) {
  const [tab, setTab] = useState<"now" | "next">("now");
  const co = r.company;
  const w = fmtWeight(r.grams);
  const areas = [...new Set(r.cells.map((c) => c.area))].filter((a): a is AreaKey => a in AREAS);
  const area: AreaKey = areas[0] ?? "kondae";
  const night = NIGHT_BARS.map((h) => r.hours[h]);
  const day = r.count - night.reduce((s, n) => s + n, 0);
  const mix = [...r.groups.slice(0, 3), ...(r.groups.length > 3 ? [{ id: "rest", name: "그 밖", count: r.groups.slice(3).reduce((s, g) => s + g.count, 0) }] : [])];
  const unbranded = d.totals.collected ? 1 - d.totals.branded / d.totals.collected : 0;
  const pv = r.prev;
  const noData = `${d.period.key === "all" ? "아직" : "이 기간"} 회수 기록이 없어요. 캠페인을 열면 여기에 쌓여요.`;
  const slot = r.quest && r.quest.weekday !== null && r.quest.hour !== null ? questWhen(r.quest.weekday, r.quest.hour) : null; // 금·토 밤 추천 시각
  const wt = (g: number) => {
    const x = fmtWeight(g);
    return `${x.v}${x.unit}`;
  };

  function download() {
    const blob = new Blob([csv(d, r)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `줍파민_클린파트너_${co.name}_${d.period.label.replace(/[\s·]+/g, "_")}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  return (
    <>
      {/* 머리 — 로고(끄면 글자 머리) · 기업 · 묶음 설명 */}
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <LogoMark name={co.name} logo={logos ? co.logo : null} size="lg" />
        <div className="min-w-0">
          <h1 className="font-head text-[30px] leading-none sm:text-[40px]" data-testid="report-company-name">
            {co.name}
          </h1>
          <p className="mt-2 text-[14px] text-muted" data-testid="report-company-sub">
            {co.mapped ? [co.sector, co.sub].filter(Boolean).join(" · ") : "기업 확인 전 브랜드"}
          </p>
        </div>
        {co.mapped && (
          <span className="flex h-8 items-center gap-1.5 rounded-full bg-lime px-3 text-[14px] font-extrabold text-ink">
            <BadgeCheck className="h-4 w-4" /> 클린 파트너
          </span>
        )}
        {live && (
          <span className="no-print flex items-center gap-1.5 text-[13.5px] font-bold text-lime-d" data-testid="report-live">
            <span className="h-2 w-2 animate-pulse rounded-full bg-lime-d" /> 실시간
          </span>
        )}
        <span className="text-[15px] text-muted sm:ml-auto" data-testid="report-period">
          {d.period.label}, {areas.length ? areas.map((a) => AREAS[a].label).join("·") : AREAS.kondae.label}
          {pv && (
            <span className="block text-[13px]" data-testid="report-compare">
              비교: {pv.label} ({kst(pv.from, { month: "numeric", day: "numeric" })} ~ {kst(pv.to, { month: "numeric", day: "numeric" })})
            </span>
          )}
        </span>
        <button
          onClick={download}
          className="flex h-11 items-center gap-1.5 rounded-[12px] bg-ink px-4 text-[15px] font-extrabold text-white print:hidden"
          data-testid="report-download"
        >
          <Download className="h-4 w-4 text-lime" /> ESG 요약 받기(CSV)
        </button>
        <button
          onClick={() => window.print()}
          className="flex h-11 items-center gap-1.5 rounded-[12px] border border-line bg-white px-4 text-[15px] font-bold text-text print:hidden"
          title="인쇄하거나 PDF로 저장"
        >
          <Printer className="h-4 w-4" /> 인쇄·PDF
        </button>
      </header>

      {/* 회수된 자사 브랜드 — 없으면 이 기업 브랜드(대상) */}
      <div className="mt-5 flex flex-wrap items-center gap-2 text-[14.5px]" data-testid="report-portfolio">
        <span className="mr-1 font-extrabold">{!r.brands.length ? "대상 브랜드" : co.mapped ? "회수된 자사 브랜드" : "회수된 브랜드"}</span>
        {r.brands.length
          ? r.brands.map((x) => (
              <span key={x.name} className="flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 font-bold" data-name={x.name}>
                {x.name} <b className="font-num text-lime-d">{x.count}</b>
              </span>
            ))
          : co.lineup.slice(0, 8).map((x) => (
              <span key={x} className="flex h-9 items-center rounded-full border border-line px-3.5 text-muted">
                {x}
              </span>
            ))}
        {co.mapped && r.brands.length > 0 && <span className="ml-1 text-[13.5px] text-muted">자사 브랜드 {co.lineup.length}종 중 {r.brands.length}종</span>}
      </div>

      {/* 방금 들어온 회수 */}
      {flash && (
        <p
          key={flash.key}
          className="no-print mt-3 flex items-center gap-2 rounded-[11px] bg-ink px-4 py-2.5 text-[15px] font-bold text-white motion-safe:animate-[report-in_0.5s_ease-out]"
          role="status"
          data-testid="report-flash"
        >
          <Sparkles className="h-4 w-4 text-lime" /> 방금 <b className="text-lime">+1</b> · {flash.road ?? "골목"}에서 {flash.item} 회수
        </p>
      )}

      {/* 핵심 숫자 */}
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4 print:grid-cols-4">
        <Kpi
          v={r.count.toLocaleString()}
          unit="개"
          label="회수한 자사 포장재"
          test="report-count"
          pulse={flash?.key}
          delta={pv && <Delta now={r.count} before={pv.count} short={pv.short} fmt={(n) => `${n.toLocaleString()}개`} test="report-delta-count" />}
        />
        <Kpi v={w.v} unit={w.unit} label="재활용으로 보낸 양(추정)" test="report-weight" delta={pv && <Delta now={r.grams} before={pv.grams} short={pv.short} fmt={wt} />} />
        <Kpi v={String(r.users)} unit="명" label="주운 청년" test="report-users" delta={pv && <Delta now={r.users} before={pv.users} short={pv.short} fmt={(n) => `${n}명`} />} />
        <Kpi v={String(r.cells.length)} unit="곳" label="회수한 골목 구역(40m)" test="report-cells" delta={pv && <Delta now={r.cells.length} before={pv.cells} short={pv.short} fmt={(n) => `${n}곳`} />} />
      </div>

      {/* 분담 비중 근거 */}
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[16px] bg-white px-5 py-4 text-[15.5px]" data-testid="report-share">
        <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 font-extrabold">
          <span className="flex items-center gap-1.5">
            <Scale className="h-5 w-5 flex-none text-lime-d" /> 상표를 알아본 쓰레기 중 {co.mapped ? "우리 제품" : "이 브랜드"}
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <b className="font-num text-[26px] leading-none text-lime-d">{pct(r.share)}</b>
            {r.rank > 0 && <span className="text-muted">(기업 중 {r.rank}위)</span>}
            <InfoTip label="비중 설명" title="이 비중은" className="text-muted" test="report-share-info">
              제도 제안 P1(서울형 생산자 참여제)이 생기면 정화 비용을 나누는 근거가 될 값이에요. 이 기간 전체 회수 {d.totals.collected.toLocaleString()}개 중 상표를 알아보지 못한 것이{" "}
              {pct(unbranded)}예요.
            </InfoTip>
          </span>
        </span>
        {r.pending > 0 && (
          <span className="ml-auto rounded-full bg-coral-50 px-3 py-1 text-[13.5px] font-bold text-[#a8331a]" data-testid="report-pending">
            수거함에 넣기 전 {r.pending}개
          </span>
        )}
      </div>

      {code && r.count > 0 && <AskPanel key={`${d.period.key}-${co.id}`} kind="brand" code={code} facts={brandFacts(d, r)} fallback={(p) => brandFallback(p, d, r)} hint="예: 캔과 병 중 무엇이 더 많아요?" />}

      <Tabs
        items={[
          { k: "now", label: "회수 현황" },
          { k: "next", label: "다음 캠페인" },
        ]}
        on={tab}
        onPick={setTab}
        test="report-tab"
      />

      {/* 회수 현황: 어디서 | 언제 · 무엇이 · 최근 회수 */}
      <TabPanel show={tab === "now"} test="report-panel-now">
        <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_1fr] print:grid-cols-[1fr_1fr]">
          <div className={`grid gap-5 ${r.count ? "" : "content-start"}`}>
            <Panel title="어디서 주웠나" sub="건대 골목 구역(40m)별 개수" full={r.count > 0}>
              {!r.count ? (
                <p className="rounded-[12px] bg-paper px-4 py-3.5 text-[15px] text-muted" data-testid="report-map-nodata">
                  {noData}
                </p>
              ) : (
              <>
              <HexMap cells={r.cells} area={area} />
              <ol className="mt-4 divide-y divide-line text-[15px]">
                {r.cells.slice(0, 4).map((c, i) => (
                  <li key={c.id} className="flex items-center gap-3 py-2.5">
                    <span
                      className={`font-num grid h-7 w-7 flex-none place-items-center rounded-full text-[13px] ${i < 3 ? "border-2 border-lime bg-ink text-lime" : "text-muted"}`}
                    >
                      {i + 1}
                    </span>
                    <b className="truncate">{c.road ?? c.id}</b>
                    <span className="ml-auto font-bold">{c.count}개</span>
                  </li>
                ))}
              </ol>
              </>
              )}
            </Panel>
          </div>
          <div className="grid content-start gap-5">
            <Panel title="언제" sub="밤 18시~새벽 5시">
              {!r.count ? (
                <p className="rounded-[12px] bg-paper px-4 py-3.5 text-[15px] text-muted" data-testid="report-hours-nodata">
                  {noData}
                </p>
              ) : night.some((n) => n > 0) ? (
                <>
                <Bars
                  test="report-hours"
                  rows={NIGHT_BARS.map((h, i) => ({ k: h, label: String(h), n: night[i] }))}
                  height={180}
                  title={(x) => `${hourLabel(x.k)} ${x.n}개`}
                />
                  {day > 0 && <p className="mt-2 text-[13px] text-muted">낮에 주운 {day}개는 빼고 셌어요</p>}
                </>
              ) : (
                <p className="rounded-[12px] bg-paper px-4 py-3.5 text-[15px] text-muted" data-testid="report-hours-empty">
                  이 기간 밤에 회수한 기록이 없어요{day > 0 ? `(낮에 ${day}개)` : ""}
                </p>
              )}
              {r.count > 0 && (
                <>
                  <p className="mt-6 mb-2 text-[14px] font-bold">요일</p>
                  <Bars
                    test="report-weekdays"
                    rows={[1, 2, 3, 4, 5, 6, 0].map((d) => ({ k: d, label: WEEKDAYS[d], n: r.weekdays[d] }))}
                    height={110}
                    title={(x) => `${WEEKDAYS[x.k]}요일 ${x.n}개`}
                  />
                </>
              )}
            </Panel>
            <Panel title="무엇이" sub="품목 구성">
              {!r.count ? (
                <p className="rounded-[12px] bg-paper px-4 py-3.5 text-[15px] text-muted" data-testid="report-items-nodata">
                  {noData}
                </p>
              ) : (
                <>
                  <div className="flex h-[28px] overflow-hidden rounded-[8px]" data-testid="report-items">
                    {mix.map((g, i) => (
                      <i key={g.id} style={{ width: `${(g.count / r.count) * 100}%`, background: MIX[i] }} title={`${g.name} ${g.count}개`} />
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-muted">
                    {mix.map((g, i) => (
                      <span key={g.id} className="flex items-center gap-1.5">
                        <i className="h-3 w-3 rounded-[3px]" style={{ background: MIX[i] }} />
                        {g.name} <b className="text-text">{pct(g.count / r.count)}</b>
                      </span>
                    ))}
                  </div>
                  <table className="mt-4 w-full text-[15px]">
                    <thead className="text-left text-[13px] text-muted">
                      <tr>
                        <th className="pb-1.5 font-bold">품목</th>
                        <th className="pb-1.5 text-right font-bold">개수</th>
                        <th className="pb-1.5 text-right font-bold">무게(추정)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.items.slice(0, 5).map((i) => {
                        const iw = fmtWeight(i.grams);
                        return (
                          <tr key={i.id} className="border-t border-line/70">
                            <td className="py-2 font-bold">
                              {i.name}
                              {!i.recycled && <span className="ml-1.5 text-[12.5px] font-medium text-muted">일반쓰레기</span>}
                            </td>
                            <td className="py-2 text-right">{i.count}</td>
                            <td className="py-2 text-right text-muted">
                              {iw.v}
                              {iw.unit}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </>
              )}
            </Panel>
            <Panel title="최근 회수" sub="수거함에 넣은 시각">
              <ul className="divide-y divide-line text-[15px]" data-testid="report-recent">
                {r.recent.map((x) => (
                  <li key={x.id} className="flex items-center gap-2.5 py-2">
                    <span className="h-2 w-2 flex-none rounded-full bg-lime-d" />
                    <b className="truncate">{x.item}</b>
                    <span className="truncate text-muted">{x.road ?? ""}</span>
                    <span className="ml-auto flex-none text-[13.5px] text-muted">{ago(x.at, now)}</span>
                  </li>
                ))}
                {r.recent.length === 0 && <li className="text-muted">아직 수거함에 들어온 것이 없어요</li>}
              </ul>
            </Panel>
          </div>
        </div>
      </TabPanel>

      {/* 다음 캠페인: 추천 퀘스트 · 그 기업이 이미 하는 일 · 줍파민이 더하는 것 */}
      <TabPanel show={tab === "next"} test="report-panel-next">
        <section className="mt-6 rounded-[20px] bg-ink p-6 text-white sm:p-8 print:break-inside-avoid" data-testid="report-quest">
            <p className="flex flex-wrap items-center gap-1.5 text-[15px] font-extrabold text-lime">
              <Sparkles className="h-5 w-5" /> 다음 달 추천 퀘스트 <span className="font-medium text-on-dark2">우리 제품 줍기 이벤트</span>
            </p>
            {r.quest ? (
              <>
                <p className="font-head mt-3 text-[26px] leading-[1.25] sm:text-[36px]">
                  {r.quest.roads.length ? r.quest.roads.join("·") : AREAS[area].label}
                  <br />
                  {slot ?? "금·토 밤"}, {r.quest.group} 주우면 점수 2배
                </p>
                <p className="mt-4 text-[14.5px] text-on-dark2" data-testid="report-quest-note">
                  {slot
                    ? `회수가 가장 많았던 골목과 금·토 밤 시각이에요${r.quest.n < 10 ? `(금·토 밤 기록 ${r.quest.n}개라 참고용)` : ""}`
                    : "금·토 밤 기록이 아직 적어 시각은 정하지 않았어요. 회수가 가장 많았던 골목이에요"}
                </p>
              </>
            ) : (
              <p className="mt-3 text-[16px] text-on-dark2">회수 기록이 쌓이면 추천해요</p>
            )}
        </section>

        {/* 그 기업이 이미 하는 일과 이어지는 점 — 공개 자료로 확인한 것만, 날짜·출처와 함께 */}
        {co.facts.length > 0 && (
          <section className="mt-5 grid gap-6 rounded-[20px] bg-white p-6 sm:p-7 lg:grid-cols-[1.5fr_1fr] print:break-inside-avoid print:grid-cols-[1.5fr_1fr]" data-testid="report-partner">
            <div>
              <p className="mb-4 flex flex-wrap items-baseline gap-x-2 text-[18px] font-extrabold">
                {co.name}
                {subjectJosa(co.name)} 이미 하고 있는 일
                <span className="text-[13px] font-medium text-muted">공개 보도 기준, 협업 의사 확인 전</span>
              </p>
              <ul className="grid gap-3.5">
                {co.facts.map((f) => (
                  <li key={f.t} className="flex items-start gap-2.5" data-testid="report-fact">
                    <span
                      className={`font-num mt-px flex h-7 w-[68px] flex-none items-center justify-center rounded-[8px] text-[12.5px] font-extrabold ${
                        f.kind === "제도" ? "bg-coral-50 text-[#a8331a]" : f.kind === "본선" ? "bg-lime text-ink" : "bg-lime-50 text-lime-d"
                      }`}
                      title={f.kind}
                    >
                      {f.when}
                    </span>
                    <div className="min-w-0 text-[15.5px] leading-snug">
                      {f.kind !== "활동" && <b className="mr-1 text-[13px] text-muted">{f.kind}</b>}
                      <span className="font-bold">{f.t}</span>
                      <a href={f.url} target="_blank" rel="noreferrer" className="ml-1.5 inline-flex items-center gap-0.5 text-[13px] text-muted underline">
                        {f.src} <ExternalLink className="h-3 w-3 print:hidden" />
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-[16px] bg-ink p-5 text-white sm:p-6">
              <p className="flex items-center gap-1.5 text-[14px] font-extrabold text-lime">
                <Handshake className="h-4 w-4" /> 줍파민이 더하는 것
              </p>
              <p className="mt-2 text-[16.5px] leading-snug font-bold">{co.link}</p>
              {co.quest && (
                <>
                  <p className="mt-4 text-[14px] font-extrabold text-lime">함께 해 볼 실증</p>
                  <p className="mt-1.5 text-[15.5px] leading-snug" data-testid="report-partner-quest">
                    {co.quest}
                  </p>
                </>
              )}
            </div>
          </section>
        )}
      </TabPanel>

      <p className="mt-6 flex flex-wrap items-center gap-1 text-[12.5px] text-muted">
        시연용 리포트예요. {FICTION_NOTE}.
        <span className="ml-1 inline-flex items-center gap-1 whitespace-nowrap print:hidden">
        숫자 기준
        <InfoTip label="숫자 기준" title="숫자 기준" className="text-muted" test="report-basis">
          <span className="block">회수: 청년이 줍고 수거함 QR로 확인까지 끝낸 것</span>
          <span className="block">브랜드: AI가 상표 글자·로고를 읽은 것. 길거리 쓰레기는 절반 정도 브랜드를 알아볼 수 없어요. 국내 제조·수입·유통사 기준으로 기업에 묶어요.</span>
          <span className="block">무게: 품목별 빈 용기 평균 무게로 추정</span>
          <span className="block">구역: 음식점 인허가(OA-23056, OA-23059, {FOOD_AT} 내려받음)로 만든 한 변 40m 육각형</span>
        </InfoTip>
        </span>
        <span className="ml-2 inline-flex items-center gap-1 whitespace-nowrap print:hidden">
        데이터 공개 범위
        <InfoTip label="데이터 공개 범위" title="데이터 공개 범위" className="text-muted" test="report-scope">
          <span className="block">모두에게: 품목·재질 지도만 공개</span>
          <span className="block">참여 기업만: 자사 브랜드 수치(이 리포트)</span>
          <span className="block">저장 안 함: 사진·얼굴·개인 위치(위치는 40m 구역까지만)</span>
          <span className="block">배지: 참여 기업에 &lsquo;클린 파트너&rsquo; 인증</span>
        </InfoTip>
        </span>
      </p>
      <p className="mt-1 hidden text-[10.5px] leading-relaxed text-muted print:block">
        회수는 청년이 줍고 수거함 QR로 확인까지 끝낸 것, 브랜드는 AI가 상표를 읽은 것(국내 제조·수입·유통사 기준), 무게는 품목별 빈 용기 평균 무게로 추정, 구역은 음식점 인허가({FOOD_AT} 내려받음)로 만든 한 변 40m 육각형이에요.
      </p>
    </>
  );
}

/** 세로 막대(가장 많은 것 진한 연두, 위에 개수) */
function Bars({ rows, height, title, test }: { rows: { k: number; label: string; n: number }[]; height: number; title: (x: { k: number; n: number }) => string; test: string }) {
  const max = Math.max(1, ...rows.map((x) => x.n));
  const peak = Math.max(...rows.map((x) => x.n));
  return (
    <div className="flex items-end gap-[5px]" style={{ height }} data-testid={test}>
      {rows.map((x) => {
        const top = x.n > 0 && x.n === peak;
        return (
          <div key={x.k} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={title(x)}>
            {x.n > 0 && <span className={`font-num text-[13.5px] ${top ? "text-lime-d" : "text-muted"}`}>{x.n}</span>}
            <span className={`w-full rounded-t-[5px] ${top ? "bg-lime-d" : "bg-[#BFD88A]"}`} style={{ height: `${x.n ? Math.max(4, (x.n / max) * 72) : 0}%` }} />
            <span className={`text-[13px] ${top ? "font-bold text-text" : "text-muted"}`}>{x.label}</span>
          </div>
        );
      })}
    </div>
  );
}

function Kpi({ v, unit, label, test, pulse, delta }: { v: string; unit: string; label: string; test: string; pulse?: number; delta?: ReactNode }) {
  return (
    <div
      key={pulse}
      className={`rounded-[16px] bg-white px-5 py-5 ${pulse ? "motion-safe:animate-[report-pop_0.9s_ease-out]" : ""}`}
      data-testid={test}
      data-value={v}
    >
      <p className="text-[14px] font-bold text-muted">{label}</p>
      <p className="font-num mt-2 text-[34px] leading-none sm:text-[40px]">
        {v}
        <small className="ml-0.5 font-sans text-[0.42em] font-extrabold">{unit}</small>
      </p>
      {delta}
    </div>
  );
}

function Panel({ title, sub, children, full }: { title: string; sub: string; children: ReactNode; full?: boolean }) {
  return (
    <section className={`rounded-[20px] bg-white p-5 sm:p-6 print:break-inside-avoid ${full ? "h-full" : ""}`}>
      <p className="mb-4 flex flex-wrap items-baseline gap-x-2 text-[18px] font-extrabold">
        {title}
        <span className="text-[13.5px] font-medium text-muted">{sub}</span>
      </p>
      {children}
    </section>
  );
}

/** 주격 조사 이/가 — 한글은 받침, 영문·숫자는 읽는 소리 끝(엘·엠·엔·알, 영·일·삼·육·칠·팔)으로 */
function subjectJosa(name: string) {
  const ch = name.trim().slice(-1);
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 ? "이" : "가";
  return /[lmnr013678]/i.test(ch) ? "이" : "가";
}

function CompanyChip({ x, on, logos, onClick }: { x: ReportCompanyChip; on: boolean; logos: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`chip h-9 flex-none text-[13px] ${logos && x.logo ? "pl-1.5" : ""} ${on ? "chip-lime" : "chip-od"} ${x.count === 0 && !on ? "opacity-60" : ""}`}
      data-testid="report-company"
      data-id={x.id}
      data-count={x.count}
    >
      {logos && x.logo && <LogoMark name={x.name} logo={x.logo} size="sm" />}
      {x.name}
      <span className="font-num opacity-70">{x.count}</span>
    </button>
  );
}

