"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import InfoTip from "@/components/InfoTip";
import TourBack from "@/components/TourBack";
import { LiveBars, LiveSummary } from "@/components/live/Live";
import { useLive } from "@/lib/use-live";
import { cellCenter, nearestToilet, type ToiletCollection } from "@/lib/toilets";
import { SRC } from "@/lib/sources";
import {
  AREAS,
  DEFAULT_HOUR,
  HOUR_ORDER,
  NIGHT_HOURS,
  hh,
  riskAt,
  type AreaKey,
  type RiskCollection,
  type RiskFeature,
} from "@/lib/risk";

// 지도는 브라우저에서만 그린다(WebGL)
const RiskMap = dynamic(() => import("./RiskMap"), { ssr: false });

const MAP_PADDING = { top: 196, bottom: 268, left: 24, right: 24 };
const MAP_PADDING_LIVE = { top: 196, bottom: 338, left: 24, right: 24 }; // 예측 막대·실시간 두 줄이 붙으면 아래 시트가 커짐
// 넓은 화면(컴퓨터·발표 화면)은 카드와 시간대 판이 왼쪽 460px 한 줄에 모이므로 지도는 그 오른쪽에 맞춘다
const MAP_PADDING_WIDE = { top: 48, bottom: 48, left: 500, right: 48 };
const WIDE = "(min-width: 1024px)";
const onWide = (cb: () => void) => {
  const m = window.matchMedia(WIDE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const HIGH = 0.6; // 이 값 이상이면 '위험 칸'

export default function RiskView() {
  const [data, setData] = useState<RiskCollection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [area, setArea] = useState<AreaKey>("kondae");
  const [idx, setIdx] = useState(HOUR_ORDER.indexOf(DEFAULT_HOUR));
  const [selected, setSelected] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const hour = HOUR_ORDER[idx];
  // 서울시 실시간 도시데이터·문화행사: 고른 구역의 지금 인파 · 오늘 12시간 예측 · 근처 행사
  const live = useLive();
  const liveArea = live?.areas[area];
  const wide = useSyncExternalStore(onWide, () => window.matchMedia(WIDE).matches, () => false);
  // 공중화장실(OA-22586): 지도 위 흰 점 + 강조 칸에서 밤에 연 가장 가까운 화장실
  const [toilets, setToilets] = useState<ToiletCollection | null>(null);
  useEffect(() => {
    fetch("/data/toilets.geojson")
      .then((r) => (r.ok ? (r.json() as Promise<ToiletCollection>) : null))
      .then(setToilets)
      .catch(() => setToilets(null));
  }, []);

  useEffect(() => {
    fetch("/data/risk.geojson")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: RiskCollection) => setData(d))
      .catch((e) => setError(`위험 지수 파일을 불러오지 못했어요 (${e.message})`));
  }, []);

  // 밤 재생: 18시 → 다음 날 4시
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      setIdx((i) => {
        const next = i + 1;
        if (HOUR_ORDER[next] === 5 || next >= HOUR_ORDER.length) {
          setPlaying(false);
          return i;
        }
        return next;
      });
    }, 850);
    return () => clearInterval(t);
  }, [playing]);

  const areaFeatures = useMemo(
    () => (data ? data.features.filter((f) => f.properties.area === area) : []),
    [data, area],
  );
  const ranked = useMemo(
    () => [...areaFeatures].sort((a, b) => riskAt(b, hour) - riskAt(a, hour)),
    [areaFeatures, hour],
  );
  const top: RiskFeature | undefined = ranked[0];
  const picked = areaFeatures.find((f) => f.properties.id === selected);
  const focus = picked ?? top;
  const highCount = areaFeatures.filter((f) => riskAt(f, hour) >= HIGH).length;
  const focusName = focus?.properties.road ?? AREAS[area].label;
  const focusPct = focus ? Math.round(riskAt(focus, hour) * 100) : 0;
  const wash = useMemo(() => (focus && toilets ? nearestToilet(cellCenter(focus), toilets.features) : null), [focus, toilets]);

  function changeArea(a: AreaKey) {
    setArea(a);
    setSelected(null);
  }
  function pickHour(h: number) {
    setPlaying(false);
    setIdx(HOUR_ORDER.indexOf(h));
  }
  function startPlay() {
    if (HOUR_ORDER[idx] >= 4 && HOUR_ORDER[idx] < 18) setIdx(HOUR_ORDER.indexOf(18));
    setPlaying(true);
  }

  return (
    <main
      className="relative h-dvh w-full overflow-hidden bg-ink"
      data-testid="risk-page"
      data-area={area}
      data-hour={hour}
      data-cells={areaFeatures.length}
      data-ready={ready ? "1" : "0"}
    >
      {data && (
        <RiskMap
          data={data}
          area={area}
          hour={hour}
          focusId={focus?.properties.id ?? null}
          padding={wide ? MAP_PADDING_WIDE : liveArea ? MAP_PADDING_LIVE : MAP_PADDING}
          onSelect={(id) => setSelected(id)}
          onReady={() => setReady(true)}
          toilets={toilets}
        />
      )}

      {/* 위: 머리 카드 + 퀘스트 카드 */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col gap-2 p-3 lg:right-auto lg:w-[460px] lg:p-4">
        <div className="glass pointer-events-auto rounded-[20px] p-3">
          <div className="flex items-center gap-2">
            <TourBack>
              <span className="h-2.5 w-2.5 rounded-full bg-lime shadow-[0_0_10px_rgba(210,245,74,0.8)]" />
            </TourBack>
            <h1 className="font-head flex-none text-[20px] leading-none text-white">반딧불 맵</h1>
            <span className="ml-1 min-w-0 truncate text-[13px] text-on-dark2">금·토 밤 쓰레기 위험</span>
            <span className="ml-auto">
              <InfoTip label="위험 지수란" title="위험 지수란" test="risk-about">
                한 변 40m 육각 칸마다 밤 술집·편의점·음식점 수로 기본 점수를 내요. 가장 가까운 휴지통이 300m 넘게 멀면 1.2배예요. 시간대별 변화는 생활인구와
                S-DoT 유동인구(금·토 평균)로 맞췄어요. 칸을 누르면 그 칸을 볼 수 있어요.
              </InfoTip>
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-[14px] bg-ink/70 p-1" role="tablist" aria-label="구역">
            {(Object.keys(AREAS) as AreaKey[]).map((a) => (
              <button
                key={a}
                role="tab"
                aria-selected={area === a}
                data-testid={`area-${a}`}
                onClick={() => changeArea(a)}
                className={`h-11 rounded-[11px] text-[15px] font-extrabold transition-colors ${
                  area === a ? "bg-lime text-ink" : "text-on-dark2"
                }`}
              >
                {AREAS[a].label}
              </button>
            ))}
          </div>
        </div>

        <div className="glass pointer-events-auto rounded-[18px] px-4 py-3" data-testid="quest-card">
          <div className="flex items-center gap-2">
            <span className="inline-block h-3 w-3 flex-none rounded-sm border-2 border-lime" aria-hidden />
            <span className="text-[13px] font-bold text-on-dark2">{picked ? "선택한 칸" : "지금 가장 위험한 칸"}</span>
            <span className="font-pix ml-auto text-[13px] text-lime">{focusPct}%</span>
          </div>
          <p className="font-head mt-1 text-[18px] leading-snug text-white" data-testid="focus-name">
            {focusName} 일대 위험 {focusPct >= 60 ? "높음" : focusPct >= 30 ? "보통" : "낮음"}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <span className="chip chip-coral" data-testid="high-count">
              위험 칸 {highCount}개
            </span>
            {wash ? (
              <span className="chip chip-od" data-testid="wash-chip" data-dist={wash.dist} title={wash.f.properties.name}>
                <span className="h-2.5 w-2.5 rounded-full border-2 border-ink bg-on-dark" aria-hidden />밤 화장실 {wash.dist}m
              </span>
            ) : (
              <span className="chip chip-lime">금·토 {hour}시</span>
            )}
            <span className="ml-auto flex items-center gap-1.5 text-[11.5px] text-on-dark3" data-testid="risk-legend">
              낮음
              <span className="h-2 w-12 rounded bg-[linear-gradient(90deg,#26324A,#3E3346_8%,#7A3428_20%,#C93C1B_38%,#FF6B45_62%,#FF8A66)]" />
              높음
            </span>
          </div>
        </div>
      </header>

      {/* 아래: 시간대 */}
      <section
        className="absolute inset-x-0 bottom-0 z-10 rounded-t-[26px] border-t border-white/10 bg-ink2/95 px-4 pt-4 pb-[max(16px,env(safe-area-inset-bottom))] shadow-[0_-12px_30px_rgba(4,7,14,0.45)] lg:inset-x-auto lg:bottom-4 lg:left-4 lg:w-[428px] lg:rounded-[22px] lg:border lg:pb-4 lg:shadow-[0_14px_34px_rgba(4,7,14,0.45)]"
        aria-label="시간대"
      >
        <div className="flex items-end gap-3">
          <div>
            <p className="text-[13px] font-bold text-on-dark2">시간대</p>
            <p className="font-num text-[42px] leading-none text-lime" data-testid="hour-label">
              {hh(hour)}
            </p>
          </div>
          <p className="mb-1 text-[13px] text-on-dark2">
            {NIGHT_HOURS.has(hour) ? "밤 피크 · 해산 시간" : "평소 시간"}
          </p>
          <button
            onClick={() => (playing ? setPlaying(false) : startPlay())}
            className="ml-auto flex h-12 items-center gap-1.5 rounded-[12px] bg-lime px-4 text-[15px] font-extrabold text-ink"
            data-testid="play"
          >
            {playing ? "멈춤" : "밤 재생 ▶"}
          </button>
        </div>

        <LiveBars live={liveArea} hour={hour} onPick={pickHour} />
        <div className={`relative ${liveArea ? "" : "mt-2"}`}>
          {/* 21~02시 띠 */}
          <div
            className="pointer-events-none absolute top-[18px] h-2 rounded bg-lime/35"
            style={{ left: `${(9 / 23) * 100}%`, width: `${(5 / 23) * 100}%` }}
          />
          <input
            type="range"
            min={0}
            max={23}
            step={1}
            value={idx}
            onChange={(e) => {
              setPlaying(false);
              setIdx(Number(e.target.value));
            }}
            className="hour-range relative"
            aria-label="시간대 선택"
            data-testid="hour-range"
          />
          <div className="font-pix flex justify-between text-[12px] text-on-dark3">
            {[12, 15, 18, 21, 0, 3, 6, 9, 11].map((h) => (
              <span key={h} className={NIGHT_HOURS.has(h) ? "text-lime" : ""}>
                {h}
              </span>
            ))}
          </div>
        </div>

        <LiveSummary live={liveArea} events={live?.events[area]} />

        {/* 출처: 짧게 + ⓘ(지도 타일 표기는 지도 오른쪽 아래 표기 칸에) */}
        <p className="mt-2 flex items-center gap-1 text-[11px] text-on-dark3">
          {toilets && <span className="mr-1.5 inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full border border-ink bg-on-dark" /> 밤에 여는 화장실</span>}
          출처: 서울 열린데이터광장
          <InfoTip label="데이터 출처" title="데이터 출처" test="risk-src">
            {/* 미리 받은 데이터는 수집 기간까지(본선 규칙), 실시간은 화면을 열 때 받음 */}
            {[SRC.food, SRC.pop, SRC.sdot, SRC.bins, SRC.dong, SRC.park].map((s) => (
              <span key={s} className="block">
                {s}
              </span>
            ))}
            {liveArea && <span className="block">실시간 도시데이터(OA-21285), 문화행사(OA-15486): 화면을 열 때 받아 옴</span>}
            {toilets && <span className="block">{SRC.toilet}</span>}
          </InfoTip>
        </p>
      </section>

      {!data && !error && (
        <div className="absolute inset-0 grid place-items-center text-on-dark2" data-testid="loading">
          지도를 불러오는 중…
        </div>
      )}
      {error && (
        <div className="absolute inset-0 grid place-items-center px-8 text-center text-coral" role="alert">
          {error}
        </div>
      )}
    </main>
  );
}
