"use client";
// 참여자 반딧불 맵 — 위험 칸(코랄) 위에 치운 칸(연두)이 켜진다. 덱 12장 ① 반딧불 맵 · ④ 크루 리그 시안.
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Flag, Timer } from "lucide-react";
import AppShell from "@/components/app/AppShell";
import InfoTip from "@/components/InfoTip";
import { CONGEST_COLOR, CROWD_MULT, LIVE_SOURCE, fmtPop, hhmm, hourOf } from "@/lib/live";
import { hhOf } from "@/lib/rules";
import { useLive } from "@/lib/use-live";
import { useRewards } from "@/lib/use-rewards";
import { warmCapture } from "@/lib/warm";
import { loadLitCells, loadScores, useMe, type CrewScore } from "@/lib/me";
import { fmtClock, loadActiveRaid, loadBoard, loadCells, phaseOf, remainingMs, useServerNow, type BoardRow, type Raid } from "@/lib/raid";
import { riskAt, type RiskCollection } from "@/lib/risk";

const RiskMap = dynamic(() => import("@/components/risk/RiskMap"), { ssr: false });
// 지도 여백: 처음 값. 화면이 뜨면 위 카드(+레이드 띠)와 아래 순위 카드의 실제 높이를 재서 칸이 그 사이에 다 보이게 바꾼다
const DEFAULT_PAD = { top: 320, bottom: 160, left: 24, right: 24 };
const MIN_MAP = 140; // 카드 사이에 지도가 적어도 이만큼은 보이게(모자라면 아래 순위 카드 쪽 여백부터 줄임)

/** 19~23시는 밤, 0~5시는 새벽 */
const nightHourLabel = (h: number) => (h >= 18 ? `밤 ${h - 12}시` : `새벽 ${h || 12}시`);

function nightHour() {
  const h = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: "Asia/Seoul" }).format(new Date())) % 24;
  return h >= 5 && h < 18 ? { hour: 22, label: "오늘 밤 22시" } : { hour: h, label: `지금 ${h}시` };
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
  // 클린 레이드: 진행 중이거나 막 끝난(60분 안) 레이드
  const [raid, setRaid] = useState<Raid | null>(null);
  const [raidBoard, setRaidBoard] = useState<BoardRow[]>([]);
  const [raidCleared, setRaidCleared] = useState(0);
  const now = useServerNow(1000);
  // 서울시 실시간 도시데이터: 지금 건대입구역 인파 + 오늘 해산 예상 시각
  const live = useLive();
  const liveK = live?.areas.kondae;
  const rewards = useRewards(); // 지금 점수를 주는 때인가
  // 위 카드 · 아래 순위 카드의 실제 높이 → 지도 여백
  const wrapRef = useRef<HTMLDivElement>(null);
  const questRef = useRef<HTMLElement>(null);
  const leagueRef = useRef<HTMLElement>(null);
  const [pad, setPad] = useState(DEFAULT_PAD);
  const [ctrl, setCtrl] = useState(DEFAULT_PAD.bottom - 16); // 출처(ⓘ) 단추 높이: 순위 카드 바로 위(좁은 화면에서 여백을 줄여도 카드에 겹치지 않게)
  useEffect(() => {
    const w = wrapRef.current;
    const q = questRef.current;
    const l = leagueRef.current;
    if (!w || !q) return;
    const measure = () => {
      const H = w.clientHeight;
      if (!H) return;
      let top = q.offsetTop + q.offsetHeight + 12;
      let bottom = l && l.offsetParent ? H - l.offsetTop + 12 : 20; // 낮은 화면에선 순위 카드가 숨음
      if (H - top - bottom < MIN_MAP) bottom = Math.max(20, H - top - MIN_MAP);
      if (H - top - bottom < MIN_MAP) top = Math.max(60, H - bottom - MIN_MAP);
      setPad((p) => (Math.abs(p.top - top) < 4 && Math.abs(p.bottom - bottom) < 4 ? p : { top, bottom, left: 24, right: 24 }));
      const c = l && l.offsetParent ? H - l.offsetTop - 4 : 0;
      setCtrl((v) => (Math.abs(v - c) < 2 ? v : c));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(w);
    ro.observe(q);
    if (l) ro.observe(l);
    return () => ro.disconnect();
  }, []);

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
      }).catch(() => {}); // 못 읽으면 마지막 값 그대로
    load();
    const t = setInterval(load, 15000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const r = await loadActiveRaid();
      if (!alive) return;
      setRaid(r);
      if (!r) return;
      const [b, c] = await Promise.all([loadBoard(r.id), loadCells(r.id)]);
      if (!alive) return;
      setRaidBoard(b);
      setRaidCleared(c.filter((x) => r.target_cells.includes(x.cell_id)).length);
    };
    const safe = () => void load().catch(() => {});
    safe();
    const t = setInterval(safe, 8000);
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
  // 레이드 중·직후엔 리그 자리에 레이드 순위
  const phase = raid ? phaseOf(raid, now) : null;
  const inRaid = phase === "live" || phase === "ended";
  const myRaidRank = me?.crew ? raidBoard.findIndex((b) => b.crew_id === me.crew!.id) + 1 : 0;
  const raidRows = raidBoard.slice(0, 3);
  if (myRaidRank > 3) raidRows.push(raidBoard[myRaidRank - 1]);

  return (
    <AppShell me={me} points={mine?.points ?? 0} overlay>
      <div ref={wrapRef} className="absolute inset-0" data-testid="map-page" data-ready={ready ? "1" : "0"} data-lit={lit.length} data-pad-top={pad.top} data-pad-bottom={pad.bottom}>
        {data && (
          <RiskMap
            data={data}
            area="kondae"
            hour={hour}
            focusId={top?.properties.id ?? null}
            padding={pad}
            refitOnPadding
            ctrlBottom={ctrl}
            onSelect={() => {}}
            onReady={() => {
              setReady(true);
              warmCapture();
            }}
            litIds={lit}
            pulseId={pulseId}
          />
        )}
      </div>

      {/* 오늘의 퀘스트 */}
      <section ref={questRef} className="pointer-events-none absolute inset-x-0 top-12 z-10 px-3">
        {raid && phase === "live" && (
          <div
            className="pointer-events-auto mb-2 flex h-12 items-center gap-2 rounded-[14px] border-[1.5px] border-coral bg-ink/90 px-3"
            data-testid="map-raid-bar"
            data-phase="live"
          >
            <span className="h-2.5 w-2.5 flex-none rounded-full bg-coral shadow-[0_0_10px_rgba(255,107,69,0.9)]" />
            <b className="truncate text-[14.5px] text-white">클린 레이드 진행 중</b>
            <span className="chip chip-lime ml-auto h-7 text-[12.5px]">
              남은 칸 {Math.max(0, raid.target_cells.length - raidCleared)}/{raid.target_cells.length}
            </span>
            <span className="font-num flex items-center gap-1 text-[22px] text-coral" data-testid="map-raid-clock">
              <Timer className="h-4 w-4" />
              {fmtClock(remainingMs(raid, now))}
            </span>
          </div>
        )}
        {raid && phase === "ended" && raidBoard.length > 0 && (
          <div
            className="pointer-events-auto mb-2 flex h-11 items-center gap-2 rounded-[14px] border-[1.5px] border-lime/60 bg-ink/90 px-3 text-white"
            data-testid="map-raid-bar"
            data-phase="ended"
          >
            <Flag className="h-4 w-4 flex-none text-lime" />
            <b className="truncate text-[14px]">레이드 종료</b>
            <span className="ml-auto truncate text-[14px] font-extrabold text-lime" data-testid="map-raid-result">
              {myRaidRank > 0 ? `우리 크루 ${myRaidRank}위 · ${raidBoard[myRaidRank - 1].points}점` : `1위 ${raidBoard[0].name}`}
            </span>
          </div>
        )}
        <div className="glass pointer-events-auto rounded-[20px] p-4" data-testid="quest-card">
          <div className="flex items-center gap-2 text-[13px] font-bold text-on-dark2">
            <span className="h-2 w-2 rounded-full bg-coral" /> 오늘의 퀘스트 · {label}
          </div>
          <p className="font-head mt-1.5 text-[20px] leading-snug text-white">{top?.properties.road ?? "건대맛의거리"} 쪽이 제일 지저분해요!</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <span className="chip chip-coral">위험 칸 {highCount}개</span>
            <span className="chip chip-lime" data-testid="lit-count">밝힌 칸 {lit.length}개</span>
            {rewards && (
              <span className={`chip ${rewards.open ? "chip-lime" : "chip-od"}`} data-testid="map-rewards" data-open={rewards.open ? "1" : "0"} data-why={rewards.why ?? ""}>
                {rewards.open ? `보상 시간 ${hhOf(rewards.until!)}까지` : `점수는 ${hhOf(rewards.next!)}부터`}
              </span>
            )}
          </div>
          {liveK && (
            <div className="mt-2.5 border-t border-white/10 pt-2" data-testid="live-hint">
              <p className="flex items-center gap-1.5 text-[13px] text-on-dark2" data-testid="live-now" data-level={liveK.now.level}>
                <span className="h-2 w-2 flex-none rounded-full" style={{ background: CONGEST_COLOR[liveK.now.level], boxShadow: `0 0 8px ${CONGEST_COLOR[liveK.now.level]}` }} />
                <span className="min-w-0 truncate">{liveK.place}</span>
                <span className="flex-none">
                  지금 <b className="text-white">{liveK.now.level}</b>
                </span>
                {CROWD_MULT[liveK.now.level] > 1 && (
                  <span className="chip chip-coral h-6 flex-none px-2 text-[12px]" data-testid="live-mult" data-mult={CROWD_MULT[liveK.now.level]}>
                    점수 ×{CROWD_MULT[liveK.now.level]}
                  </span>
                )}
                {liveK.dispersal && (
                  <span className="ml-auto flex-none text-[12.5px] font-bold text-lime" data-testid="live-chance">
                    {nightHourLabel(hourOf(liveK.dispersal.to))} 줍기 찬스
                  </span>
                )}
                <span className={`${liveK.dispersal ? "" : "ml-auto "}flex-none`}>
                  <InfoTip label="실시간 인파 안내" title="실시간 인파" test="live-info">
                    {hhmm(liveK.now.at)} 기준 {liveK.place}에 {fmtPop(liveK.now.min, liveK.now.max)}이 있어요. 붐빌 때 수거함에 넣으면 기본 점수가 1.5배, 아주 붐비면 2배예요.
                    {liveK.dispersal
                      ? ` ${nightHourLabel(hourOf(liveK.dispersal.to))}쯤 사람들이 빠져요. 그때가 줍기 찬스! 이 시각은 앞으로 12시간 인구 예측에서 사람이 가장 많이 빠지는 때예요.`
                      : ""}
                    <span className="mt-1.5 block text-[11.5px] text-on-dark3">출처: {LIVE_SOURCE}</span>
                  </InfoTip>
                </span>
              </p>
            </div>
          )}
          <Link
            href="/capture"
            className="mt-3 flex h-[50px] items-center justify-center gap-2 rounded-[12px] bg-lime text-[16px] font-extrabold text-ink"
            data-testid="quest-accept"
          >
            <Camera className="h-5 w-5" /> 줍기 촬영
          </Link>
        </div>
        {pulseId && (
          <p className="chip chip-lime pointer-events-auto mx-auto mt-2 w-fit animate-pulse" data-testid="lit-toast">
            {pulseRoad ?? "골목"} 칸이 반딧불처럼 켜졌어요!
          </p>
        )}
      </section>

      {/* 크루 리그 */}
      <section ref={leagueRef} className="absolute inset-x-0 bottom-2 z-10 px-3 [@media(max-height:600px)]:hidden">
        <div className="glass rounded-[18px] px-3 py-2.5" data-testid="league" data-mode={inRaid ? "raid" : "all"}>
          <div className="mb-1 flex items-center px-1 text-[12.5px] font-bold text-on-dark2">
            {inRaid ? "레이드 순위" : "크루 리그"} <span className="ml-auto">칸 · 점수</span>
          </div>
          {(inRaid ? raidRows : league).length === 0 && (
            <p className="px-1 py-1 text-[13px] text-on-dark3">아직 밝힌 칸이 없어요. 첫 칸을 켜 보세요!</p>
          )}
          {(inRaid ? raidRows : league).map((s) => {
            const me1 = s.crew_id === me?.crew?.id;
            const r = (inRaid ? raidBoard : scores).findIndex((x) => x.crew_id === s.crew_id) + 1;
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
