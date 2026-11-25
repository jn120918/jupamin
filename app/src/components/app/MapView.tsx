"use client";
// 참여자 반딧불 맵 — 위험 칸(코랄) 위에 치운 칸(연두)이 켜진다. 덱 12장 ① 반딧불 맵 · ④ 크루 리그 시안.
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Camera } from "lucide-react";
import AppShell from "@/components/app/AppShell";
import { loadLitCells, loadScores, useMe, type CrewScore } from "@/lib/me";
import { riskAt, type RiskCollection } from "@/lib/risk";

const RiskMap = dynamic(() => import("@/components/risk/RiskMap"), { ssr: false });
const PAD = { top: 210, bottom: 230, left: 24, right: 24 };

function nightHour() {
  const h = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: "Asia/Seoul" }).format(new Date())) % 24;
  return h >= 5 && h < 18 ? { hour: 22, label: "오늘 밤 22시 예상" } : { hour: h, label: `지금 ${h}시` };
}

export default function MapView() {
  const { me } = useMe();
  const sp = useSearchParams();
  const pulseId = sp.get("lit");
  const [data, setData] = useState<RiskCollection | null>(null);
  const [lit, setLit] = useState<string[]>([]);
  const [scores, setScores] = useState<CrewScore[]>([]);
  const [ready, setReady] = useState(false);
  const [{ hour, label }] = useState(nightHour);

  useEffect(() => {
    fetch("/data/risk.geojson").then((r) => r.json()).then(setData).catch(() => setData(null));
  }, []);
  useEffect(() => {
    let alive = true;
    const load = () =>
      Promise.all([loadLitCells(), loadScores()]).then(([l, s]) => {
        if (!alive) return;
        setLit(l);
        setScores(s);
      });
    load();
    const t = setInterval(load, 15000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const kondae = useMemo(() => (data ? data.features.filter((f) => f.properties.area === "kondae") : []), [data]);
  const litSet = useMemo(() => new Set(lit), [lit]);
  const top = useMemo(
    () => [...kondae].filter((f) => !litSet.has(f.properties.id)).sort((a, b) => riskAt(b, hour) - riskAt(a, hour))[0],
    [kondae, litSet, hour],
  );
  const highCount = kondae.filter((f) => riskAt(f, hour) >= 0.6 && !litSet.has(f.properties.id)).length;
  const pulseRoad = pulseId ? data?.features.find((f) => f.properties.id === pulseId)?.properties.road : null;
  const mine = me?.crew ? scores.find((s) => s.crew_id === me.crew!.id) : undefined;
  const rank = mine ? scores.findIndex((s) => s.crew_id === mine.crew_id) + 1 : 0;
  const league = scores.slice(0, 3);
  if (mine && rank > 3) league.push(mine);

  return (
    <AppShell me={me} points={mine?.points ?? 0} overlay>
      <div className="absolute inset-0" data-testid="map-page" data-ready={ready ? "1" : "0"} data-lit={lit.length}>
        {data && (
          <RiskMap
            data={data}
            area="kondae"
            hour={hour}
            focusId={top?.properties.id ?? null}
            padding={PAD}
            onSelect={() => {}}
            onReady={() => setReady(true)}
            litIds={lit}
            pulseId={pulseId}
          />
        )}
      </div>

      {/* 오늘의 퀘스트 */}
      <section className="pointer-events-none absolute inset-x-0 top-12 z-10 px-3">
        <div className="glass pointer-events-auto rounded-[20px] p-4" data-testid="quest-card">
          <div className="flex items-center gap-2 text-[13px] font-bold text-on-dark2">
            <span className="h-2 w-2 rounded-full bg-coral" /> 오늘의 퀘스트 · {label}
          </div>
          <p className="font-head mt-1.5 text-[20px] leading-snug text-white">{top?.properties.road ?? "건대맛의거리"} 일대 위험 높음</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <span className="chip chip-coral">위험 칸 {highCount}개</span>
            <span className="chip chip-lime" data-testid="lit-count">밝힌 칸 {lit.length}개</span>
          </div>
          <Link
            href="/capture"
            className="mt-3 flex h-[50px] items-center justify-center gap-2 rounded-[12px] bg-lime text-[16px] font-extrabold text-ink"
            data-testid="quest-accept"
          >
            <Camera className="h-5 w-5" /> 줍기 촬영 →
          </Link>
        </div>
        {pulseId && (
          <p className="chip chip-lime pointer-events-auto mx-auto mt-2 w-fit animate-pulse" data-testid="lit-toast">
            {pulseRoad ?? "골목"} 칸이 반딧불처럼 켜졌어요!
          </p>
        )}
      </section>

      {/* 크루 리그 */}
      <section className="absolute inset-x-0 bottom-2 z-10 px-3">
        <div className="glass rounded-[18px] px-3 py-2.5" data-testid="league">
          <div className="mb-1 flex items-center px-1 text-[12.5px] font-bold text-on-dark2">
            크루 리그 <span className="ml-auto">칸 · 점수</span>
          </div>
          {league.length === 0 && <p className="px-1 py-1 text-[13px] text-on-dark3">아직 밝힌 칸이 없어요. 첫 칸을 켜 보세요!</p>}
          {league.map((s) => {
            const me1 = s.crew_id === mine?.crew_id;
            const r = scores.findIndex((x) => x.crew_id === s.crew_id) + 1;
            return (
              <div
                key={s.crew_id}
                className={`flex h-9 items-center gap-2 rounded-[9px] px-2 text-[13.5px] ${me1 ? "bg-lime font-extrabold text-ink" : "text-white"}`}
              >
                <span className={`font-num w-5 text-center ${me1 ? "" : "text-on-dark2"}`}>{r}</span>
                <span className="truncate">{s.name}</span>
                <span className={`ml-auto text-[12px] ${me1 ? "" : "text-on-dark2"}`}>{s.cells}칸</span>
                <span className="font-num w-14 text-right">{Number(s.points).toLocaleString()}</span>
              </div>
            );
          })}
        </div>
      </section>
    </AppShell>
  );
}
