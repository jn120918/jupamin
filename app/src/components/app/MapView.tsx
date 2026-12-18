"use client";
// 참여자 반딧불 맵 — 위험 칸(코랄) 위에 치운 칸(연두)이 켜진다. 덱 12장 ① 반딧불 맵 · ④ 크루 리그 시안.
// 칸을 누르면 아래에 골목 한 줄(도깨비불 · 소굴 서열)이 뜨고, '수배서 펼치기'를 누르면 골목 수배서(WantedSheet)가 아래에서 올라온다.
// 그 옆 '참여 기업 (N)'은 본가 방 창을 연다(CellActions, 열린 본가 방이 없으면 수배서 단추 하나만).
// 퀘스트의 '제일 지저분한 골목'과 소굴 서열은 같은 줄(densOf: 아직 안 치운 소굴)을 쓴다 — 퀘스트 골목을 누르면 '제일 큰 소굴'.
// 왼쪽 아래 알약(내 순위)을 누르면 리그(10등까지)가 아래에서 올라온다.
// 처음 온 사람에게는 지도 아래쪽 가운데에 연두 알약 '칸을 눌러 깨비 소문 듣기'(누르면 제일 지저분한 칸)를 띄운다. 칸을 한 번 열면 이 휴대폰에서는 다시 띄우지 않음.
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ChevronUp, Flag, Pointer, Swords, Timer, Trophy, X } from "lucide-react";
import AppShell from "@/components/app/AppShell";
import CellActions from "@/components/app/CellActions";
import InfoTip from "@/components/InfoTip";
import Sheet from "@/components/app/Sheet";
import { GoldLine } from "@/components/app/GoldPot";
import { HouseBanner, useHouses } from "@/components/app/HouseBoard";
import WantedSheet, { Flames, denText, densOf, flamesOf } from "@/components/app/WantedSheet";
import { CONGEST_COLOR, CROWD_MULT, LIVE_SOURCE, fmtPop, hhmm, hourOf } from "@/lib/live";
import { hhOf } from "@/lib/rules";
import { useLive } from "@/lib/use-live";
import { useRewards } from "@/lib/use-rewards";
import { warmCapture } from "@/lib/warm";
import { loadLitInfo, loadScores, useMe, type CrewScore, type LitCell, type Me } from "@/lib/me";
import { fmtClock, loadActiveRaid, loadBoard, loadCells, phaseOf, remainingMs, useServerNow, type BoardRow, type Raid } from "@/lib/raid";
import { AREAS, riskAt, type RiskCollection, type RiskFeature } from "@/lib/risk";

const RiskMap = dynamic(() => import("@/components/risk/RiskMap"), { ssr: false });
// 지도 여백: 위는 처음 값. 화면이 뜨면 위 카드(+레이드 띠)의 실제 높이를 재서 칸이 그 아래에 다 보이게 바꾼다. 아래는 순위 알약 자리
const BOTTOM_PAD = 72;
const DEFAULT_PAD = { top: 320, bottom: BOTTOM_PAD, left: 24, right: 24 };
const MIN_MAP = 140; // 위 카드 아래로 지도가 적어도 이만큼은 보이게
// 칸을 한 번이라도 열었는가(이 휴대폰). 열었으면 지도 위 안내 알약을 다시 띄우지 않는다
const TAP_KEY = "jp_cell_tapped";
const TAP_EVENT = "jp-cell-tapped";
const tapSub = (cb: () => void) => {
  addEventListener(TAP_EVENT, cb);
  addEventListener("storage", cb);
  return () => {
    removeEventListener(TAP_EVENT, cb);
    removeEventListener("storage", cb);
  };
};
const readTapped = () => {
  try {
    return localStorage.getItem(TAP_KEY) === "1";
  } catch {
    return false;
  }
};
const markTapped = () => {
  try {
    localStorage.setItem(TAP_KEY, "1");
  } catch {}
  dispatchEvent(new Event(TAP_EVENT));
};

/** 19~23시는 밤, 0~5시는 새벽 */
const nightHourLabel = (h: number) => (h >= 18 ? `밤 ${h - 12}시` : `새벽 ${h || 12}시`);

function nightHour() {
  const h = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: "Asia/Seoul" }).format(new Date())) % 24;
  return h >= 5 && h < 18 ? { hour: 22, label: "오늘 밤 22시" } : { hour: h, label: `지금 ${h}시` };
}

type Row = CrewScore | BoardRow;
const isOn = (x: Row) => Number(x.points) > 0 || Number(x.cells) > 0; // 줍은 크루(시험·빈 크루는 순위에 안 보임)
type Cell = { f: RiskFeature; rank: number; of: number; lit: LitCell | null };

function LeagueRow({ s, r, me1 }: { s: Row; r: number; me1: boolean }) {
  return (
    <div
      className={`flex h-11 items-center gap-2.5 rounded-[10px] px-2 text-[14.5px] ${me1 ? "bg-lime font-extrabold text-ink" : "text-white"}`}
      data-testid="league-row"
      data-me={me1 ? "1" : "0"}
    >
      <span className={`font-num w-7 flex-none text-center text-[16px] ${me1 ? "" : r <= 3 ? "text-lime" : "text-on-dark2"}`}>{r}</span>
      <span className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: s.color }} aria-hidden />
      <span className="min-w-0 truncate">{s.name}</span>
      <span className={`ml-auto flex-none text-[12.5px] ${me1 ? "" : "text-on-dark2"}`}>{s.cells}칸</span>
      <span className="font-num w-16 flex-none text-right">{Number(s.points).toLocaleString()}</span>
    </div>
  );
}

/** 리그(레이드 중·직후엔 레이드 순위): 내 순위 카드(바로 위 순위까지 남은 점수) + 10등까지 */
function LeagueSheet({ board, myRank, me, inRaid, gap, onClose }: { board: Row[]; myRank: number; me: Me | null; inRaid: boolean; gap: string | null; onClose: () => void }) {
  const top = board.filter(isOn).slice(0, 10); // 점수 순서라 줍은 크루가 앞에 모여 있음 → i+1 이 순위
  const mine = myRank ? board[myRank - 1] : undefined;
  const mineOn = !!mine && isOn(mine);
  const unit = inRaid ? "위" : "등";
  return (
    <Sheet label={inRaid ? "레이드 순위" : "리그"} onClose={onClose} test="league-sheet">
      <div className="px-4 pb-2">
        <h2 className="font-head flex items-center gap-2 text-[22px] text-white">
          {inRaid ? <Swords className="h-5 w-5 text-coral" aria-hidden /> : <Trophy className="h-5 w-5 text-lime" aria-hidden />}
          {inRaid ? "레이드 순위" : "리그"}
        </h2>
        <p className="mt-0.5 text-[13px] text-on-dark2">{inRaid ? "이번 레이드에서 수거함에 넣은 점수예요" : "수거함에 넣은 점수와 밝힌 칸이에요"}</p>
        {mine && (
          <div className="mt-3 rounded-[16px] border-[1.5px] border-lime bg-lime/10 p-4" data-testid="league-mine">
            <p className="text-[12.5px] font-bold text-on-dark2">내 순위</p>
            <div className="mt-0.5 flex items-end gap-3">
              <b className="font-head min-w-0 truncate text-[22px] text-white">{mine.name}</b>
              <span className="font-num ml-auto flex-none text-[30px] leading-none text-lime">{mineOn ? `${myRank}${unit}` : "–"}</span>
            </div>
            <p className="mt-1 text-[13.5px] text-on-dark2">
              {Number(mine.points).toLocaleString()}점 · {mine.cells}칸
            </p>
            <p className="mt-1.5 text-[13.5px] font-bold text-lime" data-testid="league-gap">
              {gap ?? "아직 0점이에요. 첫 줍기로 순위에 올라 보세요!"}
            </p>
          </div>
        )}
        {top.length > 0 && (
          <div className="mt-4 flex items-center px-2 text-[12.5px] font-bold text-on-dark2">
            순위<span className="ml-auto">칸 · 점수</span>
          </div>
        )}
        <div className="mt-1" data-testid="league-rows">
          {top.length === 0 && <p className="px-2 py-3 text-[14px] text-on-dark3">아직 밝힌 칸이 없어요. 첫 칸을 켜 보세요!</p>}
          {top.map((s, i) => (
            <LeagueRow key={s.crew_id} s={s} r={i + 1} me1={s.crew_id === me?.crew?.id} />
          ))}
          {mineOn && myRank > top.length && (
            <>
              <p className="py-0.5 text-center text-on-dark3" aria-hidden>
                ⋯
              </p>
              <LeagueRow s={mine} r={myRank} me1 />
            </>
          )}
        </div>
      </div>
    </Sheet>
  );
}

export default function MapView() {
  const { me } = useMe();
  const sp = useSearchParams();
  const pulseId = sp.get("lit");
  const [data, setData] = useState<RiskCollection | null>(null);
  const [litInfo, setLitInfo] = useState<LitCell[]>([]); // 켜진 칸 + 칸마다 줍기 수 · 마지막 시각
  const [sel, setSel] = useState<string | null>(null); // 누른 칸 → 아래에 골목 한 줄
  const [sheet, setSheet] = useState<"league" | "wanted" | null>(null); // 아래에서 올라온 창
  const pick = (id: string | null) => {
    setSheet(null);
    setSel((s) => (id === null || s === id ? null : id));
  };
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
  const mult = liveK ? CROWD_MULT[liveK.now.level] : 1;
  const rewards = useRewards(); // 지금 점수를 주는 때인가
  const { list: houses } = useHouses(); // 열린 본가 방 → 칸 창의 '참여 기업 (N)'
  const tapped = useSyncExternalStore(tapSub, readTapped, () => true); // 서버 그림에서는 알약을 그리지 않음
  useEffect(() => {
    if (sel && !readTapped()) markTapped();
  }, [sel]);
  // 위 카드의 실제 높이 → 지도 여백
  const wrapRef = useRef<HTMLDivElement>(null);
  const questRef = useRef<HTMLElement>(null);
  const [pad, setPad] = useState(DEFAULT_PAD);
  // 칸을 보거나 창을 연 동안은 여백을 그대로 둔다(높이가 바뀔 때마다 지도가 움직이면 어지러움). 닫으면 다시 잰다
  const hold = useRef(false);
  const remeasure = useRef(() => {});
  useEffect(() => {
    const w = wrapRef.current;
    const q = questRef.current;
    if (!w || !q) return;
    const measure = () => {
      const H = w.clientHeight;
      if (!H || hold.current) return;
      let top = q.offsetTop + q.offsetHeight + 12;
      let bottom = BOTTOM_PAD;
      if (H - top - bottom < MIN_MAP) bottom = Math.max(20, H - top - MIN_MAP);
      if (H - top - bottom < MIN_MAP) top = Math.max(60, H - bottom - MIN_MAP);
      setPad((p) => (Math.abs(p.top - top) < 4 && Math.abs(p.bottom - bottom) < 4 ? p : { top, bottom, left: 24, right: 24 }));
    };
    remeasure.current = measure;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(w);
    ro.observe(q);
    return () => ro.disconnect();
  }, []);
  const held = sel !== null || sheet !== null;
  // 누른 칸 카드 높이: 지도 출처(ⓘ)를 카드 위로 올림
  const [peekH, setPeekH] = useState(0);
  const peekRef = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const ro = new ResizeObserver(() => setPeekH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => {
    hold.current = held;
    if (!held) remeasure.current();
  }, [held]);
  useEffect(() => {
    if (!sel || sheet) return; // 창이 열려 있으면 Esc 는 창만 닫음(Sheet)
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) setSel(null); // ⓘ 말풍선을 닫은 Esc 는 건너뜀
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [sel, sheet]);

  useEffect(() => {
    fetch("/data/risk.geojson").then((r) => r.json()).then(setData).catch(() => setData(null));
  }, []);
  useEffect(() => {
    let alive = true;
    const load = () =>
      Promise.all([loadLitInfo(), loadScores()]).then(([l, s]) => {
        if (!alive) return;
        setLitInfo(l);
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
  const lit = useMemo(() => litInfo.map((c) => c.cell_id), [litInfo]);
  const litSet = useMemo(() => new Set(lit), [lit]);
  const top = useMemo(() => densOf(kondae, litSet)[0], [kondae, litSet]); // 아직 안 치운 소굴 1위 = 퀘스트 골목
  const highCount = kondae.filter((f) => riskAt(f, hour) >= 0.6 && !litSet.has(f.properties.id)).length;
  const pulseRoad = pulseId ? data?.features.find((f) => f.properties.id === pulseId)?.properties.road : null;
  const cell = useMemo((): Cell | null => {
    const fs = data?.features ?? [];
    const f = sel ? fs.find((x) => x.properties.id === sel) : undefined;
    if (!f) return null;
    const p = f.properties;
    const dens = densOf(fs.filter((x) => x.properties.area === p.area), litSet); // 서열은 아직 안 치운 소굴끼리(켜진 칸은 서열 대신 정화 기록)
    return { f, rank: dens.filter((x) => x.properties.b > p.b).length + 1, of: dens.length, lit: litInfo.find((c) => c.cell_id === p.id) ?? null };
  }, [sel, data, litInfo, litSet]);
  const mine = me?.crew ? scores.find((s) => s.crew_id === me.crew!.id) : undefined;
  const rank = mine ? scores.findIndex((s) => s.crew_id === mine.crew_id) + 1 : 0;
  // 레이드 중·직후엔 리그 자리에 레이드 순위
  const phase = raid ? phaseOf(raid, now) : null;
  const inRaid = phase === "live" || phase === "ended";
  const myRaidRank = me?.crew ? raidBoard.findIndex((b) => b.crew_id === me.crew!.id) + 1 : 0;
  const board: Row[] = inRaid ? raidBoard : scores;
  const myRank = inRaid ? myRaidRank : rank;
  const myRow = myRank ? board[myRank - 1] : undefined;
  // 바로 위 순위까지 남은 점수
  const gap = (() => {
    const mp = myRow ? Number(myRow.points) : 0;
    if (!mp) return null;
    if (myRank === 1) {
      const d = board.length > 1 ? mp - Number(board[1].points) : 0;
      return d > 0 ? `1등이에요! 2등과 ${d.toLocaleString()}점 차이` : "1등이에요!";
    }
    const d = Number(board[myRank - 2].points) - mp;
    return d > 0 ? `${myRank - 1}등까지 ${d.toLocaleString()}점 남았어요` : `${myRank - 1}등과 같은 점수! 한 번 더 넣으면 앞서요`;
  })();
  const pillText = inRaid
    ? myRow
      ? `레이드 ${myRank}위 · ${myRow.name}`
      : "레이드 순위"
    : myRow && isOn(myRow)
      ? `내 순위 ${myRank}등 · ${Number(myRow.points).toLocaleString()}점`
      : "리그";

  return (
    <AppShell me={me} overlay>
      <div ref={wrapRef} className="absolute inset-0" data-testid="map-page" data-ready={ready ? "1" : "0"} data-lit={lit.length} data-pad-top={pad.top} data-pad-bottom={pad.bottom}>
        {data && (
          <RiskMap
            data={data}
            area="kondae"
            hour={hour}
            focusId={sel ?? top?.properties.id ?? null}
            padding={pad}
            refitOnPadding
            ctrlBottom={cell && peekH ? peekH + 14 : 14}
            revealId={sel}
            revealBottom={152}
            onSelect={pick}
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
      <section ref={questRef} className="pointer-events-none absolute inset-x-0 top-14 z-10 px-3">
        {raid && phase === "live" && (
          <div
            className="pointer-events-auto mb-2 flex h-12 items-center gap-2 rounded-[14px] border-[1.5px] border-coral bg-ink/90 px-3"
            data-testid="map-raid-bar"
            data-phase="live"
          >
            <span className="h-2.5 w-2.5 flex-none rounded-full bg-coral shadow-[0_0_10px_rgba(255,107,69,0.9)]" />
            <b className="truncate text-[14.5px] text-white">
              클린 레이드<span className="max-[379px]:hidden"> 진행 중</span>
            </b>
            <span className="chip chip-lime ml-auto h-7 text-[12.5px]">
              남은 칸 {Math.max(0, raid.target_cells.length - raidCleared)}/{raid.target_cells.length}
            </span>
            <span className="font-num flex flex-none items-center gap-1 text-[22px] text-coral tabular-nums max-[379px]:text-[20px]" data-testid="map-raid-clock">
              <Timer className="h-4 w-4 max-[379px]:hidden" />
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
              {myRaidRank > 0 ? `내 순위 ${myRaidRank}위 · ${raidBoard[myRaidRank - 1].points}점` : `1위 ${raidBoard[0].name}`}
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
                {mult > 1 && (
                  <span className="chip chip-coral h-6 flex-none px-2 text-[12px]" data-testid="live-mult" data-mult={mult}>
                    점수 ×{mult}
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
          <GoldLine />
        </div>
        {!cell && <HouseBanner />}
        {pulseId && !cell && (
          <p className="chip chip-lime pointer-events-auto mx-auto mt-2 w-fit animate-pulse" data-testid="lit-toast">
            {pulseRoad ?? "골목"} 칸이 반딧불처럼 켜졌어요!
          </p>
        )}
      </section>

      {/* 누른 칸: 골목 한 줄 → 수배서 펼치기 | 참여 기업 (N) */}
      {cell ? (
        <section className="pointer-events-none absolute inset-x-0 bottom-2 z-10 px-3">
          <div ref={peekRef} className="glass pointer-events-auto rounded-[18px] p-3 pl-4" data-testid="cell-peek" data-cell={cell.f.properties.id} data-lit={cell.lit ? "1" : "0"}>
            <div className="flex items-center gap-2">
              <span className={`h-2 w-2 flex-none rounded-full ${cell.lit ? "bg-lime" : "bg-coral"}`} />
              <b className="font-head min-w-0 truncate text-[18px] text-white" data-testid="cell-road">
                {cell.f.properties.road ?? "이름 없는 길목"}
              </b>
              <button
                type="button"
                onClick={() => pick(null)}
                aria-label="골목 닫기"
                className="-my-1.5 -mr-1.5 ml-auto grid h-9 w-9 flex-none place-items-center rounded-full text-on-dark2"
                data-testid="cell-close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-1 flex min-w-0 items-center gap-2 text-[13px] text-on-dark2" data-testid="cell-sum">
              {cell.lit ? (
                <span className="chip chip-lime h-7 text-[12.5px]">정화 완료 · {cell.lit.pickups}번 퇴치</span>
              ) : (
                <>
                  <Flames n={flamesOf(cell.f.properties[`r${hour}`] ?? 0)} />
                  <span className="min-w-0 truncate">{denText(AREAS[cell.f.properties.area].short, cell.rank, cell.of, cell.f.properties.b)}</span>
                </>
              )}
            </div>
            <CellActions lit={cell.lit !== null} houses={houses.length} onOpen={() => setSheet("wanted")} />
          </div>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setSheet("league")}
          className={`glass absolute bottom-3 left-3 z-10 flex h-11 max-w-[calc(100%-24px)] items-center gap-2 rounded-full pr-3.5 pl-3 text-[14px] font-extrabold text-white ${inRaid ? "border-[1.5px] border-coral/70" : ""}`}
          data-testid="league"
          data-mode={inRaid ? "raid" : "all"}
          aria-haspopup="dialog"
        >
          {inRaid ? <Swords className="h-4 w-4 flex-none text-coral" aria-hidden /> : <Trophy className="h-4 w-4 flex-none text-lime" aria-hidden />}
          <span className="min-w-0 truncate">{pillText}</span>
          <ChevronUp className="h-4 w-4 flex-none text-on-dark2" aria-hidden />
        </button>
      )}

      {/* 처음 온 사람에게: 지도 아래쪽 가운데 연두 알약(순위 알약 위). 누르면 제일 지저분한 칸. 칸을 한 번 열면 다시 띄우지 않음 */}
      {!cell && !sheet && ready && top && !tapped && (
        <div className="pointer-events-none absolute inset-x-3 bottom-[68px] z-10 flex justify-center">
          <button
            type="button"
            onClick={() => pick(top.properties.id)}
            className="map-hint pointer-events-auto flex h-12 max-w-full items-center gap-2 rounded-full bg-lime pr-5 pl-4 text-[15px] font-extrabold whitespace-nowrap text-ink transition hover:bg-[#e2ff6e] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-ink focus-visible:outline-none active:scale-[0.97]"
            data-testid="map-hint"
          >
            <Pointer className="map-hint-tap h-5 w-5 flex-none" aria-hidden />
            칸을 눌러 깨비 소문 듣기
          </button>
        </div>
      )}

      {sheet === "league" && <LeagueSheet board={board} myRank={myRank} me={me} inRaid={inRaid} gap={gap} onClose={() => setSheet(null)} />}
      {sheet === "wanted" && cell && data && (
        <WantedSheet
          key={cell.f.properties.id}
          f={cell.f}
          all={data.features}
          rank={cell.rank}
          of={cell.of}
          lit={cell.lit}
          hour={hour}
          rewards={rewards}
          mult={mult}
          onClose={() => setSheet(null)}
        />
      )}
    </AppShell>
  );
}
