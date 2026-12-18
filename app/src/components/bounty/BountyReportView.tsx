"use client";
// 자사 쓰레기 회수 후원 리포트(기업 화면, docs/22 '브랜드 현상금') — 기업이 보는 말은 담백하게: 확인된 회수, 후원 효과, 청구 내역.
// 참가자 화면의 '본가 방·사례금·호패'와 같은 기록이다. 1건 = 사진 인식 + 수거함 QR 로 넣은 자사 포장재 1개(체험 수거함은 따로 세고 청구하지 않음).
// 들어가는 길: 기업·구청 화면(/partner)의 시연 계정(?demo=기업) 또는 운영 콘솔 암호(이 탭에 저장된 값). 10초마다 다시 읽는다.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Download, Lock, Printer, UserRound } from "lucide-react";
import { LogoMark } from "@/components/report/Logo";
import { accountName, demoKey } from "@/lib/accounts";
import type { Logo } from "@/lib/partners";

const KEY = "jupamin-admin"; // 운영 콘솔과 같은 저장 칸
const POLL_MS = 10_000;

type Data = {
  houses: { partnerId: string; house: string }[];
  company: { id: string; name: string; logo: Logo | null };
  campaign: null | {
    id: string; house: string; items: { id: string; name: string }[]; points: number; wonPerPoint: number; budgetWon: number; spentWon: number; minConf: number;
    startsAt: string; endsAt: string; status: string; brands: number;
  };
  count: number;
  trial: number;
  people: number;
  repeat: number;
  won: number;
  fee: number;
  total: number;
  blurry: number;
  lift: { beforeDays: number; duringDays: number; fair: boolean; fairDays: number; fairN: number; ours: Side; others: Side };
  byRoad: { k: string; n: number }[];
  byItem: { k: string; n: number }[];
  recent: { at: string; item: string; brand: string | null; road: string | null; won: number; trial: boolean; id: string }[];
};
type Side = { before: number; during: number; ratio: number | null; n: { before: number; during: number } };

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const kst = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", ...o }).format(new Date(iso));
const day = (iso: string) => kst(iso, { year: "numeric", month: "numeric", day: "numeric" });
const times = (s: Side) => (s.ratio !== null ? `${s.ratio.toLocaleString("ko-KR")}배` : s.n.during > 0 ? "새로 생김" : "변화 없음");

export default function BountyReportView() {
  const sp = useSearchParams();
  const demo = sp.get("demo") || "";
  const [c, setC] = useState(sp.get("c") || "");
  const [code, setCode] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 읽기와 화면 바꾸기를 나눈다(읽는 동안 다른 기업을 고르면 늦게 온 응답은 그대로 덮어도 다음 읽기에서 맞춰짐)
  const fetchData = useCallback(
    async (k: string) => {
      const res = await fetch(`/api/admin/bounty?c=${encodeURIComponent(c)}`, { headers: { "x-admin-key": k } }).catch(() => null);
      const d = res ? await res.json().catch(() => ({})) : {};
      return { k, status: res?.status ?? 0, ok: !!res?.ok, d };
    },
    [c],
  );
  const apply = useCallback(
    ({ k, status, ok, d }: Awaited<ReturnType<typeof fetchData>>) => {
      if (status === 0) return setError("인터넷 연결을 확인해 주세요");
      if (status === 401) {
        if (!demo) sessionStorage.removeItem(KEY);
        setCode(null);
        return setError(d.message || "운영 암호가 맞지 않아요");
      }
      if (!ok) return setError(d.message || "불러오지 못했어요");
      if (!demo) sessionStorage.setItem(KEY, k);
      setCode(k);
      setError(null);
      setData(d as Data);
    },
    [demo],
  );
  const load = useCallback((k: string) => void fetchData(k).then(apply), [fetchData, apply]);

  useEffect(() => {
    const saved = demo ? demoKey(demo) : sessionStorage.getItem(KEY);
    if (saved) fetchData(saved).then(apply);
  }, [demo, fetchData, apply]);
  useEffect(() => {
    if (!code) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") fetchData(code).then(apply);
    }, POLL_MS);
    return () => clearInterval(t);
  }, [code, fetchData, apply]);

  if (!code && !data) {
    return (
      <main className="grid min-h-dvh place-items-center bg-ink2 px-5" data-testid="bounty-report" data-auth="0">
        <form
          className="w-full max-w-sm rounded-[18px] border border-white/12 bg-ink p-5 text-on-dark"
          onSubmit={(e) => {
            e.preventDefault();
            if (input.trim()) load(input.trim());
          }}
        >
          <p className="font-head text-[22px] text-white">자사 쓰레기 회수 후원</p>
          <p className="mt-1 text-[14px] text-on-dark2">운영 암호를 넣거나, 기업·구청 화면에서 시연 계정을 골라 주세요.</p>
          <input
            type="password"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="mt-4 h-12 w-full rounded-[10px] border border-white/20 bg-ink2 px-3 text-[16px] text-white outline-none"
            placeholder="운영 암호"
            aria-label="운영 암호"
          />
          {error && <p className="mt-2 text-[13px] text-coral">{error}</p>}
          <button className="mt-3 h-12 w-full rounded-[10px] bg-lime text-[16px] font-extrabold text-ink">열기</button>
          <Link href="/partner" className="mt-3 block text-center text-[13.5px] font-bold text-on-dark2 underline">
            시연 계정 고르기
          </Link>
        </form>
      </main>
    );
  }

  const cp = data?.campaign;
  const left = cp ? Math.max(0, cp.budgetWon - cp.spentWon) : 0;
  const csv = () => {
    if (!data) return;
    const rows = [
      ["시각", "품목", "읽은 상표", "골목", "넣은 곳", "청구(원)", "기록 번호"],
      ...data.recent.map((r) => [kst(r.at, { dateStyle: "short", timeStyle: "short" }), r.item, r.brand ?? "", r.road ?? "", r.trial ? "체험 수거함(청구 안 함)" : "수거함 QR", String(r.won), r.id]),
    ];;
    const blob = new Blob(["\ufeff" + rows.map((r) => r.map((x) => `"${x.replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `회수내역_${data.company.name}.csv`;
    a.click();
  };

  return (
    <main className="min-h-dvh bg-ink2 pb-10 text-on-dark print:bg-white print:pb-0" data-testid="bounty-report" data-auth="1" data-company={data?.company.id ?? ""} data-count={data?.count ?? 0}>
      <div className="no-print sticky top-0 z-30 border-b border-white/10 bg-ink/95 px-4 py-2.5 backdrop-blur">
        <div className="mx-auto flex max-w-[1100px] flex-wrap items-center gap-2">
          <Link href={demo ? "/partner" : "/admin"} className="flex h-9 items-center gap-1.5 rounded-[9px] border border-white/20 px-2.5 text-[13px] font-bold text-on-dark2">
            <ArrowLeft className="h-4 w-4" /> {demo ? "계정 고르기" : "운영 콘솔"}
          </Link>
          <span className="chip chip-od h-7 text-[12px]">
            {demo ? <UserRound className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />} {demo ? `${accountName(demo)} 시연 계정` : "운영자 보기"}
          </span>
          {!demo && !!data?.houses.length && (
            <select
              value={data.company.id}
              onChange={(e) => setC(e.target.value)}
              className="h-9 rounded-[9px] bg-ink2 px-2 text-[13px] font-extrabold text-white outline-none"
              aria-label="기업 고르기"
              data-testid="bounty-company"
            >
              {data.houses.map((h) => (
                <option key={h.partnerId} value={h.partnerId}>
                  {h.house}
                </option>
              ))}
            </select>
          )}
          <Link href={demo ? `/report/brand?demo=${demo}&p=all` : "/report/brand"} className="ml-auto flex h-9 items-center rounded-[9px] border border-white/20 px-2.5 text-[13px] font-bold text-on-dark2">
            클린 파트너 리포트
          </Link>
          <button onClick={() => window.print()} className="flex h-9 items-center gap-1.5 rounded-[9px] border border-white/20 px-2.5 text-[13px] font-bold text-on-dark2">
            <Printer className="h-4 w-4" /> 인쇄
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-[1100px] px-4 pt-5">
        {error && <p className="mb-3 rounded-[10px] bg-coral/15 px-3 py-2 text-[14px] text-coral">{error}</p>}
        {!data ? (
          <p className="text-on-dark2">불러오는 중…</p>
        ) : !cp ? (
          <div className="rounded-[18px] border border-dashed border-white/20 p-6 text-center" data-testid="bounty-none">
            <p className="font-head text-[22px] text-white">{data.company.name}</p>
            <p className="mt-2 text-[15px] text-on-dark2">진행 중인 자사 쓰레기 회수 후원이 없어요.</p>
          </div>
        ) : (
          <>
            <header className="flex flex-wrap items-center gap-3">
              <LogoMark name={data.company.name} logo={data.company.logo} size="lg" />
              <div className="min-w-0">
                <h1 className="font-head text-[26px] leading-tight text-white sm:text-[30px]">{data.company.name} 자사 쓰레기 회수 후원</h1>
                <p className="mt-0.5 text-[14px] text-on-dark2">
                  {day(cp.startsAt)}~{day(new Date(Date.parse(cp.endsAt) - 1).toISOString())} · 건대 골목 · 대상 {cp.items.map((i) => i.name).join(", ")}
                </p>
              </div>
              <span className="ml-auto flex flex-wrap gap-1.5">
                <span className="chip chip-coral h-7 text-[12.5px]" data-testid="bounty-example">예시, 실제 제휴 아님</span>
                <span className={`chip h-7 text-[12.5px] ${cp.status === "live" ? "chip-lime" : "chip-od"}`}>{cp.status === "live" ? "시연 중" : "끝남"}</span>
              </span>
            </header>

            <section className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4" data-testid="bounty-kpi">
              <Kpi
                label="확인된 회수"
                value={`${data.count.toLocaleString("ko-KR")}개`}
                note={`사진은 1개씩 인식, 수거함 QR로 넣은 것만 셈${data.trial ? `. 체험 수거함 ${data.trial}개는 따로(청구 안 함)` : ""}`}
                test="bounty-count"
              />
              <Kpi label="참여한 청년" value={`${data.people.toLocaleString("ko-KR")}명`} note={`다른 밤에 다시 온 사람 ${data.repeat}명`} />
              <Kpi
                label="후원 효과(어림)"
                value={data.lift.fair ? times(data.lift.ours) : "모으는 중"}
                note={
                  data.lift.fair
                    ? `하루 평균 후원 전 ${data.lift.ours.before}개 → 후원 중 ${data.lift.ours.during}개`
                    : `후원 ${data.lift.fairDays}일, 양쪽 ${data.lift.fairN}개씩 모이면 계산해요`
                }
                test="bounty-lift"
              />
              <Kpi label="사례금 예산" value={`${Math.round((cp.spentWon / cp.budgetWon) * 100)}% 사용`} note={`${won(cp.spentWon)} 사용, ${won(left)} 남음`} bar={cp.spentWon / cp.budgetWon} />
            </section>

            <div className="mt-3 grid gap-3 lg:grid-cols-[1.15fr_1fr]">
              <section className="rounded-[18px] border border-white/10 bg-ink p-4" data-testid="bounty-compare">
                <h2 className="text-[16px] font-extrabold text-white">후원 효과 비교</h2>
                <p className="mt-0.5 text-[13px] text-on-dark2">
                  상표가 읽힌 줍기를 두 묶음으로 나눠 봐요. 후원 전 {data.lift.beforeDays}일, 후원 중 {data.lift.duringDays >= 1 ? `${data.lift.duringDays}일` : "하루 안 됨"}.
                  {!data.lift.fair && ` 후원 ${data.lift.fairDays}일, 양쪽 ${data.lift.fairN}개씩 모이기 전에는 개수만 보여요.`}
                </p>
                <Compare title={`${cp.house} 제품`} s={data.lift.ours} fair={data.lift.fair} hi />
                <Compare title="같은 품목, 후원하지 않은 다른 회사 제품" s={data.lift.others} fair={data.lift.fair} />
                <p className="mt-3 text-[12.5px] leading-snug text-on-dark3">
                  다른 회사 제품도 똑같이 늘었다면 날씨나 인파 때문이에요. 우리 제품만 더 늘어난 만큼을 후원 효과로 어림해요. 사례금 때문에 상표가 보이게 찍는 사람이 늘어난
                  영향도 섞여 있어요. 지금 숫자는 시연 기록이에요.
                </p>
              </section>
              <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                <Ranks title="어느 골목에서" list={data.byRoad} test="bounty-roads" />
                <Ranks title="어떤 품목이" list={data.byItem} test="bounty-items" />
              </section>
            </div>

            <section className="mt-3 rounded-[18px] border border-white/10 bg-ink p-4" data-testid="bounty-invoice">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[16px] font-extrabold text-white">청구 내역</h2>
                <span className="text-[12px] text-on-dark3">표는 최근 12건, CSV는 전체</span>
                <span className="text-[13px] text-on-dark2">
                  1건 = 확인된 회수 1개. 1개당 {won(Math.round(cp.points * cp.wonPerPoint * 1.2))}(사례금 {won(cp.points * cp.wonPerPoint)}, 확인 수수료{" "}
                  {won(Math.round(cp.points * cp.wonPerPoint * 0.2))})
                </span>
                <button onClick={csv} className="no-print ml-auto flex h-9 items-center gap-1.5 rounded-[9px] border border-white/20 px-2.5 text-[13px] font-bold text-on-dark2" data-testid="bounty-csv">
                  <Download className="h-4 w-4" /> CSV
                </button>
              </div>
              <dl className="mt-3 grid gap-1.5 text-[14.5px] sm:max-w-md">
                <Line k={`사례금(청년 보상, ${data.count}개)`} v={won(data.won)} />
                <Line k="확인 수수료(20%)" v={won(data.fee)} />
                <Line k={`${day(cp.startsAt)}부터 지금까지 청구 예정액`} v={won(data.total)} strong />
              </dl>
              <p className="mt-2 text-[12.5px] leading-snug text-on-dark3">
                사례금은 청년에게 포인트로 가요. 포인트는 건대 골목 가게 쿠폰으로 바꿀 수 있어요. 골목 참여비(거점, 기본 보상, AI, 보험)는 계약서 기준으로 따로 청구해요.
                {data.trial > 0 && ` 체험 수거함(행사장, QR 없이)으로 넣은 ${data.trial}개는 청구하지 않아요.`}
                {data.blurry > 0 && ` 상표가 흐려 확신이 낮았던 ${data.blurry}개는 청구에서 뺐어요.`}
              </p>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-[13.5px]">
                  <thead className="text-[12px] text-on-dark3">
                    <tr className="border-b border-white/10">
                      <th className="py-1.5 font-bold">시각</th>
                      <th className="font-bold">품목</th>
                      <th className="font-bold">읽은 상표</th>
                      <th className="font-bold">골목</th>
                      <th className="text-right font-bold">청구</th>
                    </tr>
                  </thead>
                  <tbody data-testid="bounty-rows">
                    {data.recent.slice(0, 12).map((r) => (
                      <tr key={r.id + r.at} className="border-b border-white/5 text-on-dark">
                        <td className="py-1.5 whitespace-nowrap">{kst(r.at, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })}</td>
                        <td>{r.item}</td>
                        <td>{r.brand ?? "-"}</td>
                        <td>{r.road ?? "-"}</td>
                        <td className="text-right font-bold">{r.trial ? <span className="font-semibold text-on-dark3">체험, 청구 안 함</span> : won(r.won)}</td>
                      </tr>
                    ))}
                    {!data.recent.length && (
                      <tr>
                        <td colSpan={5} className="py-4 text-center text-on-dark2">
                          아직 회수 기록이 없어요
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
            <p className="mt-4 text-center text-[12px] text-on-dark3">시연용 예시예요. 실제 제휴가 아니고, 숫자는 시연 중 쌓인 기록이에요.</p>
          </>
        )}
      </div>
    </main>
  );
}

function Kpi({ label, value, note, bar, test }: { label: string; value: string; note: string; bar?: number; test?: string }) {
  return (
    <div className="rounded-[16px] border border-white/10 bg-ink p-3.5" data-testid={test}>
      <p className="text-[12.5px] font-bold text-on-dark2">{label}</p>
      <p className="font-num mt-1 text-[26px] leading-none text-white">{value}</p>
      {bar !== undefined && (
        <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-white/10">
          <span className="block h-full rounded-full bg-lime" style={{ width: `${Math.min(100, Math.max(2, bar * 100))}%` }} />
        </span>
      )}
      <p className="mt-1.5 text-[12px] leading-snug text-on-dark3">{note}</p>
    </div>
  );
}

function Compare({ title, s, fair, hi = false }: { title: string; s: Side; fair: boolean; hi?: boolean }) {
  const max = Math.max(s.before, s.during, 0.1);
  if (!fair)
    // 기간·개수가 모자라면 하루 평균·막대 없이 개수만(몇 시간 숫자로 부풀리지 않게)
    return (
      <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-[13px]" data-testid="bounty-compare-row">
        <span className={`font-extrabold ${hi ? "text-lime" : "text-on-dark"}`}>{title}</span>
        <span className="text-on-dark2">
          후원 전 <b className="text-on-dark">{s.n.before}개</b>, 후원 중 <b className="text-on-dark">{s.n.during}개</b>
        </span>
      </div>
    );
  return (
    <div className="mt-3">
      <p className={`text-[13.5px] font-extrabold ${hi ? "text-lime" : "text-on-dark"}`}>
        {title} {fair && <span className="font-bold text-on-dark3">{times(s)}</span>}
      </p>
      {(
        [
          ["후원 전", s.before, s.n.before],
          ["후원 중", s.during, s.n.during],
        ] as const
      ).map(([k, v, n]) => (
        <div key={k} className="mt-1 grid grid-cols-[52px_1fr_92px] items-center gap-2 text-[12.5px]">
          <span className="text-on-dark2">{k}</span>
          <span className="h-3 overflow-hidden rounded-full bg-white/8">
            <span className={`block h-full rounded-full ${hi ? "bg-lime" : "bg-on-dark3"}`} style={{ width: `${(v / max) * 100}%` }} />
          </span>
          <span className="text-right text-on-dark">
            하루 {v}개 <span className="text-on-dark3">({n})</span>
          </span>
        </div>
      ))}
    </div>
  );
}

function Ranks({ title, list, test }: { title: string; list: { k: string; n: number }[]; test: string }) {
  const max = Math.max(1, ...list.map((x) => x.n));
  return (
    <div className="rounded-[18px] border border-white/10 bg-ink p-4" data-testid={test}>
      <h2 className="text-[15px] font-extrabold text-white">{title}</h2>
      {list.length ? (
        <ul className="mt-2 grid gap-1.5">
          {list.map((x) => (
            <li key={x.k} className="grid grid-cols-[1fr_auto] items-center gap-x-2 text-[13px]">
              <span className="truncate text-on-dark">{x.k}</span>
              <b className="text-right text-white">{x.n}개</b>
              <span className="col-span-2 h-1.5 overflow-hidden rounded-full bg-white/8">
                <span className="block h-full rounded-full bg-lime/80" style={{ width: `${(x.n / max) * 100}%` }} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-[13px] text-on-dark2">아직 기록이 없어요</p>
      )}
    </div>
  );
}

function Line({ k, v, strong = false }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className={`flex items-center justify-between ${strong ? "border-t border-white/15 pt-1.5 text-[16px] font-extrabold text-white" : "text-on-dark"}`}>
      <dt>{k}</dt>
      <dd className={strong ? "text-lime" : ""}>{v}</dd>
    </div>
  );
}
