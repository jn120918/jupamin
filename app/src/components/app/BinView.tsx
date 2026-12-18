"use client";
// 수거함 QR(앱 안 'QR 찍기' ScanView, 또는 휴대폰 기본 카메라) → /bin/[id]?t=서명 → 서버 인증 → 수집 완료 · 칸 밝힘
// 최근 2시간 대기 줍기를 한꺼번에 인증 — 품목마다 점수, 도감 새 칸이면 '새 도감!', 계열을 다 모으면 세트 완성 띠
// 도깨비 대장을 톡 누르면(안 눌러도 2.2초 뒤 저절로) '뚝딱!' — 흑백 줍깨비가 컬러로 정화되고, 같은 품목 EVOLVE_AT 번째면 번쩍이며 진화(+EVO_BONUS)
// 어뷰징 대책: 보상 시간 밖 · 하룻밤 상한 · 다 치운 칸이면 점수만 0(기록·도감·정화는 그대로) — 이유를 바로 보여 준다(rules.ts)
// 지금 붐비면 인파 보너스(계열 점수 ×1.5·×2, 서울시 실시간 도시데이터) · 마지막은 손 씻기: 밤에 연 가장 가까운 공중화장실(OA-22586)
// /bin/try = 체험 수거함(QR 카드 없이, 행사 중에만 — 서버가 덜 치운 골목 수거함을 고름). ?t= 는 다시 열 때마다 새로 보내게 붙인 시각일 뿐
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Droplets, MapPinned, MoonStar, Navigation, QrCode, RotateCcw, Sparkles, Ticket, Users } from "lucide-react";
import AlleyPhoto from "@/components/app/AlleyPhoto";
import Hopae from "@/components/app/Hopae";
import ItemIcon from "@/components/app/ItemIcon";
import Kkaebi, { Guide } from "@/components/app/Kkaebi";
import InfoTip from "@/components/InfoTip";
import { EVO_BONUS, josa } from "@/lib/kkaebi";
import { LEVELS, alleyLevel, hasAlley, type AlleyState } from "@/lib/alleys";
import { SET_BONUS } from "@/lib/catalog";
import { audioOn, prefetchSfx, sfx, unlock, vib } from "@/lib/sfx";
import { GoldBurst, GoldSay, useGoldAfterBin } from "@/components/app/GoldPot";
import { pendingChanged } from "@/lib/pending";
import { api } from "@/lib/supabase/browser";
import { partnerOf, type Bounty } from "@/lib/bounty";
import type { Crowd } from "@/lib/live";
import type { RiskCollection } from "@/lib/risk";
import { EVENT_CELL, GATE_SHORT, GATE_TEXT, GATE_TITLE, NIGHT_CAP, type Gate } from "@/lib/rules";
import { OPEN_LABEL, TOILET_SOURCE, cellCenter, nearestToilet, walkUrl, type ToiletCollection, type ToiletFeature } from "@/lib/toilets";

type Got = {
  id: string;
  name: string;
  icon: string;
  points: number;
  bonus: number;
  crowdExtra?: number; // 인파 보너스로 더해진 몫
  newItem: boolean;
  setDone: string | null;
  gate?: Gate | null; // 점수를 못 받은 이유
  evolved?: boolean;
  kkaebi?: { name: string; evo: string } | null;
  bounty?: Bounty | null; // 본가 방 사례금(본가로 귀가)
};
type Ok = {
  items: Got[];
  sets: { id: string; name: string; size: number; scored: boolean }[];
  points: number;
  cellId: string;
  road: string;
  bin: { id: string; label: string };
  alleys: { scope: "raid" | "night"; list: AlleyState[] } | null;
  crowd?: Crowd;
  cell?: { n: number; target: number };
  trial?: boolean; // 체험 수거함으로 넣음
};
type Fail = { code: string; message: string; bin?: { label: string }; fresh?: boolean; stale?: boolean };

// 수거함 QR 을 새로 찍을 때마다 화면을 새로 만든다(앱 안 QR 찍기는 주소에 &n=시각을 붙임). Next 가 지난 수거함 화면을 남겨 두었다
// 되살려도(cacheComponents) 지난 결과를 보여 주거나 인증을 건너뛰지 않게. 같은 주소로 '뒤로' 돌아오면 그대로 둔다(다시 보내지 않음)
export default function BinView() {
  const { id } = useParams<{ id: string }>();
  const q = useSearchParams();
  return <BinScreen key={`${id}|${q.get("t") ?? ""}|${q.get("n") ?? ""}`} />;
}

function BinScreen() {
  const { id } = useParams<{ id: string }>();
  const t = useSearchParams().get("t");
  const [ok, setOk] = useState<Ok | null>(null);
  const [fail, setFail] = useState<Fail | null>(null);

  // 인증은 QR 을 연 그때 한 번만 — 다른 화면에 갔다가 '뒤로' 돌아와도 다시 보내지 않는다(Next 가 화면을 남겨 두고 effect 를 다시 돌림)
  const sent = useRef("");
  const verify = useCallback(
    (retry: boolean) =>
      api<Ok & Fail>(`/api/bins/${encodeURIComponent(id)}/verify`, { method: "POST", body: JSON.stringify(retry ? { t, retry } : { t }) }).then((r) => {
        if (r.ok) {
          setOk(r.data);
          setFail(null);
          pendingChanged(); // 다 넣었으니 탭 '수거함 QR' 숫자를 비움
        } else setFail({ code: r.data.code || String(r.status), message: r.data.message || "인증하지 못했어요", bin: r.data.bin, fresh: r.data.fresh, stale: r.data.stale });
      }),
    [id, t],
  );
  useEffect(() => {
    const key = `${id}|${t}`;
    if (sent.current === key) return;
    sent.current = key;
    void verify(false);
  }, [id, t, verify]);
  // '뚝딱!' — 누르면 바로(소리·진동), 안 누르면 저절로. QR 로 막 열린 화면은 브라우저가 소리를 막아 두어 누른 순간부터 난다
  const [bonk, setBonk] = useState(false);
  const hit = useRef(false);
  const hasKk = !!ok?.items.some((it) => it.kkaebi);
  useEffect(() => {
    if (!ok) return;
    const p = setTimeout(() => prefetchSfx("bin"), 300);
    const t = setTimeout(
      () => {
        if (hit.current) return;
        hit.current = true;
        if (hasKk && audioOn()) sfx.bonk();
        setBonk(true);
      },
      hasKk ? 2200 : 400,
    );
    return () => {
      clearTimeout(p);
      clearTimeout(t);
    };
  }, [ok, hasKk]);
  function hitBonk() {
    if (hit.current) return;
    hit.current = true;
    unlock("bin");
    sfx.bonk();
    vib([18, 50, 30]);
    setBonk(true);
  }
  const canRetry = !!fail && !["no_pending", "bad_qr", "unauthorized", "try_closed"].includes(fail.code);
  const gold = useGoldAfterBin(!!ok); // 금 나와라 뚝딱(이웃 기부 미션) — 말풍선 셋째 줄, 내 정화가 단계를 넘겼으면 덮개

  return (
    <main className="relative flex min-h-dvh flex-col justify-center overflow-hidden bg-ink px-5" data-testid="bin-page" data-state={ok ? "ok" : fail ? fail.code : "busy"}>
      <div aria-hidden className={`pointer-events-none absolute top-1/4 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full blur-3xl ${ok ? "bg-lime/30" : "bg-white/5"}`} />
      {!ok && !fail && <p className="relative text-center text-[16px] text-on-dark2">수거함 인증 중…</p>}

      {ok && (
        <section className="relative text-center" data-testid="bin-success">
          <p className="chip chip-od mx-auto">수거함 {ok.bin.id} · {ok.bin.label}</p>
          {ok.trial && (
            <p className="mx-auto mt-2 max-w-sm text-[13px] leading-snug text-on-dark2" data-testid="bin-trial">
              <b className="text-lime">체험 수거함</b>이라 QR 없이 넣었어요. 골목에선 수거함 QR을 찍어야 해요
            </p>
          )}
          <h1 className="font-head mt-4 text-[46px] leading-none text-lime drop-shadow-[0_4px_0_#0F1522]">
            {ok.items.length > 1 ? `${ok.items.length}개 수집 완료!` : "수집 완료!"}
          </h1>
          {ok.crowd && ok.crowd.mult > 1 && ok.items.some((it) => !it.gate) && (
            <p
              className="feed-in mx-auto mt-3 flex w-fit items-center gap-1.5 rounded-full bg-coral px-3.5 py-1.5 text-[14px] font-extrabold text-white"
              data-testid="bin-crowd"
              data-mult={ok.crowd.mult}
            >
              <Users className="h-4 w-4" /> 붐빌 때 치웠다! 점수 ×{ok.crowd.mult}
            </p>
          )}
          {ok.items.some((it) => it.kkaebi) && (
            <button
              type="button"
              onClick={hitBonk}
              className="mx-auto mt-4 flex w-full max-w-sm items-end justify-center gap-2"
              data-testid="bin-guide"
              data-bonk={bonk ? "1" : "0"}
            >
              <Guide key={bonk ? "hit" : "wait"} className={`${bonk ? "bonk" : "motion-safe:animate-bounce"} h-[92px] w-[70px] flex-none`} />
              <span
                key={bonk ? "say" : "ask"}
                className={`feed-in rounded-[14px] rounded-bl-[4px] px-3.5 py-2.5 text-left text-[15px] leading-snug font-extrabold text-ink ${bonk ? "bg-white" : "bg-lime"}`}
              >
                {bonk ? "깨끗해져라, 뚝딱!" : "나를 톡 눌러 봐!"}
                <span className="block text-[12.5px] font-bold text-ink/60">
                  줍깨비 {ok.items.filter((it) => it.kkaebi).length}마리 {bonk ? "정화" : "정화해 줄게"}
                </span>
                {bonk && gold.g && <GoldSay g={gold.g} />}
              </span>
            </button>
          )}
          {bonk && gold.g && gold.burst !== null && <GoldBurst g={gold.g} stage={gold.burst} mine onDone={gold.clearBurst} />}
          {ok.alleys && <Alleys ok={ok} />}
          <p className="mt-4 text-[17px] font-bold text-white" data-testid="bin-road">
            {ok.road} 칸이 반딧불처럼 켜졌어요
          </p>
          {ok.items
            .filter((it) => it.evolved && it.kkaebi)
            .map((it, i) => (
              <div
                key={`evo-${i}`}
                className="feed-in mx-auto mt-4 flex w-full max-w-sm items-center gap-2 rounded-[14px] border-2 border-lime bg-ink2 px-4 py-3 text-left text-white"
                style={{ animationDelay: "2.6s" }}
                data-testid="bin-evo"
                data-item={it.id}
              >
                <Sparkles className="h-5 w-5 flex-none text-lime" />
                <span className="text-[15.5px] font-extrabold">
                  {josa(it.kkaebi!.name, "이")} {josa(it.kkaebi!.evo, "로")} 진화!
                </span>
                {!it.gate && <b className="font-num ml-auto text-[20px] text-lime">+{EVO_BONUS}P</b>}
              </div>
            ))}
          {ok.sets.map((st) => (
            <div
              key={st.id}
              className="feed-in mx-auto mt-4 flex w-full max-w-sm items-center gap-2 rounded-[14px] bg-lime px-4 py-3 text-left text-ink"
              style={{ animationDelay: "1.2s" }}
              data-testid="bin-set"
              data-set={st.id}
            >
              <Sparkles className="h-5 w-5 flex-none" />
              <span className="text-[16px] font-extrabold">{st.name} 세트 완성!</span>
              <span className="text-[13px] font-bold opacity-70">{st.size}종 다 모음</span>
              {st.scored && <b className="font-num ml-auto text-[20px]">+{SET_BONUS}P</b>}
            </div>
          ))}
          <div className="glass mx-auto mt-5 w-full max-w-sm rounded-[18px] p-4 text-left" data-testid="bin-items" data-count={ok.items.length}>
            <ul className="flex flex-col gap-3">
              {ok.items.map((it, i) => (
                <BinItem key={i} it={it} i={i} single={ok.items.length === 1} go={bonk} />
              ))}
            </ul>
            {ok.items.length > 1 && (
              <p className="mt-3 flex items-center border-t border-white/10 pt-3 text-[14px] font-bold text-on-dark2">
                합계
                <span className="font-num ml-auto text-[26px] text-lime" data-testid="bin-points">
                  +{ok.points}
                  <small className="text-[14px]">P</small>
                </span>
              </p>
            )}
          </div>
          <Homecoming items={ok.items} go={bonk} />
          <Gates ok={ok} />
          <Wash cellId={ok.cellId} />
          <Link
            href={`/map?lit=${encodeURIComponent(ok.cellId)}`}
            className="mx-auto mt-5 flex h-[52px] w-full max-w-sm items-center justify-center gap-2 rounded-[12px] bg-lime text-[17px] font-extrabold text-ink"
            data-testid="bin-to-map"
          >
            <MapPinned className="h-5 w-5" /> 반딧불 맵에서 보기
          </Link>
          <Link href="/wallet" className="mx-auto mt-3 flex h-12 w-full max-w-sm items-center justify-center gap-2 rounded-[12px] border-[1.5px] border-lime text-[15.5px] font-extrabold text-lime" data-testid="bin-to-wallet">
            <Ticket className="h-5 w-5" /> 모은 포인트로 골목 쿠폰 받기
          </Link>
          <Link href="/capture" className="mx-auto mt-3 flex h-12 w-full max-w-sm items-center justify-center rounded-[12px] border border-white/25 text-[15px] font-bold text-on-dark">
            또 줍기
          </Link>
        </section>
      )}

      {fail && (
        <section className="relative" data-testid={fail.code === "no_pending" ? "bin-no-pending" : "bin-error"}>
          <div className="rounded-[18px] border-[1.5px] border-coral bg-coral/15 p-5">
            <p className="font-head text-[22px] text-white">{fail.code === "no_pending" ? "인증할 줍기가 없어요" : "인증하지 못했어요"}</p>
            <p className="mt-2 text-[15px] leading-relaxed text-on-dark">{fail.code === "no_pending" ? "먼저 쓰레기를 찍어 주세요." : fail.message}</p>
            {fail.bin && <p className="mt-2 text-[13px] text-on-dark2">수거함: {fail.bin.label}</p>}
            {fail.code === "no_pending" && id !== "try" && (fail.fresh || fail.stale) && (
              <p className="mt-3 border-t border-white/15 pt-3 text-[13.5px] leading-relaxed text-on-dark2" data-testid="bin-help" data-why={fail.fresh ? "fresh" : "stale"}>
                {fail.fresh ? (
                  <>
                    <b className="block text-[14.5px] text-white">방금 찍었는데 이 화면이 나왔나요?</b>
                    줍파민을 처음 연 앱(카카오톡, 네이버 등)과 지금 이 브라우저가 달라서 그래요. 줍기를 찍은 그 화면으로 돌아가 <b className="text-white">&apos;QR 찍기&apos;</b>를 누르면 바로 돼요. 여기서 새로 하려면 아래 단추를 누르세요.
                  </>
                ) : (
                  <>
                    <b className="block text-[14.5px] text-white">찍은 지 2시간이 지난 줍기예요</b>
                    오래된 줍기는 인증되지 않아요. 한 번 더 찍고 바로 넣어 주세요.
                  </>
                )}
              </p>
            )}
          </div>
          {canRetry ? (
            <button
              onClick={() => {
                setFail(null);
                void verify(true);
              }}
              className="mt-5 flex h-[52px] w-full items-center justify-center gap-2 rounded-[12px] bg-lime text-[17px] font-extrabold text-ink"
              data-testid="bin-retry"
            >
              <RotateCcw className="h-5 w-5" /> 다시 시도
            </button>
          ) : fail.code === "try_closed" ? (
            <Link href="/scan" className="mt-5 flex h-[52px] items-center justify-center gap-2 rounded-[12px] bg-lime text-[17px] font-extrabold text-ink" data-testid="bin-to-scan">
              <QrCode className="h-5 w-5" /> 수거함 QR 찍기 →
            </Link>
          ) : (
            <Link
              href={fail.fresh ? "/join?next=/capture" : "/capture"}
              className="mt-5 flex h-[52px] items-center justify-center gap-2 rounded-[12px] bg-lime text-[17px] font-extrabold text-ink"
              data-testid="bin-to-capture"
            >
              <Camera className="h-5 w-5" /> {fail.fresh ? "여기서 시작하기 →" : "줍기 촬영 →"}
            </Link>
          )}
        </section>
      )}
    </main>
  );
}

/** 수거한 한 건: 흑백 줍깨비 → 컬러(정화) → (진화면) 번쩍이며 진화 모습 */
function BinItem({ it, i, single, go }: { it: Got; i: number; single: boolean; go: boolean }) {
  const [phase, setPhase] = useState(0); // 0 흑백 · 1 정화 · 2 진화
  const rang = useRef(0); // 소리는 단계마다 한 번(다른 화면에 갔다 와도 다시 안 남)
  const kk = !!it.kkaebi;
  useEffect(() => {
    if (!go) return;
    const ring = (n: number) => {
      setPhase((p) => Math.max(p, n));
      if (rang.current >= n) return;
      rang.current = n;
      if (!kk || !audioOn()) return;
      if (n === 2) sfx.evolve();
      else sfx.purify(i);
    };
    const t1 = setTimeout(() => ring(1), 450 + i * 350);
    const t2 = it.evolved ? setTimeout(() => ring(2), 1850 + i * 350) : undefined;
    return () => {
      clearTimeout(t1);
      if (t2) clearTimeout(t2);
    };
  }, [go, it.evolved, kk, i]);
  const kb = it.kkaebi;
  return (
    <li
      className="flex items-center gap-3"
      data-testid="bin-item"
      data-item={it.id}
      data-new={it.newItem ? "1" : "0"}
      data-evolved={it.evolved ? "1" : "0"}
      data-gate={it.gate ?? ""}
      data-phase={phase}
    >
      <span className={`relative grid h-14 w-14 flex-none place-items-center rounded-[12px] ${it.newItem ? "bg-lime/20 ring-2 ring-lime" : "bg-white/[0.06]"}`}>
        {kb ? (
          <Kkaebi
            key={phase === 2 ? "evo" : "base"}
            id={it.id}
            evolved={phase === 2}
            look={phase ? "pure" : "lost"}
            className={`h-14 w-14 ${phase === 2 ? "evo-flash" : ""}`}
            testId="bin-kkaebi"
          />
        ) : (
          <ItemIcon name={it.icon} className="h-7 w-7 text-lime" />
        )}
        {it.bounty && <Hopae label={it.bounty.house} size="sm" glow={phase > 0} className="-right-[7px] -bottom-[6px]" testId="bin-hopae" />}
      </span>
      <div className="min-w-0">
        <p className="truncate text-[13px] text-on-dark2">
          {it.bounty && phase ? (
            <b className="text-[#f2c14e]">{it.bounty.house} 본가로 귀가!</b>
          ) : it.newItem ? (
            <b className="text-lime">새 도감!</b>
          ) : phase ? (
            "정화 완료"
          ) : (
            "도감 등록"
          )}
          {kb ? ` · ${it.name}` : ""}
        </p>
        <p className="font-head truncate text-[20px] text-white">{kb ? (phase === 2 ? kb.evo : kb.name) : it.name}</p>
      </div>
      <span className={`font-num ml-auto flex-none text-right text-[24px] leading-none ${it.gate ? "text-on-dark3" : "text-lime"}`} data-testid={single ? "bin-points" : undefined}>
        +{it.points + (it.bounty?.points ?? 0)}
        <small className="text-[13px]">P</small>
        {it.gate && <span className="mt-1 block font-sans text-[11.5px] font-bold text-on-dark2">{GATE_SHORT[it.gate]}</span>}
        {it.bonus > 0 && <span className="mt-1 block font-sans text-[11.5px] font-bold text-on-dark2">보너스 +{it.bonus}</span>}
        {it.bounty && (
          <span className="mt-1 block font-sans text-[11.5px] font-bold text-[#f2c14e]" data-testid="bin-bounty">
            사례금 +{it.bounty.points}
          </span>
        )}
        {!!it.crowdExtra && (
          <span className="mt-1 block font-sans text-[11.5px] font-bold text-coral" data-testid="bin-crowd-extra">
            인파 +{it.crowdExtra}
          </span>
        )}
      </span>
    </li>
  );
}

/** 본가로 귀가: 본가가 사례금을 건 깨비를 돌려보냄 — 본가(로고)마다 몇 마리, 사례금 합계. 이 순간 사례금이 본가 궤짝(후원 예산)에서 나간다(체험 수거함은 빼지 않음, docs/22) */
function Homecoming({ items, go }: { items: Got[]; go: boolean }) {
  const homes = new Map<string, { house: string; partnerId: string; n: number; pts: number }>();
  for (const it of items) {
    if (!it.bounty) continue;
    const h = homes.get(it.bounty.partnerId) ?? { house: it.bounty.house, partnerId: it.bounty.partnerId, n: 0, pts: 0 };
    h.n += 1;
    h.pts += it.bounty.points;
    homes.set(it.bounty.partnerId, h);
  }
  if (!homes.size) return null;
  const list = [...homes.values()];
  const n = list.reduce((s, h) => s + h.n, 0);
  const pts = list.reduce((s, h) => s + h.pts, 0);
  return (
    <div
      className={`mx-auto mt-4 w-full max-w-sm rounded-[18px] border-[1.5px] border-[#f2c14e]/55 bg-[linear-gradient(135deg,#3a2f17,#2a2416)] px-4 py-3 text-left ${go ? "feed-in" : "opacity-0"}`}
      style={{ animationDelay: "1.6s" }}
      data-testid="bin-homecoming"
      data-count={n}
    >
      <p className="flex items-center text-[15.5px] font-extrabold text-[#f2c14e]">
        {n === 1 ? "본가에서 사례금이 왔어요!" : `${n}마리가 본가로 돌아갔어요!`}
        <b className="font-num ml-auto text-[22px]">+{pts}P</b>
      </p>
      <p className="mt-1 text-[12.5px] leading-snug text-on-dark2">길 잃은 깨비를 데려다줘서 고맙대요</p>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {list.map((h) => {
          const logo = partnerOf(h.partnerId)?.logo;
          return (
            <li key={h.partnerId} className="flex h-8 items-center gap-1.5 rounded-[9px] bg-[#fffdf7] px-2 text-[12px] font-extrabold text-ink" data-testid="bin-home" data-partner={h.partnerId}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {logo ? <img src={logo.src} alt={h.house} className="h-4 w-auto max-w-[64px] object-contain" /> : h.house}
              <span className="text-ink/60">{h.n}마리</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** 점수를 못 받은 이유 + 이 칸 오늘 밤 몫 */
function Gates({ ok }: { ok: Ok }) {
  const kinds = [...new Set(ok.items.map((it) => it.gate).filter((g): g is Gate => !!g))];
  const cell = ok.cell;
  return (
    <div className="mx-auto mt-4 flex w-full max-w-sm flex-col gap-2 text-left">
      {kinds.map((g) => (
        <div key={g} className="feed-in flex gap-2.5 rounded-[14px] border border-white/20 bg-white/[0.07] px-4 py-3" data-testid="bin-gate" data-gate={g}>
          <MoonStar className="mt-0.5 h-5 w-5 flex-none text-lime" />
          <p className="text-[13.5px] leading-snug text-on-dark2">
            <b className="block text-[15px] text-white">{GATE_TITLE[g]}</b>
            {GATE_TEXT[g]}
          </p>
        </div>
      ))}
      {cell && cell.target < EVENT_CELL && !kinds.includes("off_hours") && (
        <div className="rounded-[14px] bg-white/[0.05] px-4 py-2.5" data-testid="bin-cell" data-n={cell.n} data-target={cell.target}>
          <p className="flex items-center gap-1 text-[12.5px] font-bold text-on-dark2">
            이 칸 오늘 밤
            <InfoTip label="칸 몫 안내" title="칸 몫" test="bin-cell-info">
              칸마다 하룻밤 점수를 주는 개수가 있어요. 술집과 편의점이 많아 지저분한 칸일수록 커요. 다 치우면 다른 골목에 넣어야 점수를 줘요. 한 사람은 하룻밤 {NIGHT_CAP}개까지예요.
            </InfoTip>
            <span className="ml-auto">
              <b className="font-num text-[16px] text-white">{Math.min(cell.n, cell.target)}</b>/{cell.target}개
            </span>
          </p>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/12">
            <div className="h-full rounded-full bg-lime" style={{ width: `${Math.min(100, (cell.n / cell.target) * 100)}%` }} />
          </div>
        </div>
      )}
    </div>
  );
}

/** 손 씻는 곳: 수거함 칸에서 밤에 연(24시간·자정 넘어) 가장 가까운 공중화장실 — 줍기 → 버리기 → 손 씻기로 한 판 마무리 */
function Wash({ cellId }: { cellId: string }) {
  const [near, setNear] = useState<{ f: ToiletFeature; dist: number } | null>(null);
  useEffect(() => {
    let alive = true;
    Promise.all([
      fetch("/data/risk.geojson").then((r) => r.json() as Promise<RiskCollection>),
      fetch("/data/toilets.geojson").then((r) => r.json() as Promise<ToiletCollection>),
    ])
      .then(([risk, toilets]) => {
        const cell = risk.features.find((f) => f.properties.id === cellId);
        if (alive && cell) setNear(nearestToilet(cellCenter(cell), toilets.features));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [cellId]);
  if (!near) return null;
  const p = near.f.properties;
  return (
    <div className="feed-in mx-auto mt-4 w-full max-w-sm text-left" style={{ animationDelay: "1.8s" }} data-testid="bin-wash" data-dist={near.dist}>
      <div className="flex items-end gap-2">
        <Guide className="h-[64px] w-[48px] flex-none" />
        <p className="rounded-[14px] rounded-bl-[4px] bg-white px-3.5 py-2 text-[14.5px] leading-snug font-extrabold text-ink">
          줍깨비 만진 손은 씻고 가!
          <span className="block text-[12px] font-bold text-ink/60">밤에도 열린 가장 가까운 화장실</span>
        </p>
      </div>
      <div className="glass mt-2 flex items-center gap-3 rounded-[16px] px-4 py-3">
        <Droplets className="h-6 w-6 flex-none text-on-dark" />
        <div className="min-w-0">
          <p className="flex items-center gap-1 text-[15.5px] font-extrabold text-white">
            <span className="truncate">{p.name}</span>
            <InfoTip label="화장실 정보 출처" test="wash-info">
              개방 시간은 현장 사정에 따라 다를 수 있어요.
              <span className="mt-1.5 block text-[11.5px] text-on-dark3">출처: {TOILET_SOURCE}</span>
            </InfoTip>
          </p>
          <p className="truncate text-[12.5px] text-on-dark2">
            수거함에서 <b className="font-num text-[14px] text-white">{near.dist}m</b> · {p.until ? `${p.until}까지` : OPEN_LABEL[p.open]} · {p.kind}
          </p>
        </div>
        <a
          href={walkUrl(near.f)}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto flex h-11 flex-none items-center gap-1 rounded-[11px] border border-white/25 px-3 text-[13.5px] font-bold text-on-dark"
          data-testid="bin-wash-go"
        >
          <Navigation className="h-4 w-4" /> 길찾기
        </a>
      </div>
    </div>
  );
}

/** 건대맛의거리 골목 사진 한 장 — 골목을 처음 치웠으면 한 단계 밝아지고 쓰레기가 준다 + 골목 4곳 정화 현황 */
function Alleys({ ok }: { ok: Ok }) {
  const { scope, list } = ok.alleys!;
  const all = list.filter((a) => hasAlley(a.bin));
  const mine = all.find((a) => a.bin === ok.bin.id);
  if (!mine) return null;
  const fresh = mine.count <= ok.items.length; // 이 골목 기록이 전부 이번 인증분 = 방금 처음 정화했다(한 번에 여러 개 인증해도)
  const cleanN = all.filter((a) => a.count > 0).length;
  const level = alleyLevel(cleanN, all.length);
  const prev = fresh ? alleyLevel(cleanN - 1, all.length) : level;
  const when = scope === "raid" ? "이번 레이드" : "오늘 밤";
  return (
    <div className="mx-auto mt-4 w-full max-w-sm" data-testid="bin-alley" data-fresh={fresh ? "1" : "0"} data-clean={cleanN} data-level={level}>
      <div className="relative">
        <AlleyPhoto
          level={level}
          from={prev !== level ? prev : undefined}
          delay={600}
          className="aspect-video w-full rounded-[18px] border border-white/15"
          testId="bin-alley-photo"
        />
        <span className="feed-in chip chip-lime absolute top-2.5 left-2.5 h-7 text-[13px]" style={{ animationDelay: fresh ? "2s" : "0s" }}>
          {fresh ? (level >= LEVELS ? "골목 정화 완료!" : "골목이 한결 깨끗해졌어요!") : `이미 치운 골목 · ${when} ${mine.count}번째 줍기`}
        </span>
      </div>
      {/* 골목 4곳: 치운 곳은 연두 */}
      <div className="mt-2.5 flex gap-1.5">
        {all.map((a) => (
          <div key={a.bin} className="min-w-0 flex-1" data-testid="bin-alley-road" data-bin={a.bin} data-clean={a.count > 0 ? "1" : "0"}>
            <div className={`h-1.5 rounded-full ${a.count > 0 ? "bg-lime" : "bg-white/15"} ${a.bin === mine.bin ? "ring-2 ring-lime/40" : ""}`} />
            <p className={`mt-1 truncate text-[11px] font-bold ${a.count > 0 ? "text-lime" : "text-on-dark3"}`}>{a.road}</p>
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-left text-[13px] text-on-dark2">
        {when} 골목 <b className="font-num text-[15px] text-lime">{cleanN}</b>/{all.length} 정화! 다 치우면 골목이 환해져요
      </p>
    </div>
  );
}
