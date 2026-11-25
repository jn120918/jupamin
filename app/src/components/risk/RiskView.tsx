"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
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

  function changeArea(a: AreaKey) {
    setArea(a);
    setSelected(null);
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
          padding={MAP_PADDING}
          onSelect={(id) => setSelected(id)}
          onReady={() => setReady(true)}
        />
      )}

      {/* 위: 머리 카드 + 퀘스트 카드 */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col gap-2 p-3">
        <div className="glass pointer-events-auto rounded-[20px] p-3">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-lime shadow-[0_0_10px_rgba(210,245,74,0.8)]" />
            <h1 className="font-head text-[20px] leading-none text-white">반딧불 맵</h1>
            <span className="ml-1 text-[13px] text-on-dark2">금·토 밤 위험 지수</span>
            <span className="chip chip-od ml-auto">v1 · 실데이터</span>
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
            <span className="chip chip-lime">금·토 {hour}시</span>
          </div>
        </div>
      </header>

      {/* 아래: 시간대 */}
      <section
        className="absolute inset-x-0 bottom-0 z-10 rounded-t-[26px] border-t border-white/10 bg-ink2/95 px-4 pt-4 pb-[max(16px,env(safe-area-inset-bottom))] shadow-[0_-12px_30px_rgba(4,7,14,0.45)]"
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

        <div className="relative mt-2">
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

        <div className="mt-3 flex items-center gap-2 text-[13px] text-on-dark2">
          <span>낮음</span>
          <span className="h-2.5 flex-1 rounded bg-[linear-gradient(90deg,#26324A,#3E3346_8%,#7A3428_20%,#C93C1B_38%,#FF6B45_62%,#FF8A66)]" />
          <span>높음</span>
          <span className="ml-2 inline-block h-3 w-3 rounded-sm border-2 border-lime" />
          <span>강조 칸</span>
        </div>
        <p className="mt-2 text-[11px] leading-snug text-on-dark3">
          한 변 40m 육각 칸 · 서울 열린데이터광장 인허가(OA-23056·23059), 생활인구(OA-23016, 서울시·KT), S-DoT(OA-15964),
          휴지통(OA-15069) · 지도 © OpenFreeMap · OpenMapTiles · OpenStreetMap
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
