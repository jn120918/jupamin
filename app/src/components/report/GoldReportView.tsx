"use client";
// 이웃 기부 미션 리포트(기업 화면, docs/24 '금 나와라 뚝딱') — 기업이 보는 말은 담백하게: 진행, 단계 달성, 참여, 셈 기준, 돈의 흐름, 미션 달성 증서(예시).
// 참가자 화면의 '방망이 금빛'과 같은 셈이다(/api/gold, 공개 묶음 숫자만). 시연 후원사는 가상 기업 반짝음료(실제 기업과 무관) — 두 번째 미션.
// 기부금은 기업이 받는 곳에 직접 낸다. 줍파민은 받지도 옮기지도 않고, 미션 운영비(퀘스트 후원)만 받는다. 10초마다 다시 읽는다.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Printer, UserRound } from "lucide-react";
import CompanyNav from "@/components/report/CompanyNav";
import TourBack from "@/components/TourBack";
import { LogoMark } from "@/components/report/Logo";
import NumUnit from "@/components/report/NumUnit";
import { accountName, demoAccount } from "@/lib/accounts";
import { GOLD, bonusSoFar, goldTop, wonKo, type GoldState } from "@/lib/gold";
import { FICTION_NOTE, PARTNER_BY_ID } from "@/lib/partners";

const POLL_MS = 10_000;
const kst = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", ...o }).format(new Date(iso));
const when = (iso: string) => kst(iso, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const hm = (iso: string) => kst(iso, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
// 받침에 따라 조사(반짝음료 → 와/가)
const batchim = (w: string) => {
  const c = w.charCodeAt(w.length - 1) - 0xac00;
  return c >= 0 && c <= 11171 && c % 28 !== 0;
};
const jo = (w: string, a: string, b: string) => `${w}${batchim(w) ? a : b}`;

export default function GoldReportView() {
  const demo = demoAccount(useSearchParams().get("demo") || "");
  const [g, setG] = useState<GoldState | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const read = async () => {
      const res = await fetch("/api/gold?detail=1", { cache: "no-store" }).catch(() => null);
      const d = res ? ((await res.json().catch(() => ({}))) as { mission?: GoldState | null; message?: string }) : {};
      if (!live) return;
      if (!res) return setError("인터넷 연결을 확인해 주세요");
      if (!res.ok || !d.mission) return setError(d.message || "불러오지 못했어요");
      setError(null);
      setG(d.mission);
    };
    void read();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void read();
    }, POLL_MS);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);

  const partner = PARTNER_BY_ID[g?.sponsorId ?? GOLD.sponsorId];
  const name = partner?.name ?? g?.sponsor ?? "";
  const top = g ? goldTop(g) : 1;
  const bonus = g ? bonusSoFar(g) : 0;
  const maxBonus = g ? g.stages.reduce((a, s) => a + s.bonusWon, 0) : 0;
  const status = !g ? "" : g.state === "soon" ? "시작 전" : g.state === "live" ? "진행 중" : "끝남";

  return (
    <main className="min-h-dvh bg-ink2 pb-10 text-on-dark print:bg-white print:pb-0 print:text-ink" data-testid="gold-report" data-state={g?.state ?? ""} data-n={g?.n ?? 0}>
      <div className="no-print top-0 z-30 border-b border-white/10 bg-ink/95 px-4 py-2.5 backdrop-blur sm:sticky">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center gap-2">
          <TourBack keep={!demo}>
            <Link href={demo ? "/partner" : "/admin"} className="flex h-9 items-center gap-1.5 rounded-[9px] border border-white/20 px-2.5 text-[13px] font-bold text-on-dark2">
              <ArrowLeft className="h-4 w-4" /> {demo ? "계정 고르기" : "운영 콘솔"}
            </Link>
          </TourBack>
          {demo && (
            <span className="chip chip-od h-7 text-[12px]">
              <UserRound className="h-3.5 w-3.5" /> {accountName(demo)} 시연 계정
            </span>
          )}
          <button
            onClick={() => window.print()}
            className="ml-auto flex h-9 items-center gap-1.5 rounded-[9px] border border-white/20 px-2.5 text-[13px] font-bold text-on-dark2"
            aria-label="인쇄·PDF"
          >
            <Printer className="h-4 w-4" /> <span className="hidden min-[380px]:inline">인쇄·PDF</span>
          </button>
        </div>
        <CompanyNav id={demo || g?.sponsorId || GOLD.sponsorId} demo={!!demo} on="gold" />
      </div>

      <div className="mx-auto max-w-[1360px] px-4 pt-5">
        {error && <p className="mb-3 rounded-[10px] bg-coral/15 px-3 py-2 text-[14px] text-coral">{error}</p>}
        {!g ? (
          <p className="text-on-dark2">불러오는 중…</p>
        ) : (
          <>
            <header className="flex flex-wrap items-center gap-3">
              <LogoMark name={name} logo={partner?.logo ?? null} size="lg" />
              <div className="min-w-0">
                <h1 className="font-head text-[26px] leading-tight text-white sm:text-[30px] print:text-ink">{name} 이웃 기부 미션</h1>
                <p className="mt-0.5 text-[14px] text-on-dark2 print:text-ink/70">
                  참가자 화면 이름 &lsquo;금 나와라 뚝딱&rsquo; · {when(g.startsAt)}~{hm(g.endsAt)} · 받는 곳 {g.cause}(예시, 협의 전)
                </p>
              </div>
              <span className="flex flex-wrap gap-1.5 sm:ml-auto">
                <span className="chip chip-coral h-7 text-[12.5px]" data-testid="gold-report-example" title={FICTION_NOTE}>가상 기업 예시, 실제 기부 아님</span>
                <span className={`chip h-7 text-[12.5px] ${g.state === "live" ? "chip-lime" : "chip-od"}`}>{status}</span>
              </span>
            </header>

            <section className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="gold-report-kpi">
              <Kpi label="정화(미션 셈)" value={`${g.n}/${top}마리`} note={`한 사람 ${g.perPerson}마리까지 셈${g.detail?.capped ? `. 넘친 ${g.detail.capped}건은 빼고 셈` : ""}`} bar={g.n / top} />
              <Kpi label="참여한 사람" value={`${g.people}명`} note="서로 다른 계정 수(익명 포함)" />
              <Kpi label="약속한 기부" value={wonKo(g.pledgeWon)} note="목표와 상관없이 꼭 전달(예시)" />
              <Kpi label="덤" value={`${wonKo(bonus)} / ${wonKo(maxBonus)}`} note="단계를 채울 때마다 더해짐(예시)" bar={maxBonus ? bonus / maxBonus : 0} />
            </section>

            <section className="mt-4 rounded-[18px] border border-white/10 bg-ink p-5 print:border-ink/20 print:bg-white" data-testid="gold-report-stages">
              <h2 className="text-[17px] font-extrabold text-white print:text-ink">진행</h2>
              <ol className="mt-3 grid gap-2.5 sm:grid-cols-3">
                <Step title="시작" sub={when(g.startsAt)} done={g.state !== "soon"} note={`약속한 기부 ${wonKo(g.pledgeWon)} 공개`} />
                {g.stages.map((s, i) => (
                  <Step
                    key={s.at}
                    title={`${i + 1}단계 · ${s.at}마리`}
                    sub={s.reachedAt ? `${when(s.reachedAt)} 달성` : g.state === "ended" ? "미달성" : `${Math.max(0, s.at - g.n)}마리 남음`}
                    done={!!s.reachedAt}
                    note={`덤 +${wonKo(s.bonusWon)}${s.reachedAt ? " 확정" : ""}`}
                  />
                ))}
              </ol>
            </section>

            <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
              <section className="rounded-[18px] border border-white/10 bg-ink p-5 print:border-ink/20 print:bg-white" data-testid="gold-report-items">
                <h2 className="text-[17px] font-extrabold text-white print:text-ink">무엇을 정화했나</h2>
                {g.detail?.byItem.length ? (
                  <ul className="mt-3 grid gap-2">
                    {g.detail.byItem.map((x) => (
                      <li key={x.k} className="flex items-center gap-2 text-[14px]">
                        <span className="w-24 flex-none truncate text-on-dark2 print:text-ink/70">{x.k}</span>
                        <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/10">
                          <span className="block h-full rounded-full bg-[#f2c14e]" style={{ width: `${(x.n / g.detail!.byItem[0].n) * 100}%` }} />
                        </span>
                        <b className="font-num w-10 flex-none text-right text-white print:text-ink">{x.n}</b>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-[14px] text-on-dark2">{g.state === "soon" ? `${when(g.startsAt)}부터 세요.` : "아직 정화 기록이 없어요."}</p>
                )}
              </section>
              <section className="rounded-[18px] border border-white/10 bg-ink p-5 text-[14px] leading-relaxed text-on-dark2 print:border-ink/20 print:bg-white print:text-ink/80">
                <h2 className="text-[17px] font-extrabold text-white print:text-ink">셈 기준과 돈의 흐름</h2>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  <li>수거함에 넣어 점수를 받은 정화만 셈(사진 인식, 같은 사진 막기, 보상 시간, 하룻밤 상한, 칸 몫을 거침). 한 사람 {g.perPerson}마리까지.</li>
                  <li>한계: 실제로 넣는 순간은 아직 보지 못함. 다음 단계는 넣는 순간을 확인하는 수거함.</li>
                  <li>이 화면 숫자는 본선장 시연 기록(체험 수거함 포함)이에요. 건대 골목 수치가 아니에요.</li>
                  <li>
                    <b className="text-white print:text-ink">미션 운영비</b>(퀘스트 후원)는 줍파민에, <b className="text-white print:text-ink">기부금</b>은 {jo(name, "이", "가")} 받는 곳에 직접
                    내요. 영수증도 받는 곳이 발급해요. 줍파민은 기부금을 받지도 옮기지도 않아요.
                  </li>
                  <li>같은 회사의 다른 미션(자사 쓰레기 회수 후원)과 따로 세요. 그 미션은 자사 제품을 돌려보낸 청년에게 사례금 포인트를 주고(후원 예산 안에서), 이 미션은 이웃에게 기부해요(모두가 목표를 채우면 덤).</li>
                </ul>
              </section>
            </div>

            <section className="mt-4 rounded-[18px] border-2 border-[#f2c14e]/70 bg-[#fffaf0] p-6 text-ink sm:p-8" data-testid="gold-certificate">
              <p className="text-center text-[13px] font-extrabold tracking-[0.2em] text-[#8a6400]">미션 달성 증서(예시)</p>
              <h2 className="font-head mt-1 text-center text-[28px] leading-tight sm:text-[34px]">금 나와라, 뚝딱!</h2>
              <p className="mx-auto mt-4 max-w-[680px] text-center text-[16px] leading-relaxed">
                {jo(name, "과", "와")} 시민 <b>{g.people}명</b>이 줍깨비 <b>{g.n}마리</b>를 정화해, 약속한 기부 <b>{wonKo(g.pledgeWon)}</b>
                {bonus > 0 ? (
                  <>
                    과 덤 <b>{wonKo(bonus)}</b>
                  </>
                ) : null}
                을 <b>{g.cause}</b>에 전달합니다.
              </p>
              <p className="mt-4 text-center text-[13.5px] text-ink/60">
                {when(g.startsAt)}~{hm(g.endsAt)} · 셈: 줍파민(수거함에 넣어 점수를 받은 정화, 한 사람 {g.perPerson}마리까지)
              </p>
              <p className="mt-3 text-center text-[12px] text-ink/50">시연용 예시예요. 실제 기부가 아니에요. 기부금 영수증이 아니며, 영수증은 받는 곳이 발급해요.</p>
            </section>
          </>
        )}
      </div>
    </main>
  );
}

function Kpi({ label, value, note, bar }: { label: string; value: string; note: string; bar?: number }) {
  return (
    <div className="rounded-[16px] border border-white/10 bg-ink p-3.5 print:break-inside-avoid print:border-ink/20 print:bg-white">
      <p className="text-[13.5px] font-bold text-on-dark2 print:text-ink/70">{label}</p>
      <p className="font-num mt-1.5 text-[28px] leading-none whitespace-nowrap text-white sm:text-[30px] print:text-ink">
        <NumUnit s={value} />
      </p>
      {bar !== undefined && (
        <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-white/10 print:bg-ink/10">
          <span className="block h-full rounded-full bg-[#f2c14e]" style={{ width: `${Math.min(100, Math.max(2, bar * 100))}%` }} />
        </span>
      )}
      <p className="mt-1.5 text-[13px] leading-snug text-on-dark3 print:text-ink/60">{note}</p>
    </div>
  );
}

function Step({ title, sub, note, done }: { title: string; sub: string; note: string; done: boolean }) {
  return (
    <li className={`rounded-[14px] border p-3.5 ${done ? "border-[#f2c14e]/60 bg-[#f2c14e]/10" : "border-white/10"}`} data-done={done ? "1" : "0"}>
      <b className={`block text-[15px] ${done ? "text-[#f7d774]" : "text-white"} print:text-ink`}>{title}</b>
      <span className="block text-[13px] text-on-dark2 print:text-ink/70">{sub}</span>
      <span className="mt-1 block text-[12.5px] text-on-dark3 print:text-ink/60">{note}</span>
    </li>
  );
}
