"use client";
// 서울 실시간 데이터 화면 조각 — 데이터는 useLive()(/api/live)
//  · LiveBars: 오늘 인구 예측 막대 — 위험 지도 시간대 슬라이더 바로 위, 같은 시각 자리에 얹음(누르면 그 시각 지도)
//  · LiveSummary: 지금 인파 · 20·30대 비율 · 해산 시각 · 근처 행사 · 출처 두 줄
import InfoTip from "@/components/InfoTip";
import { HOUR_ORDER } from "@/lib/risk";
import { CONGEST_COLOR, EVENT_SOURCE, LIVE_SOURCE, fmtCount, fmtDist, fmtPop, hhmm, hourOf, type LiveArea, type LiveEvent, type LivePoint } from "@/lib/live";

function Dot({ color, size = 8 }: { color: string; size?: number }) {
  return <span className="flex-none rounded-full" style={{ width: size, height: size, background: color, boxShadow: `0 0 ${size}px ${color}` }} />;
}

/** 지금 + 12시간 예측을 슬라이더 순서(12시 → 다음 날 11시)에 놓는다. 하루를 넘겨 앞자리로 돌아가는 시각은 뺌 */
function placed(live: LiveArea) {
  const out: { p: LivePoint; idx: number; now: boolean }[] = [];
  for (const [i, p] of [live.now, ...live.forecast].entries()) {
    const idx = HOUR_ORDER.indexOf(hourOf(p.at));
    if (out.length && idx <= out[out.length - 1].idx) break;
    out.push({ p, idx, now: i === 0 });
  }
  return out;
}

export function LiveBars({ live, hour, onPick }: { live: LiveArea | undefined; hour: number; onPick: (hour: number) => void }) {
  if (!live) return null;
  const pts = placed(live);
  const peak = Math.max(...pts.map((x) => x.p.max), 1);
  const disp = live.dispersal;
  return (
    <div className="relative mx-[2%] mt-3 h-[26px]" data-testid="live-bars" data-bars={pts.length}>
      {pts.map(({ p, idx, now }) => {
        const h = hourOf(p.at);
        const isDisp = !!disp && p.at === disp.to;
        return (
          <button
            key={p.at}
            type="button"
            onClick={() => onPick(h)}
            className="absolute bottom-0 flex h-full -translate-x-1/2 items-end"
            style={{ left: `${(idx / 23) * 100}%`, width: `${(100 / 24) * 0.78}%` }}
            aria-label={`${now ? "지금" : `${h}시 예측`} ${p.level} ${fmtPop(p.min, p.max)}`}
            data-testid="live-bar"
            data-hour={h}
          >
            <span
              className={`block w-full rounded-t-[3px] ${isDisp ? "outline-2 outline-offset-1 outline-coral" : h === hour && !now ? "outline-2 outline-offset-1 outline-lime" : ""}`}
              style={{ height: `${Math.max(14, (p.max / peak) * 100)}%`, background: CONGEST_COLOR[p.level], opacity: now ? 1 : 0.78 }}
            />
          </button>
        );
      })}
    </div>
  );
}

export function LiveSummary({ live, events }: { live: LiveArea | undefined; events: LiveEvent[] | undefined }) {
  if (!live) return null;
  const disp = live.dispersal;
  const ev = events ?? [];
  const nightEv = ev.filter((e) => e.night);
  const list = [...nightEv, ...ev.filter((e) => !e.night)].slice(0, 3);
  return (
    <div className="mt-2" data-testid="live-forecast" data-bars={placed(live).length} data-dispersal={disp ? hourOf(disp.to) : ""}>
      <div className="flex items-center gap-1.5 text-[12.5px] text-on-dark2" data-testid="live-now" data-level={live.now.level}>
        <Dot color={CONGEST_COLOR[live.now.level]} size={7} />
        <span className="truncate">
          {live.place} 지금 <b className="text-white">{live.now.level}</b> · {fmtPop(live.now.min, live.now.max)}
        </span>
        {disp && (
          <span className="chip chip-coral ml-auto h-6 flex-none px-2 text-[11.5px]" data-testid="live-dispersal">
            해산 {hourOf(disp.to)}시
          </span>
        )}
      </div>
      <p className="mt-1 flex items-center gap-1 text-[11.5px] text-on-dark3" data-testid="live-events" data-count={ev.length} data-night={nightEv.length}>
        <span className="truncate">
          <span className="text-on-dark2" data-testid="live-young">
            20·30대 {live.young}%
          </span>
          {" · "}
          {ev.length ? `근처 행사 ${ev.length}개` : "오늘 근처 행사 없음"}
        </span>
        <InfoTip label="오늘 인구 예측 안내" title="오늘 인구 예측" test="live-info">
          <span className="block">
            슬라이더 위 막대는 {hhmm(live.now.at)} 기준 앞으로 12시간 인구 예측이에요. 누르면 그 시각 지도로 바뀌어요.
          </span>
          {disp && (
            <span className="mt-1 block">
              {hourOf(disp.from)}시에서 {hourOf(disp.to)}시 사이에 약 {fmtCount(disp.drop)} 명이 빠져요. 이때를 해산으로 봐요.
            </span>
          )}
          {list.length > 0 && (
            <span className="mt-1.5 block">
              <b className="text-white">근처 행사(2.5km 안)</b>
              {list.map((e) => (
                <span key={e.title + e.place} className="block truncate">
                  {e.title} · {fmtDist(e.dist)}
                  {e.endsToday ? " · 오늘 마지막 날" : ""}
                </span>
              ))}
            </span>
          )}
          <span className="mt-1.5 block text-[11.5px] text-on-dark3">
            출처: {LIVE_SOURCE}, {EVENT_SOURCE}
          </span>
        </InfoTip>
      </p>
    </div>
  );
}
