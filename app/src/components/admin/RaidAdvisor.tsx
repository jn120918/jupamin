"use client";
// 운영 콘솔 — 레이드 추천 시각. 서울시 실시간 도시데이터(OA-21285)의 건대입구역 12시간 인구 예측에서 한 시간 사이 가장 크게 빠지는
// 구간 = 해산 → 그 시각에 레이드를 연다(기획안: 행사 종료 10분 전 공지 → 30분 레이드). 근처 문화행사(OA-15486)는 참고로 같이.
import { CONGEST_COLOR, CROWD_MULT, EVENT_SOURCE, LIVE_SOURCE, fmtCount, fmtDist, fmtPop, hhmm, hourOf } from "@/lib/live";
import { useLive } from "@/lib/use-live";
import InfoTip from "@/components/InfoTip";

export default function RaidAdvisor() {
  const live = useLive();
  const k = live?.areas.kondae;
  if (!k) return null;
  const pts = [k.now, ...k.forecast];
  const peak = Math.max(...pts.map((p) => p.max), 1);
  const d = k.dispersal;
  const ev = live?.events.kondae ?? [];
  return (
    <section className="mt-4 rounded-[18px] border border-white/10 bg-ink p-5" data-testid="admin-advisor" data-dispersal={d ? hourOf(d.to) : ""}>
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-[17px] text-white">레이드 추천 시각</b>
        <span className={`chip ${CROWD_MULT[k.now.level] > 1 ? "chip-coral" : "chip-od"}`} data-testid="admin-advisor-mult">
          인파 보너스 ×{CROWD_MULT[k.now.level]}
        </span>
        <span className="ml-auto flex items-center gap-1.5 text-[14px] text-on-dark2">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: CONGEST_COLOR[k.now.level] }} />
          {k.place} 지금 <b className="text-white">{k.now.level}</b> · {fmtPop(k.now.min, k.now.max)}
          <InfoTip label="추천 기준과 출처" title="추천 기준" test="admin-advisor-info">
            <span className="block">
              {hhmm(k.now.at)} 기준 앞으로 12시간 인구 예측에서 한 시간 사이 사람이 가장 많이 빠지는 때를 해산으로 보고, 그 시각에 시작하도록 추천해요. 지금 20·30대
              비율은 {k.young}%예요.
            </span>
            <span className="mt-1.5 block text-[11.5px] text-on-dark3">
              출처: {LIVE_SOURCE}, {EVENT_SOURCE} · 인파는 5분, 행사는 6시간마다 새로 받아요
            </span>
          </InfoTip>
        </span>
      </div>

      <div className="mt-4 grid gap-5 md:grid-cols-[1.4fr_1fr]">
        <div className="min-w-0">
          <div className="flex h-[92px] items-end gap-1.5">
            {pts.map((p, i) => {
              const isD = !!d && p.at === d.to;
              return (
                <div key={p.at} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                  {isD && <span className="text-[11px] font-extrabold text-coral">해산</span>}
                  <span
                    className={`block w-full rounded-t-[4px] ${isD ? "outline-2 outline-offset-2 outline-coral" : ""}`}
                    style={{ height: `${Math.max(8, (p.max / peak) * 72)}px`, background: CONGEST_COLOR[p.level], opacity: i === 0 ? 1 : 0.8 }}
                    title={`${p.at} ${p.level} ${fmtPop(p.min, p.max)}`}
                  />
                </div>
              );
            })}
          </div>
          <div className="font-pix mt-1 flex gap-1.5 text-[11px] text-on-dark3">
            {pts.map((p, i) => (
              <span key={p.at} className="flex-1 text-center">
                {i === 0 ? "지금" : hourOf(p.at)}
              </span>
            ))}
          </div>
        </div>

        <div className="min-w-0">
          {d ? (
            <>
              <p className="text-[14px] text-on-dark2">
                {hourOf(d.from)}시에서 {hourOf(d.to)}시 사이 약 {fmtCount(d.drop)} 명이 빠져요
              </p>
              <p className="font-head mt-1 text-[26px] leading-tight text-white" data-testid="admin-advisor-time">
                {hhmm(d.to)} 레이드 시작 추천
              </p>
              <p className="mt-1 text-[13px] text-on-dark3">10분 전에 크루에게 알리고 30분 동안 진행하세요</p>
            </>
          ) : (
            <p className="text-[14px] text-on-dark2">앞으로 12시간 안에는 사람이 크게 빠지는 때가 없어요</p>
          )}
          <p className="mt-3 text-[13px] font-bold text-on-dark2">오늘 근처 문화행사 {ev.length}개</p>
          <ul className="mt-1 space-y-1 text-[13px] text-on-dark2" data-testid="admin-advisor-events">
            {ev.slice(0, 3).map((e) => (
              <li key={e.title + e.place} className="truncate">
                {e.night && <span className="mr-1 text-coral">밤</span>}
                <b className="text-white">{e.title}</b> · {fmtDist(e.dist)}
                {e.time ? ` · ${e.time}` : ""}
                {e.endsToday ? " · 오늘 마지막 날" : ""}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
