"use client";
// 운영 콘솔 — 보상 시간(밤 21~03시 · 레이드 · 행사로 열기)과 살펴볼 기록(같은 사진 · 생활 쓰레기 · 몰아 찍기 · 상한 넘김).
import { useCallback, useEffect, useState } from "react";
import { Clock, ShieldAlert } from "lucide-react";
import InfoTip from "@/components/InfoTip";
import { adminCall as get } from "@/lib/admin-call";
import { EVENT_MINUTES, NIGHT_CAP, REWARD_FROM, REWARD_TO, whenOf, type Rewards } from "@/lib/rules";
import { FLAG_LABEL, WATCH_AT, type WatchRow } from "@/lib/watch";

type Rules = Rewards & { eventUntil: number | null };
type Watch = { from: string; people: number; rows: WatchRow[] };
const WHY: Record<NonNullable<Rewards["why"]>, string> = { night: "밤 보상 시간", raid: "레이드 진행 중", event: "행사 보상 시간" };
const POLL_MS = 15_000;

export default function PlayGuard({ code }: { code: string }) {
  const [rules, setRules] = useState<Rules | null>(null);
  const [watch, setWatch] = useState<Watch | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback(() => Promise.all([get<Rules>(code, "/api/admin/rules"), get<Watch>(code, "/api/admin/watch")]), [code]);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetchAll().then(([r, w]) => {
        if (!alive) return;
        if (r.ok) setRules(r.data);
        if (w.ok) setWatch(w.data);
        setError(r.ok && w.ok ? null : r.data.message || w.data.message || "불러오지 못했어요");
      });
    load();
    const t = setInterval(load, POLL_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [fetchAll]);

  async function open(minutes: number) {
    setBusy(true);
    const r = await get<Rules>(code, "/api/admin/rules", { method: "POST", body: JSON.stringify({ minutes }) });
    setBusy(false);
    if (r.ok) {
      setRules(r.data);
      setError(null);
    } else setError(r.data.message || "보상 시간을 바꾸지 못했어요");
  }

  return (
    <div className="mt-4 grid gap-4 md:grid-cols-2">
      {/* 보상 시간 */}
      <section
        className="rounded-[18px] border border-white/10 bg-ink p-5"
        data-testid="admin-rules"
        data-open={rules ? (rules.open ? "1" : "0") : ""}
        data-why={rules?.why ?? ""}
        data-event={rules?.eventUntil ? "1" : "0"}
      >
        <div className="flex items-center gap-1.5">
          <Clock className="h-5 w-5 text-lime" />
          <b className="text-[17px] text-white">보상 시간</b>
          <InfoTip label="보상 시간 안내" title="보상 시간" test="admin-rules-info">
            점수는 밤 {REWARD_FROM - 12}시부터 새벽 {REWARD_TO}시까지 찍은 줍기에만 줘요. 레이드 중이거나 행사로 열어 두면 시간과 상관없이 줘요. 밖에서 주운 것도 기록과 도감에는
            남아요. 한 사람은 하룻밤 {NIGHT_CAP}개까지예요. 24시간 열기는 본선처럼 하루 내내 하는 행사용이라, 열어 둔 동안은 칸 몫도 넉넉히 풀어요(한 곳에 사람이 몰려도 0점이 되지 않게).
          </InfoTip>
          {rules && <span className={`chip ml-auto ${rules.open ? "chip-lime" : "chip-od"}`}>{rules.open ? "점수 주는 중" : "기록만"}</span>}
        </div>
        <p className="mt-3 text-[15px] text-on-dark2" data-testid="admin-rules-state">
          {!rules ? "불러오는 중…" : rules.open ? `${WHY[rules.why!]}, ${whenOf(rules.until!)}까지` : `다음 보상 시간은 ${whenOf(rules.next!)}부터예요`}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {EVENT_MINUTES.map((m) => (
            <button
              key={m}
              disabled={busy}
              onClick={() => open(m)}
              className="h-11 rounded-[10px] border border-white/20 text-[14px] font-extrabold text-on-dark disabled:opacity-50"
              data-testid={`admin-open-${m}`}
            >
              {m / 60}시간 열기
            </button>
          ))}
          <button
            disabled={busy || !rules?.eventUntil}
            onClick={() => open(0)}
            className="col-span-2 h-11 rounded-[10px] border-[1.5px] border-coral text-[14px] font-extrabold text-coral disabled:opacity-40 sm:col-span-4"
            data-testid="admin-open-0"
          >
            닫기
          </button>
        </div>
        {rules?.eventUntil && rules.why !== "event" && <p className="mt-2 text-[13px] text-lime">행사 보상 시간 {whenOf(rules.eventUntil)}까지 열려 있어요</p>}
        {error && (
          <p className="mt-2 text-[13px] text-coral" role="alert">
            {error}
          </p>
        )}
      </section>

      {/* 살펴볼 기록 */}
      <section className="rounded-[18px] border border-white/10 bg-ink p-5" data-testid="admin-watch" data-ready={watch ? "1" : "0"} data-rows={watch?.rows.length ?? 0}>
        <div className="flex items-center gap-1.5">
          <ShieldAlert className="h-5 w-5 text-coral" />
          <b className="text-[17px] text-white">살펴볼 기록</b>
          <InfoTip label="살펴볼 기록 기준" title="목록에 오르는 기준" test="admin-watch-info">
            오늘 아침 6시부터 본 기록이에요. 같은 사진 {WATCH_AT.dup}번, 생활 쓰레기 {WATCH_AT.household}번, 화면이나 인쇄물로 보인 사진 {WATCH_AT.copy}번, 10분에 {WATCH_AT.burst}개, 한 번에 같은 품목 {WATCH_AT.same}개, 하룻밤 상한
            넘김, 다 치운 칸에 {WATCH_AT.cell}개를 넘으면 올라와요. 벌점은 없고 운영자가 살펴보는 목록이에요.
          </InfoTip>
          {watch && <span className="ml-auto text-[13px] text-on-dark2">오늘 {watch.people}명 중</span>}
        </div>
        {watch && watch.rows.length === 0 && <p className="mt-3 text-[14px] text-on-dark2">눈에 띄는 기록이 없어요</p>}
        <ul className="mt-2 max-h-[196px] overflow-y-auto">
          {(watch?.rows ?? []).slice(0, 20).map((r) => (
            <li key={r.user} className="border-t border-white/8 py-2 first:border-t-0" data-testid="admin-watch-row" data-flags={r.flags.map((f) => f.kind).join(" ")}>
              <p className="flex items-center gap-2 text-[14px]">
                <b className="truncate text-white">{r.crew ?? "크루 없음"}</b>
                <span className="font-num flex-none text-on-dark3">#{r.user}</span>
                <span className="ml-auto flex-none text-[13px] text-on-dark2">
                  {r.collected}개 중 점수 {r.scored}개
                </span>
              </p>
              <p className="mt-1 flex flex-wrap gap-1">
                {r.flags.map((f) => (
                  <span key={f.kind} className="chip chip-coral h-6 text-[12px]">
                    {FLAG_LABEL[f.kind](f.n)}
                  </span>
                ))}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
