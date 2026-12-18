"use client";
// 금 나와라 뚝딱 — 이웃 기부 미션(docs/24, lib/gold.ts). 정화 하나마다 도깨비 대장 방망이에 금빛이 한 칸 차고, 다 차면 "금 나와라, 뚝딱!" 덤이 광진 이웃에게 간다.
// 지도: 오늘의 퀘스트 카드 안 한 줄(GoldLine) → 누르면 금빛 창(GoldSheet, 본가 방 창과 따로). 수거함: 대장 말풍선 셋째 줄(GoldSay) + 내 정화가 단계를 넘기면 덮개(GoldBurst).
// 시연용 예시 — 후원·받는 곳·금액은 실제 약정이 아니다(창 바닥글). 응답이 없거나 실패하면 아무것도 그리지 않는다.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, X } from "lucide-react";
import InfoTip from "@/components/InfoTip";
import { Guide } from "@/components/app/Kkaebi";
import Sheet from "@/components/app/Sheet";
import { api } from "@/lib/supabase/browser";
import { bonusSoFar, goldTop, markGoldSeen, nextStage, seenGold, wonKo, type GoldState } from "@/lib/gold";
import { FICTION_NOTE, PARTNER_BY_ID } from "@/lib/partners";
import { prefetchSfx, sfx, vib } from "@/lib/sfx";

const POLL_MS = 30_000;
const kst = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", ...o }).format(new Date(iso));
const hm = (iso: string) => kst(iso, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const startLabel = (iso: string) => kst(iso, { month: "long", day: "numeric", hour: "numeric", hourCycle: "h12" }).replace("AM", "오전").replace("PM", "오후");

/** 금빛 읽기 — 지도는 로그인 없이(익명 계정을 새로 만들지 않게), 수거함은 로그인 헤더로(내 몫) */
export async function loadGold(auth: boolean): Promise<GoldState | null> {
  if (auth) {
    const r = await api<{ mission: GoldState | null }>("/api/gold");
    return r.ok ? r.data.mission : null;
  }
  const res = await fetch("/api/gold", { cache: "no-store" }).catch(() => null);
  if (!res?.ok) return null;
  const d = (await res.json().catch(() => ({}))) as { mission?: GoldState | null };
  return d.mission ?? null;
}

function useGold() {
  const [g, setG] = useState<GoldState | null>(null);
  useEffect(() => {
    let live = true;
    const read = () => loadGold(false).then((m) => live && setG(m));
    void read();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void read();
    }, POLL_MS);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);
  return g;
}

/** 방망이 금빛 막대(단계 눈금). big = 창 안 굵은 막대 — 단계마다 동전(채우면 금빛으로 켜짐), 동전이 끝에서 넘치지 않게 양옆 16px 띄움 */
export function GoldBar({ g, big = false, className = "" }: { g: GoldState; big?: boolean; className?: string }) {
  const top = goldTop(g);
  const fill = <i className="gold-fill absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, (g.n / top) * 100)}%` }} />;
  if (big)
    return (
      <div className={`px-4 ${className}`} data-testid="gold-bar" data-n={g.n}>
        <div className="relative h-4 rounded-full bg-black/40 shadow-[inset_0_1px_3px_rgba(0,0,0,.55)]">
          {fill}
          {g.stages.map((s) => (
            <span
              key={s.at}
              className={`font-num absolute top-1/2 grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 text-[12px] ${s.reachedAt ? "border-[#fff3c4] bg-[radial-gradient(circle_at_35%_30%,#fff6d6,#f2c14e_55%,#c98a10)] text-[#3a2a00] shadow-[0_0_14px_rgba(247,215,116,.75)]" : "border-[#f2c14e]/45 bg-[#2a2416] text-[#f7d774]/80"}`}
              style={{ left: `${(s.at / top) * 100}%` }}
              aria-hidden
            >
              {s.at}
            </span>
          ))}
        </div>
      </div>
    );
  return (
    <div className={`relative h-2.5 overflow-hidden rounded-full bg-white/12 ${className}`} data-testid="gold-bar" data-n={g.n}>
      {fill}
      {g.stages.slice(0, -1).map((s) => (
        <span key={s.at} className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-white/70" style={{ left: `${(s.at / top) * 100}%` }} />
      ))}
    </div>
  );
}

function lineText(g: GoldState) {
  if (g.state === "soon") return { head: "금 나와라 뚝딱 미션", tail: `${startLabel(g.startsAt)}부터 세요` };
  if (g.state === "ended") return { head: `${g.n}마리 정화`, tail: "약속한 금은 꼭 전달" };
  const nx = nextStage(g);
  if (!nx) return { head: `방망이 금빛 ${g.n}/${goldTop(g)}`, tail: "덤까지 모두 나왔어!" };
  const first = g.stages.indexOf(nx) === 0;
  return { head: `방망이 금빛 ${g.n}/${nx.at}`, tail: `${first ? "금 나와라" : "한 번 더"} 뚝딱까지 ${nx.at - g.n}마리` };
}

/** 지도: 오늘의 퀘스트 카드 안 한 줄. 누르면 금빛 창 */
export function GoldLine() {
  const g = useGold();
  const [open, setOpen] = useState(false);
  if (!g) return null;
  const t = lineText(g);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2.5 flex w-full items-center gap-2.5 rounded-[14px] border border-[#f2c14e]/55 bg-[linear-gradient(135deg,#3a2f17,#2a2416)] px-2.5 py-2 text-left"
        data-testid="gold-line"
        data-state={g.state}
        data-n={g.n}
      >
        <Guide className="h-9 w-8 flex-none" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13.5px] leading-tight">
            <b className="text-[#f7d774]">{t.head}</b> <span className="text-on-dark2">· {t.tail}</span>
          </span>
          {g.state !== "soon" && <GoldBar g={g} className="mt-1.5" />}
        </span>
        <ChevronRight className="h-4 w-4 flex-none text-[#f7d774]" aria-hidden />
      </button>
      {open && createPortal(<GoldSheet g={g} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

/** 금빛 창 — 후원 로고, 방망이 금빛(큰 숫자·단계 동전), 약속(꼭 전달)·덤·받는 곳·보탠 사람. 달성했으면 '다시 보기'로 연출만 다시 튼다(기록은 그대로) */
export function GoldSheet({ g, onClose }: { g: GoldState; onClose: () => void }) {
  const [replay, setReplay] = useState<number | null>(null);
  const reached = g.stages.map((s, i) => (s.reachedAt ? i : -1)).filter((i) => i >= 0);
  const top = goldTop(g);
  const logo = PARTNER_BY_ID[g.sponsorId]?.logo;
  const sponsor = PARTNER_BY_ID[g.sponsorId]?.name ?? g.sponsor;
  const pledge = wonKo(g.pledgeWon);
  const unit = pledge.search(/[^\d,]/); // "1,000만 원" → 숫자는 크게, 단위는 작게
  return (
    <Sheet label="금 나와라 뚝딱" onClose={onClose} test="gold" className="bg-[#fff8e6] text-ink" grip="bg-[#5a4300]/30">
      <div className="px-5 pb-6" data-testid="gold-sheet" data-state={g.state}>
        <p className="text-center text-[12.5px] font-extrabold tracking-[0.14em] text-[#8a6400]">이웃 기부 미션</p>
        <h2 className="font-head mt-0.5 text-center text-[30px] leading-tight">금 나와라, 뚝딱!</h2>
        <p className="mt-2 flex justify-center">
          <span className="inline-flex h-9 items-center gap-2 rounded-full border border-[#e4d7b8] bg-white px-3.5 shadow-[0_2px_8px_rgba(138,100,0,.12)]" data-testid="gold-sponsor">
            <span className="text-[12px] font-extrabold text-[#8a6400]">후원</span>
            {/* eslint-disable-next-line @next/next/no-img-element -- 작은 정적 로고 */}
            {logo ? <img src={logo.src} width={logo.w} height={logo.h} alt={sponsor} className="h-5 w-auto" /> : <b className="text-[14px]">{sponsor}</b>}
            <span className="text-[12px] font-bold text-muted">(예시)</span>
          </span>
        </p>
        <div className="mt-3.5 rounded-[20px] border border-[#f2c14e]/60 bg-[linear-gradient(160deg,#3a2f17,#231d12)] p-3.5 pb-3 text-white shadow-[0_10px_24px_rgba(58,42,0,.28)]">
          <div className="flex items-center gap-3">
            <span className="relative flex-none">
              <span className="absolute -inset-2 rounded-full bg-[radial-gradient(circle,rgba(247,215,116,.4),transparent_68%)]" aria-hidden />
              <Guide className={`relative h-[92px] w-[70px] ${replay !== null ? "bonk" : ""}`} key={replay ?? "still"} />
            </span>
            <div className="min-w-0 flex-1">
              {g.state === "soon" ? (
                <p className="font-head text-[21px] leading-snug text-balance text-[#f7d774]">{startLabel(g.startsAt)}부터 세요</p>
              ) : (
                <>
                  <p className="text-[12.5px] font-extrabold text-[#f7d774]/85">방망이 금빛</p>
                  <p className="font-num leading-none whitespace-nowrap">
                    <span className="text-[50px] text-[#f7d774] drop-shadow-[0_0_14px_rgba(247,215,116,.45)]">{g.n}</span>
                    <span className="text-[21px] text-white/60">/{top}</span>
                    <span className="ml-0.5 font-sans text-[14px] font-bold text-white/60">마리</span>
                  </p>
                  <p className="mt-1.5 text-[13.5px] leading-snug font-extrabold text-white/90">{lineText(g).tail}</p>
                </>
              )}
            </div>
          </div>
          <GoldBar g={g} big className="mt-4" />
          <div className="mt-2.5 flex px-4">
            {g.stages.map((s, i) => (
              <div
                key={s.at}
                className="translate-x-4 text-right"
                style={{ width: `${((s.at - (g.stages[i - 1]?.at ?? 0)) / top) * 100}%` }}
                data-testid="gold-stage"
                data-reached={s.reachedAt ? "1" : "0"}
              >
                <b className={`block text-[12.5px] ${s.reachedAt ? "text-[#f7d774]" : "text-white/80"}`}>{i === 0 ? "금 나와라 뚝딱" : "한 번 더 뚝딱"}</b>
                <span
                  className={`mt-1 inline-flex h-6 items-center rounded-full px-2.5 text-[12.5px] font-extrabold ${s.reachedAt ? "bg-[#f2c14e] text-[#3a2a00]" : "border border-[#f2c14e]/50 text-[#f7d774]"}`}
                >
                  덤 +{wonKo(s.bonusWon)}
                </span>
                {s.reachedAt && <span className="mt-0.5 block text-[11.5px] font-bold text-white/65">{hm(s.reachedAt)} 달성</span>}
              </div>
            ))}
          </div>
        </div>
        <p className="mt-3 text-[14px] leading-snug text-ink/80">
          수거함에 넣어 정화한 줍깨비가 방망이에 금빛으로 쌓여요. 다 차면 대장이 방망이를 내리치고, 덤 금이 <b>광진 이웃</b>에게 가요.
        </p>
        <dl className="mt-3 divide-y divide-dashed divide-[#e4d7b8] overflow-hidden rounded-[16px] border border-[#e4d7b8] bg-white/75 text-[14px]">
          <div className="bg-[linear-gradient(135deg,#fff3c4,#ffe7a0)] px-3.5 pt-2.5 pb-3">
            <dt className="text-[13px] font-extrabold text-[#8a6400]">약속한 금</dt>
            <dd className="mt-1 flex items-end justify-between gap-2" data-testid="gold-pledge">
              <span className="whitespace-nowrap text-[#3a2a00]">
                <b className="font-num text-[36px] leading-none">{pledge.slice(0, unit)}</b>
                <b className="ml-0.5 text-[17px]">{pledge.slice(unit)}</b>
                <span className="ml-1 text-[13px] font-bold text-[#8a6400]">(예시)</span>
              </span>
              <span className="mb-0.5 flex-none rounded-full bg-[#5a4300] px-2.5 py-1 text-[12.5px] font-extrabold text-[#fff3c4]">꼭 전달</span>
            </dd>
          </div>
          <div className="flex items-start justify-between gap-3 px-3.5 py-2.5">
            <dt className="pt-1 text-muted">덤</dt>
            <dd className="flex flex-col items-end gap-1">
              <span className="flex flex-wrap justify-end gap-1.5">
                {g.stages.map((s) => (
                  <span
                    key={s.at}
                    className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[12.5px] font-extrabold ${s.reachedAt ? "bg-[#f2c14e] text-[#3a2a00]" : "border border-dashed border-[#c9ab5e] text-[#8a6400]"}`}
                  >
                    <span className="font-bold opacity-75">{s.at}마리</span>+{wonKo(s.bonusWon)}
                  </span>
                ))}
              </span>
              {bonusSoFar(g) > 0 && <span className="text-[12.5px] font-extrabold text-[#8a6400]">지금 {wonKo(bonusSoFar(g))} 나옴</span>}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
            <dt className="text-muted">받는 곳</dt>
            <dd className="text-right">
              <b className="font-extrabold">{g.cause}</b>
              <span className="ml-1 text-[12.5px] font-bold text-muted">(예시, 협의 전)</span>
            </dd>
          </div>
          {g.state !== "soon" && (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
              <dt className="text-muted">보탠 사람</dt>
              <dd className="text-right font-bold" data-testid="gold-people">
                {g.people}명이 보탰어 · {g.state === "ended" ? "끝났어요" : `${hm(g.endsAt)}까지`}
              </dd>
            </div>
          )}
        </dl>
        <div className="mt-2.5 flex items-center justify-between gap-2 text-[12.5px] text-muted">
          <span>내 점수·쿠폰과는 따로 세요</span>
          <InfoTip label="금 나와라 뚝딱 규칙" title="어떻게 세나요" test="gold-info">
            수거함에 넣어 점수를 받은 정화만 세요(보상 시간, 하룻밤 상한, 같은 사진 막기를 그대로 거쳐요). 혼자 다 채우지 않게 한 사람 {g.perPerson}마리까지 세요. 약속한 금은
            목표와 상관없이 꼭 전달하고, 덤은 방망이를 채운 만큼 더해져요. 기부금은 후원 기업이 받는 곳에 직접 내고, 줍파민은 기부금을 받지 않아요.
          </InfoTip>
        </div>
        {reached.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setReplay(reached[reached.length - 1]);
              sfx.coin();
              vib([20, 40, 30]);
            }}
            className="mt-3 flex h-12 w-full items-center justify-center rounded-[12px] bg-[#2b1d10] text-[15.5px] font-extrabold text-[#f7d84a]"
            data-testid="gold-replay"
          >
            금 나온 순간 다시 보기
          </button>
        )}
        <p className="mt-3 text-center text-[11.5px] leading-snug text-[#8a7a55]" data-testid="gold-demo">
          시연용 예시예요. {FICTION_NOTE}, 실제 기부가 아니에요 · 본선장 시연 기록(체험 수거함 포함)
        </p>
      </div>
      {replay !== null && <GoldBurst g={g} stage={replay} onDone={() => setReplay(null)} />}
    </Sheet>
  );
}

/** 금이 나온 순간 덮개 — 위에 고정, 약 2.6초 또는 누르면 닫힘 */
export function GoldBurst({ g, stage, mine = false, onDone }: { g: GoldState; stage: number; mine?: boolean; onDone: () => void }) {
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    if (mine) sfx.coin();
    const t = setTimeout(() => done.current(), 2600);
    return () => clearTimeout(t);
  }, [stage, mine]);
  const s = g.stages[stage];
  if (!s) return null;
  return createPortal(
    <button
      type="button"
      onClick={onDone}
      className="gold-pop fixed inset-x-4 top-[max(16px,env(safe-area-inset-top))] z-[80] mx-auto block max-w-sm rounded-[20px] border-2 border-[#fff3c4] bg-[radial-gradient(circle_at_50%_25%,#fff3c4,#f2c14e_60%,#d99a12)] px-5 py-4 text-center text-[#3a2a00] shadow-[0_10px_30px_rgba(0,0,0,.35)]"
      data-testid="gold-burst"
      data-stage={stage}
    >
      <span className="absolute top-2 right-2 opacity-60">
        <X className="h-4 w-4" aria-hidden />
      </span>
      <b className="font-head block text-[28px] leading-tight">{stage === 0 ? "금 나와라, 뚝딱!" : "한 번 더, 뚝딱!"}</b>
      <span className="mt-1 block text-[15px] font-extrabold">덤 +{wonKo(s.bonusWon)}(예시)이 광진 이웃에게!</span>
      {mine && <span className="mt-0.5 block text-[13px] font-bold">내 정화가 방망이를 채웠어</span>}
    </button>,
    document.body,
  );
}

/** 수거함: 대장 말풍선 셋째 줄 + (내 정화가 단계를 넘겼으면) 덮개. 수거 성공 뒤 한 번 읽는다 */
export function useGoldAfterBin(done: boolean) {
  const [g, setG] = useState<GoldState | null>(null);
  const [burst, setBurst] = useState<number | null>(null);
  useEffect(() => {
    if (!done) return;
    let live = true;
    prefetchSfx("coin");
    void loadGold(true).then((m) => {
      if (!live || !m || m.state !== "live") return;
      setG(m);
      const seen = seenGold();
      const i = (m.mine?.crossed ?? []).find((k) => {
        const at = m.stages[k]?.reachedAt;
        return at && Date.now() - Date.parse(at) < 120_000 && !seen.includes(`${m.id}:${k}`);
      });
      if (i !== undefined) {
        markGoldSeen(`${m.id}:${i}`);
        setBurst(i);
      }
    });
    return () => {
      live = false;
    };
  }, [done]);
  return { g, burst, clearBurst: () => setBurst(null) };
}

export function GoldSay({ g }: { g: GoldState }) {
  const mine = g.mine?.n ?? 0;
  return (
    <span className="mt-0.5 block text-[12.5px] font-extrabold text-[#8a6400]" data-testid="gold-say" data-n={g.n}>
      {mine >= g.perPerson ? `방망이에 금빛 ${g.n}/${goldTop(g)} · 오늘 몫 ${g.perPerson}마리 다 보탰어!` : `방망이에 금빛 ${g.n}/${goldTop(g)} · 내가 보탠 ${mine}/${g.perPerson}`}
    </span>
  );
}
