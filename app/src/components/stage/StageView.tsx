"use client";
// 무대 전광판 — 덱 14장 '클린 레이드' 시안. 1920×1080 기준으로 그리고 화면 크기에 맞춰 통째로 줄이고 늘린다.
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import QRCode from "qrcode";
import { Check, Flag, QrCode, Trophy, Volume2, VolumeX } from "lucide-react";
import AlleyPhoto from "@/components/app/AlleyPhoto";
import ItemIcon from "@/components/app/ItemIcon";
import Kkaebi from "@/components/app/Kkaebi";
import TourBack from "@/components/TourBack";
import { alleyLevel, hasAlley } from "@/lib/alleys";
import { CATALOG_BY_ID } from "@/lib/catalog";
import { KKAEBI } from "@/lib/kkaebi";
import { CONGEST_COLOR, CROWD_MULT } from "@/lib/live";
import { useLive } from "@/lib/use-live";
import { audioOn, setSfxOff, sfx, unlock, useAudioOn } from "@/lib/sfx";
import { fmtClock, loadActiveRaid, loadBins, phaseOf, remainingMs, useRaidLive, useServerNow, type BinInfo, type BoardRow } from "@/lib/raid";
import type { RiskCollection } from "@/lib/risk";

const RiskMap = dynamic(() => import("@/components/risk/RiskMap"), { ssr: false });
const W = 1920;
const H = 1080;
const MAP_PAD = { top: 110, bottom: 70, left: 150, right: 150 };

// 화면 크기에 맞춘 배율(크기 바뀔 때만 다시 계산)
function subscribeResize(cb: () => void) {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
}
const getScale = () => Math.min(window.innerWidth / W, window.innerHeight / H);
// 휴대폰처럼 위아래(또는 양옆)에 빈 띠가 넉넉하면 '둘러보기' 단추를 그 빈 곳(화면 왼쪽 위)에, 아니면 전광판 머리의 줍파민 자리에
const getRoomy = () => window.innerHeight - H * getScale() >= 120 || window.innerWidth - W * getScale() >= 260;

function ago(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 10) return "방금";
  if (s < 60) return `${s}초 전`;
  return `${Math.floor(s / 60)}분 전`;
}

export default function StageView() {
  const { raid: raidId } = useParams<{ raid: string }>();
  const live = useRaidLive(raidId);
  const now = useServerNow(250);
  const scale = useSyncExternalStore(subscribeResize, getScale, () => 0.5);
  const roomy = useSyncExternalStore(subscribeResize, getRoomy, () => false);
  const [data, setData] = useState<RiskCollection | null>(null);
  const [qr, setQr] = useState("");
  const [mapReady, setMapReady] = useState(false);
  const [bins, setBins] = useState<BinInfo[]>([]);
  // 서울시 실시간 도시데이터: 지금 건대입구역 인파(레이드 = 해산 시간)
  const crowd = useLive()?.areas.kondae;

  useEffect(() => {
    fetch("/data/risk.geojson").then((r) => r.json()).then(setData).catch(() => setData(null));
    loadBins().then(setBins).catch(() => setBins([]));
    QRCode.toString(`${location.origin}/join`, { type: "svg", margin: 1, color: { dark: "#0F1522", light: "#FFFFFF" } })
      .then(setQr)
      .catch(() => setQr(""));
  }, []);

  const { raid, board, cells, events, last } = live;
  const phase = phaseOf(raid, now);
  const left = remainingMs(raid, now);

  // 소리: 새 소식(톡) · '정화 완료!'(북·징) · 시상대 — 브라우저 정책상 한 번 눌러야 나므로 머리에 '소리 켜기'
  const audio = useAudioOn();
  useEffect(() => {
    const on = (e: Event) => {
      if (!(e.target as Element | null)?.closest?.('[data-testid="stage-sound"]')) unlock("stage");
    };
    window.addEventListener("pointerdown", on);
    window.addEventListener("keydown", on);
    return () => {
      window.removeEventListener("pointerdown", on);
      window.removeEventListener("keydown", on);
    };
  }, []);
  const heard = useRef<string | number>("");
  useEffect(() => {
    if (!last || heard.current === last.id) return;
    heard.current = last.id;
    if (!audioOn() || phase === "ended") return;
    if (last.first_clear) sfx.clear();
    else if (last.evolved) sfx.evolve();
    else sfx.feed();
  }, [last, phase]);
  const before = useRef(phase);
  useEffect(() => {
    if (before.current === "live" && phase === "ended" && audioOn()) sfx.finale();
    before.current = phase;
  }, [phase]);
  // 끝난 레이드 화면에 머물러 있을 때 새 레이드가 시작되면 그 전광판으로(무대에서 주소를 다시 치지 않게)
  useEffect(() => {
    if (phase !== "ended") return;
    const t = setInterval(() => {
      loadActiveRaid()
        .then((r) => {
          if (r && r.id !== raidId && phaseOf(r, Date.now()) === "live") window.location.replace(`/stage/${r.id}`); // 화면을 통째로 새로 열어 옛 지도가 남지 않게
        })
        .catch(() => {});
    }, 5000);
    return () => clearInterval(t);
  }, [phase, raidId]);
  const targets = useMemo(() => raid?.target_cells ?? [], [raid]);
  const cleared = cells.filter((c) => targets.includes(c.cell_id));
  const remaining = Math.max(0, targets.length - cleared.length);
  const litIds = useMemo(() => cells.map((c) => c.cell_id), [cells]);
  const labels = useMemo(() => Object.fromEntries(cells.map((c) => [c.cell_id, `${c.crew_name ?? "참여자"} 차지`])), [cells]);
  const totalPickups = board.reduce((s, b) => s + b.pickups, 0);
  // 새 칸이 처음 정화되면 '정화 완료!'(2.6초 CSS 연출 뒤 투명하게 남음 — 소식 id 가 바뀌면 다시)
  const showClear = !!last?.first_clear && phase !== "ended";
  const hurry = phase === "live" && left <= 60_000;
  // 골목 사진(AI 연출): 건대맛의거리 골목 한 장 — 목표 칸의 수거함 골목을 치울수록 한 단계씩 밝아지고 쓰레기가 준다
  const clearedIds = useMemo(() => new Set(cleared.map((c) => c.cell_id)), [cleared]);
  const alleys = useMemo(
    () =>
      bins
        .filter((b) => hasAlley(b.id) && (targets.length === 0 || targets.includes(b.cell_id)))
        .map((b) => ({ bin: b.id, cell: b.cell_id, road: b.label, clean: clearedIds.has(b.cell_id) })),
    [bins, targets, clearedIds],
  );
  const cleanN = alleys.filter((a) => a.clean).length;
  const level = alleyLevel(cleanN, alleys.length);
  // '정화 완료!' 사진: 이번 소식의 골목까지 친 단계로 한 칸 올라감(칸 목록이 소식보다 늦게 와도 같게)
  const clearIsAlley = !!last && alleys.some((a) => a.cell === last.cell_id || a.road === last.road);
  const afterN = last ? alleys.filter((a) => a.clean || a.cell === last.cell_id || a.road === last.road).length : 0;

  return (
    <div className="fixed inset-0 overflow-hidden bg-ink">
      <div
        className="absolute top-1/2 left-1/2 origin-center overflow-hidden bg-ink"
        style={{ width: W, height: H, transform: `translate(-50%, -50%) scale(${scale})` }}
        data-testid="stage-page"
        data-phase={phase}
        data-ready={live.loaded && mapReady ? "1" : "0"}
        data-target={targets.length}
        data-cleared={cleared.length}
        data-remaining={remaining}
        data-crews={board.length}
        data-live={live.connected ? "1" : "0"}
        data-last-event={last?.id ?? ""}
        data-last-received={last?.receivedAt ?? ""}
      >
        {/* 배경 빛 */}
        <div aria-hidden className="pointer-events-none absolute -top-40 -left-40 h-[640px] w-[640px] rounded-full bg-lime/10 blur-[120px]" />
        <div aria-hidden className="pointer-events-none absolute -right-40 -bottom-40 h-[560px] w-[560px] rounded-full bg-coral/10 blur-[120px]" />

        {/* 머리 */}
        <header className="absolute top-[38px] right-[56px] left-[56px] flex items-center gap-4">
          <span className={`h-4 w-4 rounded-full ${phase === "live" ? "bg-coral shadow-[0_0_18px_rgba(255,107,69,0.9)]" : "bg-on-dark3"}`} />
          <h1 className="font-head text-[46px] leading-none text-white">{raid?.name.includes("클린 레이드") ? raid.name : "클린 레이드"}</h1>
          <span className="text-[24px] font-bold text-on-dark2" data-testid="stage-name">
            {raid?.name.includes("클린 레이드") ? "" : `${raid?.name ?? "레이드"} · `}건대맛의거리
          </span>
          <span
            className={`chip h-9 px-4 text-[18px] ${phase === "live" ? "chip-lime" : phase === "ended" ? "chip-coral" : "chip-od"}`}
            data-testid="stage-status"
          >
            {phase === "live" ? "진행 중" : phase === "ended" ? "종료" : "시작 전"}
          </span>
          {crowd && (
            <span
              className="flex items-center gap-2.5 rounded-full bg-ink2/80 px-4 py-1.5 text-[18px] font-bold text-on-dark2"
              data-testid="stage-crowd"
              data-level={crowd.now.level}
            >
              <span className="h-3 w-3 rounded-full" style={{ background: CONGEST_COLOR[crowd.now.level], boxShadow: `0 0 12px ${CONGEST_COLOR[crowd.now.level]}` }} />
              {crowd.place} 지금 <b className="text-white">{crowd.now.level}</b>
              {CROWD_MULT[crowd.now.level] > 1 && (
                <b className="rounded-full bg-coral px-2.5 py-0.5 text-[16px] text-white" data-testid="stage-mult">
                  점수 ×{CROWD_MULT[crowd.now.level]}
                </b>
              )}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              if (audio) return setSfxOff(true);
              setSfxOff(false);
              unlock("stage");
            }}
            className={`relative z-30 ml-auto flex h-11 items-center gap-2 rounded-full px-4 text-[18px] font-bold ${audio ? "text-on-dark3" : "bg-lime text-ink"} ${phase === "ended" ? "invisible" : ""}`}
            data-testid="stage-sound"
            data-on={audio ? "1" : "0"}
          >
            {audio ? <Volume2 className="h-6 w-6" /> : <VolumeX className="h-6 w-6" />} {audio ? "소리" : "소리 켜기"}
          </button>
          <span className="flex items-center gap-2 text-[18px] font-bold text-on-dark2" data-testid="stage-live">
            <span className={`h-2.5 w-2.5 rounded-full ${live.connected ? "bg-lime" : "bg-coral"}`} />
            {live.connected ? "실시간" : "다시 연결 중"}
          </span>
          {roomy ? (
            <span className="font-head text-[30px] text-lime">줍파민</span>
          ) : (
            <TourBack size="stage" className="z-30">
              <span className="font-head text-[30px] text-lime">줍파민</span>
            </TourBack>
          )}
        </header>

        {/* ① 레이드 맵 */}
        <section className="glass absolute top-[124px] left-[56px] h-[796px] w-[1140px] overflow-hidden rounded-[28px]">
          <div className="flex items-end gap-5 px-9 pt-7">
            <div>
              <p className="text-[22px] font-bold text-on-dark2">남은 시간</p>
              <p
                className={`font-num mt-1 text-[112px] leading-[0.9] ${hurry ? "hurry text-coral" : "text-white"}`}
                data-testid="stage-clock"
              >
                {fmtClock(phase === "ended" ? 0 : left)}
              </p>
            </div>
            {alleys.length > 0 && (
              <div className="mb-2 ml-auto flex items-end gap-4" data-testid="stage-alleys" data-clean={cleanN} data-level={level}>
                <p className="text-right text-[16px] leading-tight font-bold text-on-dark3">골목 사진(연출)</p>
                <AlleyPhoto
                  level={level}
                  tag={false}
                  small
                  className={`h-[112px] w-[199px] rounded-[14px] ${level > 0 ? "ring-[3px] ring-lime" : "ring-1 ring-white/20"}`}
                  testId="stage-alley"
                />
              </div>
            )}
            <div className={`${alleys.length > 0 ? "" : "ml-auto "}mb-2 flex flex-col items-end gap-3`}>
              <span
                className="font-num inline-flex h-[64px] items-center rounded-[14px] border-[2.5px] border-lime px-6 text-[38px] text-lime"
                data-testid="stage-remaining"
              >
                <span className="font-sans mr-3 text-[26px] font-extrabold">정화 칸</span>
                {cleared.length}/{targets.length}
              </span>
            </div>
          </div>
          <div className="absolute top-[200px] right-[28px] bottom-[78px] left-[28px] overflow-hidden rounded-[20px] bg-ink2" data-testid="stage-map">
            {data && (
              <RiskMap
                data={data}
                area="kondae"
                hour={22}
                focusId={null}
                padding={MAP_PAD}
                onSelect={() => {}}
                onReady={() => setMapReady(true)}
                litIds={litIds}
                targetIds={targets}
                labels={labels}
                pulseId={last?.cell_id ?? null}
                pulseKey={last?.id ?? 0}
                pulseMove={false}
                dimRisk
                interactive={false}
                fitIds={targets}
              />
            )}
          </div>
          <div className="absolute right-9 bottom-6 left-9 flex items-center gap-7 text-[20px] font-bold text-on-dark2">
            <span className="flex items-center gap-2">
              <Hex className="fill-lime" /> 정화
            </span>
            <span className="flex items-center gap-2">
              <Hex className="fill-coral" /> 남은 칸
            </span>
            <span className="flex items-center gap-2">
              <Hex className="fill-coral-d/60" /> 쓰레기 많은 곳
            </span>
            <span className="ml-auto text-[16px] text-on-dark3">출처 서울 열린데이터광장 · 지도 © OpenStreetMap</span>
          </div>
        </section>

        {/* ② 실시간 순위 */}
        <section className="glass absolute top-[124px] left-[1228px] h-[478px] w-[636px] rounded-[28px] px-7 py-6" data-testid="stage-board">
          <div className="flex items-center gap-3">
            <span className="h-3 w-3 rounded-full bg-coral" />
            <b className="font-head text-[30px] text-white">실시간 순위</b>
            <span className="ml-auto flex gap-4 pr-5 text-[18px] font-bold text-on-dark2">
              <span className="w-[88px] text-right">정화 칸</span>
              <span className="w-[96px] text-right">점수</span>
            </span>
          </div>
          <ol className="mt-4 flex flex-col gap-1.5">
            {board.length === 0 && (
              <li className="rounded-[14px] border border-dashed border-white/20 px-5 py-8 text-center text-[22px] text-on-dark2">
                첫 칸의 주인공은 누구?
              </li>
            )}
            {board.slice(0, 6).map((b, i) => (
              <BoardLine key={b.crew_id} b={b} rank={i + 1} />
            ))}
          </ol>
        </section>

        {/* ③ 최근 줍기 */}
        <section className="glass absolute top-[622px] left-[1228px] h-[298px] w-[380px] rounded-[24px] px-6 py-5" data-testid="stage-feed">
          <b className="font-head text-[24px] text-white">최근 줍기</b>
          <ul className="mt-2 flex flex-col gap-1">
            {events.length === 0 && (
              <li className="mt-2 rounded-[14px] border border-dashed border-white/20 px-4 py-8 text-center text-[22px] text-on-dark2">QR 찍고 첫 칸 차지!</li>
            )}
            {events.slice(0, 4).map((e) => {
              const it = CATALOG_BY_ID[e.item] ?? CATALOG_BY_ID.other;
              const kb = KKAEBI[e.item];
              return (
                <li key={e.id} className="feed-in flex items-center gap-3" data-event-id={e.id} data-evolved={e.evolved ? "1" : "0"}>
                  <span className={`grid h-11 w-11 flex-none place-items-center rounded-[10px] ${e.evolved ? "bg-lime/30 ring-2 ring-lime" : "bg-white/[0.07]"}`}>
                    {kb ? (
                      <Kkaebi id={e.item} evolved={!!e.evolved} className={`h-11 w-11 ${e.evolved ? "evo-flash" : ""}`} testId="stage-feed-kkaebi" />
                    ) : (
                      <ItemIcon name={it.icon} className="h-6 w-6 text-lime" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1 leading-tight">
                    <p className="truncate text-[18px] font-extrabold text-white">{e.crew_name ?? "참여자"}</p>
                    <p className="truncate text-[18px] text-on-dark2">
                      {kb ? (e.evolved ? <b className="text-lime">{kb.evo} 진화!</b> : `${kb.name} 정화`) : it.name} · {e.road ?? "골목"}
                    </p>
                  </div>
                  <div className="flex flex-none flex-col items-end leading-tight">
                    <b className={e.points ? "font-num text-[24px] text-lime" : "text-[15px] text-on-dark3"}>{e.points ? `+${e.points}` : "기록"}</b>
                    <span className="text-[16px] font-bold text-on-dark3" data-testid="stage-feed-ago">
                      {ago(now - Date.parse(e.created_at))}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {/* ④ 입장 QR */}
        <section className="absolute top-[622px] left-[1628px] flex h-[298px] w-[236px] flex-col items-center justify-center rounded-[24px] bg-white px-4 text-center" data-testid="stage-qr">
          {qr ? (
            <div className="h-[184px] w-[184px] [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
          ) : (
            <QrCode className="h-[150px] w-[150px] text-ink" />
          )}
          <p className="mt-2 text-[19px] leading-tight font-extrabold text-ink">QR 찍고 바로 참여</p>
          <p className="text-[17px] font-bold text-muted">설치 없이 바로!</p>
        </section>

        {/* 결론 띠 */}
        <footer className="absolute right-[56px] bottom-[36px] left-[56px] flex h-[88px] items-stretch overflow-hidden rounded-[6px]">
          <div className="font-head grid w-[170px] place-items-center bg-lime text-[30px] text-ink">레이드</div>
          <div className="flex flex-1 items-center gap-6 bg-ink2 px-8">
            <span className="font-num text-[58px] leading-none text-lime" data-testid="stage-total">
              {totalPickups}
              <small className="font-sans ml-1 text-[24px] font-extrabold">개</small>
            </span>
            <span className="text-[26px] font-extrabold text-white">줍고, 찍고, 수거함에 쏙! 치운 칸이 반딧불처럼 켜져요</span>
            <span className="ml-auto text-[22px] text-on-dark3">참여 {board.length}명</span>
          </div>
        </footer>

        {/* '정화 완료!' 연출 */}
        {showClear && last && (
          <div
            key={last.id}
            className={`${clearIsAlley ? "clear-show top-[590px]" : "clear-pop top-[520px]"} pointer-events-none absolute left-[626px] z-30 flex flex-col items-center text-center`}
            data-testid="stage-clear"
            data-event={last.id}
          >
            {clearIsAlley && (
              <>
                {/* 뒤 지도를 어둡게 눌러 사진과 글자가 또렷하게 */}
                <div
                  aria-hidden
                  className="absolute -inset-x-40 -inset-y-24 -z-10"
                  style={{ background: "radial-gradient(closest-side, rgba(15,21,34,0.92), rgba(15,21,34,0.6) 60%, rgba(15,21,34,0))" }}
                />
                <AlleyPhoto
                  level={alleyLevel(afterN, alleys.length)}
                  from={alleyLevel(afterN - 1, alleys.length)}
                  delay={500}
                  className="h-[324px] w-[576px] rounded-[22px] border-[3px] border-lime shadow-[0_24px_70px_rgba(4,7,14,0.75)]"
                  testId="stage-clear-photo"
                />
              </>
            )}
            <p
              className={`font-head relative leading-none whitespace-nowrap text-lime drop-shadow-[0_8px_0_#0F1522] ${clearIsAlley ? "-mt-[48px] text-[112px]" : "text-[150px]"}`}
            >
              정화 완료!
            </p>
            <p className="mt-4 inline-flex items-center gap-3 rounded-full bg-ink px-7 py-3 text-[32px] font-extrabold whitespace-nowrap text-white shadow-[0_10px_30px_rgba(4,7,14,0.6)]">
              {KKAEBI[last.item] ? <Kkaebi id={last.item} evolved={!!last.evolved} className="-my-3 h-14 w-14" /> : <Flag className="h-8 w-8 text-lime" />}{" "}
              {last.crew_name ?? "참여자"} · {last.road ?? "골목"} 차지
            </p>
          </div>
        )}

        {/* 시작 전 */}
        {phase === "ready" && raid && (
          <div className="absolute inset-0 z-20 grid place-items-center bg-ink/70" data-testid="stage-wait">
            <div className="text-center">
              <p className="font-head text-[96px] leading-none text-white">곧 시작해요</p>
              <p className="mt-5 text-[34px] font-bold text-on-dark2">
                {raid.minutes ?? 5}분 안에 골목 {targets.length}칸을 먼저 치우는 사람이 이겨요!
              </p>
            </div>
          </div>
        )}

        {/* 종료 후 최종 순위 */}
        {phase === "ended" && raid && <Final board={board} cleared={cleared.length} target={targets.length} pickups={totalPickups} alleys={alleys} level={level} />}
      </div>
      {roomy && <TourBack fixed />}
    </div>
  );
}

function Hex({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 21" className={`h-6 w-6 ${className}`} aria-hidden>
      <path d="M6 0h12l6 10.5L18 21H6L0 10.5z" />
    </svg>
  );
}

function BoardLine({ b, rank }: { b: BoardRow; rank: number }) {
  const top = rank === 1;
  return (
    <li
      className={`flex h-[58px] items-center gap-4 rounded-[12px] px-5 text-[26px] ${top ? "bg-lime font-extrabold text-ink" : "text-white"}`}
      data-testid="stage-row"
      data-crew={b.name}
    >
      <span className={`font-num w-8 text-center ${top ? "" : "text-on-dark2"}`}>{rank}</span>
      <span className="min-w-0 flex-1 truncate font-bold">{b.name}</span>
      <span className={`font-num w-[88px] text-right ${top ? "" : "text-on-dark2"}`}>
        {b.cells}
        <small className="font-sans text-[16px]">칸</small>
      </span>
      <span className="font-num w-[96px] text-right">{b.points.toLocaleString()}</span>
    </li>
  );
}

type AlleyTile = { bin: string; road: string; clean: boolean };
type FinalProps = { board: BoardRow[]; cleared: number; target: number; pickups: number; alleys: AlleyTile[]; level: number };

function Final({ board, cleared, target, pickups, alleys, level }: FinalProps) {
  const cleanN = alleys.filter((a) => a.clean).length;
  const podium = [board[1], board[0], board[2]];
  const height = alleys.length ? [200, 260, 160] : [250, 330, 200];
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-ink/85 backdrop-blur-sm" data-testid="stage-final">
      <p className="flex items-center gap-4 text-[30px] font-bold text-on-dark2">
        <Trophy className="h-9 w-9 text-lime" /> 레이드 종료 · 최종 순위
      </p>
      <h2 className={`font-head mt-3 leading-none text-lime drop-shadow-[0_8px_0_#0F1522] ${alleys.length ? "text-[96px]" : "text-[110px]"}`}>
        {board[0] ? `${board[0].name} 우승!` : "레이드 종료"}
      </h2>
      <div className={`${alleys.length ? "mt-9" : "mt-12"} flex items-end gap-6`}>
        {podium.map((b, i) =>
          b ? (
            <div key={b.crew_id} className="flex w-[360px] flex-col items-center" data-testid="final-crew" data-rank={i === 1 ? 1 : i === 0 ? 2 : 3}>
              <p className="max-w-full truncate px-2 text-[32px] font-extrabold text-white">{b.name}</p>
              <p className="font-num mt-1 text-[30px] text-on-dark2">
                {b.points.toLocaleString()}
                <small className="font-sans text-[18px]">점</small> · {b.cells}
                <small className="font-sans text-[18px]">칸</small>
              </p>
              <div
                className={`mt-4 grid w-full place-items-center rounded-t-[18px] ${i === 1 ? "bg-lime text-ink" : "bg-ink3 text-white"}`}
                style={{ height: height[i] }}
              >
                <span className="font-num text-[110px] leading-none">{i === 1 ? 1 : i === 0 ? 2 : 3}</span>
              </div>
            </div>
          ) : (
            <div key={i} className="w-[360px]" />
          ),
        )}
      </div>
      <p className={`${alleys.length ? "mt-8" : "mt-10"} text-[28px] font-bold text-white`}>
        정화 칸 <b className="font-num text-lime">{cleared}</b>/{target} · 줍기 <b className="font-num text-lime">{pickups}</b>개 · 참여{" "}
        <b className="font-num text-lime">{board.length}</b>명
      </p>
      {alleys.length > 0 && (
        // 흑백·쓰레기 가득(0)에서 이번 레이드가 되살린 단계까지 한 단계씩
        <div className="mt-7 flex items-center gap-8" data-testid="final-alleys" data-clean={cleanN} data-level={level}>
          <AlleyPhoto
            level={level}
            from={0}
            delay={1000}
            step={1300}
            small
            className={`h-[189px] w-[336px] rounded-[18px] ${level > 0 ? "border-[3px] border-lime" : "border border-white/20"}`}
            testId="final-alley"
          />
          <div className="text-left">
            <p className="text-[22px] font-bold text-on-dark2">건대맛의거리 골목</p>
            <p className="font-head mt-1 text-[60px] leading-none text-lime">
              {cleanN}/{alleys.length} 정화
            </p>
            <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1">
              {alleys.map((a) => (
                <li key={a.bin} className={`flex items-center gap-1.5 text-[19px] font-bold ${a.clean ? "text-lime" : "text-on-dark3"}`}>
                  {a.clean ? <Check className="h-5 w-5" /> : <span className="grid h-5 w-5 place-items-center">·</span>}
                  {a.road}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
