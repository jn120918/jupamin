"use client";
// 골목 수배서 — 반딧불 맵에서 칸을 누르고 '수배서 펼치기'를 누르면 아래에서 올라오는 한지 방(榜).
// 이야기: 골목 상인들이 "우리 골목 손님 쫓는 깨비를 잡아 주시오!" 하고 방을 붙였다 → 출동 → 호리병으로 잡기 → 수거함에 봉인 → 정화 도장.
// 점수 규칙은 새로 만들지 않는다. 화면의 숫자는 모두 이미 있는 자료와 규칙이다:
//   도깨비불·소굴 서열 = 위험 지수(risk.geojson) · 현상금 = 품목 점수(10·20)와 지금 인파 배수 · 수거함 몫 = 칸 몫(rules.ts)
//   봉인 터 = 가장 가까운 시연 수거함 · 가게 = 그 수거함 골목의 시연 가게(lib/shops.ts) · 대장 깨비 = 그 칸에서 가장 많이 잡힌 깨비(cell_items)
// 줍기는 넣은 수거함의 칸에 기록되므로, 수거함이 없는 칸의 깨비는 늘 '정체불명'이고 '여기서 잡아 어느 수거함에 넣으면 어느 칸이 켜지는지'를 알려 준다.
// 소굴 서열은 아직 안 치운 소굴끼리만 센다(densOf) — 맵 퀘스트의 '제일 지저분한 골목'이 여기서도 1위. 켜진 칸은 서열 대신 정화 기록, 도깨비불은 다 꺼짐.
// 출동 · 쿠폰 단추는 창 아래에 늘 붙어 있다(Sheet footer) — 수배서가 길어도 내리지 않고 누른다.
// 본가에서 붙인 방(docs/22): 상인 방 아래에, 깨비의 본가(브랜드)가 "길 잃은 우리 집 깨비를 데려와 주시오" 하고 사례금을 건 방(/api/bounty)
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Flame, House, Store, Swords } from "lucide-react";
import InfoTip from "@/components/InfoTip";
import Hopae from "@/components/app/Hopae";
import Sheet from "@/components/app/Sheet";
import { loadCampaigns, partnerOf, type BountyCampaign } from "@/lib/bounty";
import { KKAEBI, kkaebiSrc } from "@/lib/kkaebi";
import { loadCellItems, type CellItem, type LitCell } from "@/lib/me";
import { AREAS, type RiskFeature } from "@/lib/risk";
import { CELL_MAX, CELL_MIN, CELL_PER_RISK, NIGHT_CAP, REWARD_FROM, REWARD_TO, hhOf, type Rewards } from "@/lib/rules";
import { SHOPS, nearestBin, shopThumb, walkMinAt } from "@/lib/shops";
import { FOOD_AT, SRC } from "@/lib/sources";
import { cellCenter } from "@/lib/toilets";

/** 하루 중 때: 새벽 · 오전 · 오후 · 저녁 · 밤 */
const partOf = (h: number) => (h < 6 ? "새벽" : h < 12 ? "오전" : h < 18 ? "오후" : h < 21 ? "저녁" : "밤");
/** 서울 시각으로 날짜·시·분 */
function kst(d: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return { day: `${p.year}-${p.month}-${p.day}`, mo: Number(p.month), d: Number(p.day), h: Number(p.hour) % 24, mi: String(p.minute).padStart(2, "0") };
}
/** 칸을 마지막으로 치운 때: 오늘이면 '오늘 밤 11:41', 아니면 '12.12. 밤 11:41' */
function whenWord(iso: string) {
  const a = kst(new Date(iso));
  const t = `${partOf(a.h)} ${a.h % 12 || 12}:${a.mi}`;
  return a.day === kst(new Date()).day ? `오늘 ${t}` : `${a.mo}.${a.d}. ${t}`;
}

/** 도깨비불 개수(0~5): 그 시각 지저분함(0~1, 지도 색과 같은 값) */
export const flamesOf = (v: number) => (v >= 0.8 ? 5 : v >= 0.6 ? 4 : v >= 0.4 ? 3 : v >= 0.2 ? 2 : v > 0 ? 1 : 0);

export function Flames({ n, on = "text-coral", off = "text-white/20", size = 16 }: { n: number; on?: string; off?: string; size?: number }) {
  return (
    <span className="flex flex-none" role="img" aria-label={`도깨비불 ${n}개(5개 중)`} data-testid="flames" data-n={n}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Flame key={i} width={size} height={size} className={i < n ? on : off} fill="currentColor" strokeWidth={1.6} aria-hidden />
      ))}
    </span>
  );
}

/** 아직 안 치운 소굴: 가게가 있고(b > 0) 켜지지 않은 칸을 큰 순서로. 맵 퀘스트의 '제일 지저분한 골목'(맨 앞)과 수배서 '소굴 서열'이 같은 줄을 쓴다.
 *  위험 기본값(b) 순서는 건대 24시간 어느 시각의 위험 지수(r0~r23) 순서와도 같다(시간대 계수가 구역에 하나라서). */
export function densOf(fs: RiskFeature[], lit: ReadonlySet<string>) {
  return fs.filter((f) => f.properties.b > 0 && !lit.has(f.properties.id)).sort((a, b) => b.properties.b - a.properties.b);
}

/** 구역 안 서열(아직 안 치운 소굴 중): 1위는 '제일 큰 소굴' */
export const denText = (short: string, rank: number, of: number, b: number) => (b <= 0 ? "가게 없는 길목" : rank === 1 ? `${short} 제일 큰 소굴` : `${short} ${of}곳 중 ${rank}위 소굴`);

/** 대장 깨비 한마디 — 그 칸의 진짜 자료로 고른다 */
function bossLine(o: { lit: LitCell | null; b: number; open: boolean | null; mult: number; rank: number; night: number; cvs: number; v: number }) {
  if (o.lit) return o.lit.pickups >= 10 ? "졌다, 졌어! 이 골목은 이제 반딧불 차지로구나" : "흥, 이번엔 봐준다! 다음 밤에 또 오마";
  if (o.b <= 0) return "가게도 없는 길목이라 잠깐 쉬러 왔을 뿐이다";
  if (o.open === false) return "해 떨어지면 다시 오마. 밤에 보자꾸나";
  if (o.mult > 1) return "사람 많을 때가 내 세상이지! 흐흐";
  if (o.rank === 1) return "건대에서 내 소굴이 제일 크다!";
  if (o.night >= 5) return "술 냄새 솔솔, 오늘 밤도 잔치로구나";
  if (o.cvs > 0) return "편의점 불빛 아래가 내 안방이지";
  if (o.v < 0.3) return "여긴 심심해서 그림자만 어른거린다";
  return "흐흐, 내 정체가 궁금하냐?";
}

function Row({ k, test, children }: { k: string; test: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-b border-dashed border-[#2b1d10]/30 py-2 last:border-b-0" data-testid={test}>
      <dt className="w-[68px] flex-none text-[13px] font-extrabold text-[#b3261e]">{k}</dt>
      <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5 text-[14px] font-bold">{children}</dd>
    </div>
  );
}

type Props = {
  f: RiskFeature;
  all: RiskFeature[];
  rank: number;
  of: number;
  lit: LitCell | null;
  hour: number;
  rewards: Rewards | null;
  mult: number; // 지금 인파 점수 배수(1 · 1.5 · 2)
  onClose: () => void;
};

export default function WantedSheet({ f, all, rank, of, lit, hour, rewards, mult, onClose }: Props) {
  const p = f.properties;
  const road = p.road ?? "이름 없는 길목";
  const v = p[`r${hour}`] ?? 0;
  const at = useMemo(() => cellCenter(f), [f]);
  const { bin, min } = useMemo(() => nearestBin(at), [at]);
  const here = bin.cell === p.id;
  const binB = here ? p.b : (all.find((x) => x.properties.id === bin.cell)?.properties.b ?? 0);
  const cap = Math.min(CELL_MAX, Math.max(CELL_MIN, Math.round(binB * CELL_PER_RISK)));
  const shops = SHOPS.filter((s) => s.cell === bin.cell).map((s) => ({ s, m: walkMinAt(at, s.lat, s.lng) }));
  // 잡힌 깨비(켜진 칸만 있음): 많이 잡힌 순
  const isLit = lit !== null;
  const [items, setItems] = useState<CellItem[] | null>(isLit ? null : []);
  useEffect(() => {
    if (!isLit) return;
    let alive = true;
    loadCellItems(p.id)
      .then((r) => alive && setItems(r.filter((x) => x.item in KKAEBI)))
      .catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, [isLit, p.id]);
  const boss = lit && items?.length ? items[0] : null;
  const line = bossLine({ lit, b: p.b, open: rewards ? rewards.open : null, mult, rank, night: p.night, cvs: p.cvs, v });
  const bounty =
    rewards && !rewards.open && rewards.next ? `지금은 기록만 · 점수는 ${hhOf(rewards.next)}부터` : `한 마리 10~20점${mult > 1 ? ` · 지금 붐벼서 ×${mult}` : ""}`;
  // 창 아래에 늘 붙는 단추: 안 치운 칸은 출동 하나, 켜진 칸은 또 출동 + 쿠폰(나란히)
  const foot = lit ? (
    <div className="flex gap-2">
      <Link
        href="/capture"
        className="flex h-[52px] flex-none items-center justify-center gap-1.5 rounded-[13px] border-2 border-[#b3261e] bg-[#fffaf0]/50 px-4 text-[15px] font-extrabold whitespace-nowrap text-[#b3261e]"
        data-testid="wanted-go"
      >
        <Swords className="h-4 w-4" aria-hidden /> 또 출동
      </Link>
      <Link
        href="/wallet"
        className="flex h-[52px] min-w-0 flex-1 items-center justify-center rounded-[13px] bg-[#2b1d10] px-3 text-[15px] font-extrabold whitespace-nowrap text-[#f7d84a] shadow-[0_4px_0_#120b05]"
        data-testid="wanted-coupon"
      >
        금 나와라 뚝딱! 쿠폰 받기
      </Link>
    </div>
  ) : (
    <Link
      href="/capture"
      className="flex h-[54px] w-full items-center justify-center gap-2 rounded-[13px] bg-[#b3261e] text-[17px] font-extrabold text-[#fff6e6] shadow-[0_4px_0_#7a1812]"
      data-testid="wanted-go"
    >
      <Swords className="h-5 w-5" aria-hidden /> 이 골목으로 출동!
    </Link>
  );

  return (
    <Sheet
      label={`${road} 수배서`}
      onClose={onClose}
      test="wanted"
      className="bg-[#efe3c8] text-[#2b1d10]"
      style={{ backgroundImage: "url(/wanted/hanji.webp)", backgroundSize: "cover", backgroundPosition: "center" }}
      grip="bg-[#2b1d10]/30"
      footer={foot}
      footerClass="border-t border-[#2b1d10]/20 shadow-[0_-10px_18px_-12px_rgba(43,29,16,0.55)]"
    >
      <div
        className={`relative mx-3 mb-1 rounded-[14px] border-[2.5px] border-[#b3261e]/75 px-4 pt-4 pb-5 ${lit ? "wanted-thud" : ""}`}
        data-testid="wanted-poster"
        data-cell={p.id}
        data-lit={lit ? "1" : "0"}
        data-here={here ? "1" : "0"}
        data-bin={bin.id}
        data-boss={boss?.item ?? ""}
      >
        <div className="pointer-events-none absolute inset-[5px] rounded-[10px] border border-[#b3261e]/40" aria-hidden />
        <p className="flex items-center justify-center gap-2 text-[12.5px] font-extrabold tracking-[0.16em] text-[#b3261e]">
          <span className="grid h-7 w-7 place-items-center rounded-[6px] bg-[#b3261e] text-[16px] tracking-normal text-[#f6ead0]" aria-hidden>
            榜
          </span>
          골목 상인들이 붙인 방
        </p>
        <h2 className="font-head mt-1.5 text-center text-[42px] leading-none tracking-[0.14em]">현상수배</h2>
        <p className="mt-2 text-center text-[16.5px] font-extrabold" data-testid="wanted-road">
          {lit ? `${road} 깨비 퇴치 완료!` : `${road}에 줍깨비 출몰!`}
        </p>

        {/* 대장 깨비: 켜진 칸이면 가장 많이 잡힌 깨비 + 정화 도장, 아니면 정체불명 그림자 */}
        <div className="relative mx-auto mt-3 h-[160px] w-[160px]">
          {boss ? (
            // eslint-disable-next-line @next/next/no-img-element -- 작은 정적 webp
            <img src={kkaebiSrc(boss.item)} alt={KKAEBI[boss.item].name} className="h-full w-full object-contain drop-shadow-[0_6px_10px_rgba(43,29,16,0.25)]" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- 작은 정적 webp
            <img src="/wanted/shadow.webp" alt="정체 모를 깨비" className="wanted-bob h-full w-full object-contain" />
          )}
          {lit && (
            // eslint-disable-next-line @next/next/no-img-element -- 작은 정적 webp
            <img src="/wanted/seal.webp" alt="정화 도장" className="wanted-stamp absolute -right-9 bottom-4 h-[88px] w-[88px] -rotate-12 mix-blend-multiply" data-testid="wanted-seal" />
          )}
        </div>
        <p className="font-head mt-1 text-center text-[19px]" data-testid="wanted-boss">
          {boss ? `대장 ${KKAEBI[boss.item].name}` : "대장 깨비 ???"}
        </p>
        {!boss && <p className="text-center text-[12.5px] font-semibold opacity-70">{lit ? "정체를 확인하는 중이오" : "아직 정체가 밝혀지지 않았소"}</p>}
        <div className="relative mx-auto mt-3 w-fit max-w-[92%]">
          <span className="absolute -top-[7px] left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-t-2 border-l-2 border-[#2b1d10] bg-[#fbf4e4]" aria-hidden />
          <p className="rounded-[14px] border-2 border-[#2b1d10] bg-[#fbf4e4] px-3.5 py-2 text-center text-[14.5px] leading-snug font-bold" data-testid="wanted-line">
            “{line}”
          </p>
        </div>

        {/* 출몰 깨비: 이 칸에서 잡힌 깨비들 */}
        {items && items.length > 1 && (
          <div className="mt-3" data-testid="wanted-caught">
            <p className="text-center text-[12px] font-extrabold tracking-[0.12em] text-[#b3261e]">이 골목에서 잡힌 깨비</p>
            <div className="mt-1 flex justify-center gap-2.5">
              {items.slice(0, 4).map((c) => (
                <div key={c.item} className="w-[64px] text-center">
                  {/* eslint-disable-next-line @next/next/no-img-element -- 작은 정적 webp */}
                  <img src={kkaebiSrc(c.item)} alt="" className="mx-auto h-11 w-11 object-contain" />
                  <p className="truncate text-[11.5px] font-bold">{KKAEBI[c.item].name}</p>
                  <p className="font-num text-[12px] text-[#b3261e]">×{c.n}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 상인들의 부탁 */}
        <p className="mt-4 text-center text-[14.5px] leading-relaxed font-bold" data-testid="wanted-ask">
          {lit ? "덕분에 골목이 환해졌소. 고맙소!" : "우리 골목 손님 쫓는 깨비를 잡아 주시오!"}
          <span className="block text-[12px] font-semibold opacity-65">{bin.road} 상인 일동</span>
        </p>

        {/* 장부: 모두 이미 있는 자료와 규칙 */}
        <dl className="mt-3.5 border-y-2 border-[#2b1d10]/75">
          <Row k="도깨비불" test="wanted-fire">
            {lit ? (
              <>
                <Flames n={0} off="text-[#2b1d10]/25" size={17} />
                <span>다 꺼졌소</span>
              </>
            ) : (
              <Flames n={flamesOf(v)} on="text-[#d9481f]" off="text-[#2b1d10]/15" size={17} />
            )}
          </Row>
          {lit ? (
            <Row k="정화 기록" test="wanted-lit">
              {lit.pickups}번 퇴치 · 마지막 {whenWord(lit.last_at)}
            </Row>
          ) : (
            <Row k="소굴 서열" test="wanted-rank">
              {denText(AREAS[p.area].short, rank, of, p.b)}
            </Row>
          )}
          <Row k="현상금" test="wanted-bounty">
            {bounty}
            <InfoTip label="현상금 안내" title="현상금은 이렇게 받아요" className="text-[#2b1d10]/60" test="wanted-rule">
              유리병·담배·음식 깨비는 20점, 나머지는 10점이에요. 붐빌 때 수거함에 넣으면 1.5배, 아주 붐비면 2배예요. 점수는 밤 {REWARD_FROM - 12}시부터 새벽 {REWARD_TO}시까지
              찍은 것만 받아요(레이드나 행사 중엔 언제든). 한 사람은 하룻밤 {NIGHT_CAP}마리까지, 수거함 {bin.id}에서는 하룻밤{" "}
              {rewards?.day ? "넉넉하게(오늘은 행사 날)" : `${cap}마리까지`} 점수를 받아요.
            </InfoTip>
          </Row>
          <Row k="봉인 터" test="wanted-bin">
            {here ? `수거함 ${bin.id} · 바로 이 골목` : `수거함 ${bin.id}(${bin.road}) · 걸어서 ${min}분`}
          </Row>
        </dl>
        {!here && (
          <p className="mt-2 text-[12.5px] leading-snug font-semibold opacity-75" data-testid="wanted-note">
            여기서 잡은 깨비도 {bin.id} 수거함에 봉인하면 그 수거함이 있는 칸이 반딧불로 켜져요.
          </p>
        )}

        {/* 현상금을 건 가게: 그 수거함 골목의 가게(포인트로 받는 쿠폰) */}
        <p className="mt-4 flex items-center gap-1.5 text-[13px] font-extrabold text-[#b3261e]">
          <Store className="h-4 w-4" aria-hidden /> 현상금을 건 가게{here ? "" : ` · ${bin.road}`}
          <InfoTip label="쿠폰 안내" title="현상금은 골목 가게 쿠폰으로" className="text-[#2b1d10]/60" test="wanted-shop-info">
            모은 포인트로 쿠폰 탭에서 가게 쿠폰을 받아요. 쿠폰 값은 후원 기업이 가게에 대신 내요. 가게는 시연용 가상 가게예요. 이름만 지어냈고, 골목과 위치는 {FOOD_AT}에
            내려받은 실제 음식점 인허가를 따랐어요.
          </InfoTip>
        </p>
        <div className="mt-1.5 grid gap-2">
          {shops.map(({ s, m }) => (
            <Link key={s.id} href="/wallet" className="flex items-center gap-3 rounded-[12px] border border-[#2b1d10]/20 bg-[#fffaf0]/65 p-2 pr-3" data-testid="wanted-shop">
              {/* eslint-disable-next-line @next/next/no-img-element -- 작은 정적 webp */}
              <img src={shopThumb(s.id)} alt="" className="h-12 w-12 flex-none rounded-[9px] object-cover" />
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[14.5px]">{s.name}</b>
                <span className="block truncate text-[12.5px] opacity-75">
                  {s.offers[1].label} · {s.offers[1].cost}P
                </span>
              </span>
              <span className="flex-none text-[12.5px] font-bold opacity-75">걸어서 {m}분</span>
            </Link>
          ))}
        </div>

        <HouseBoards />

        <p className="mt-4 flex items-center justify-center gap-1 text-[12px] font-semibold opacity-70">
          도깨비불은 가게 수와 밤 인파로 셌어요
          <InfoTip label="도깨비불 계산 안내" title="도깨비불은 이렇게 셌어요" className="text-[#2b1d10]/70" test="wanted-info">
            술집은 3, 편의점은 2, 그 밖의 음식점은 0.3으로 더하고(가장 가까운 휴지통이 300m 밖이면 1.2배), 금·토 밤 시간대별 사람 수를 곱했어요.
            <span className="mt-1.5 block text-[11.5px] text-on-dark3">
              출처: 서울 열린데이터광장
              {[SRC.food, SRC.pop, SRC.sdot, SRC.bins].map((s) => (
                <span key={s} className="block">
                  {s}
                </span>
              ))}
            </span>
          </InfoTip>
        </p>
      </div>
    </Sheet>
  );
}

/** 본가에서 붙인 방: 지금 열린 본가(브랜드)마다 로고, 찾는 깨비, 사례금, 남은 궤짝. 담배 본가는 회사 이름만(제품 광고 없음) */
function HouseBoards() {
  const [list, setList] = useState<BountyCampaign[] | null>(null);
  useEffect(() => {
    let alive = true;
    void loadCampaigns().then((r) => alive && setList(r));
    return () => {
      alive = false;
    };
  }, []);
  if (!list?.length) return null;
  return (
    <section data-testid="wanted-houses" data-count={list.length}>
      <p className="mt-4 flex items-center gap-1.5 text-[13px] font-extrabold text-[#b3261e]">
        <House className="h-4 w-4" aria-hidden /> 본가에서 붙인 방
        <InfoTip label="본가 방 안내" title="본가 사례금은 이렇게 받아요" className="text-[#2b1d10]/60" test="wanted-house-info">
          줍깨비는 버려진 물건에서 태어나서 깨비마다 본가(만든 회사)가 있어요. 본가가 사례금을 건 깨비는 상표가 보이게 찍으면 호패를 차고 나와요. 수거함에 넣어 본가로
          돌려보내면 현상금에 사례금이 더해져요. 상표가 흐려 호패를 못 읽으면 사례금은 없어요. 사례금은 본가가 낸 궤짝에서 나가고, 궤짝이 비면 방이 내려가요. 지금
          방은 시연용 예시이고 실제 제휴가 아니에요.
        </InfoTip>
      </p>
      <div className="mt-1.5 grid gap-2">
        {list.map((c) => {
          const logo = partnerOf(c.partnerId)?.logo;
          return (
            <div key={c.id} className="flex items-center gap-3 rounded-[12px] border border-[#2b1d10]/20 bg-[#fffaf0]/65 p-2 pr-3" data-testid="wanted-house" data-partner={c.partnerId}>
              <span className="relative grid h-12 w-12 flex-none place-items-center rounded-[9px] bg-[#fffdf7]">
                {/* eslint-disable-next-line @next/next/no-img-element -- 작은 정적 로고 */}
                {logo ? <img src={logo.src} alt="" className="max-h-6 w-10 object-contain" /> : <b className="text-[11px]">{c.house}</b>}
              </span>
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[14.5px]">{c.house} 본가</b>
                <span className="mt-0.5 flex items-center gap-0.5">
                  {c.items.filter((id) => id in KKAEBI).slice(0, 5).map((id) => (
                    // eslint-disable-next-line @next/next/no-img-element -- 작은 정적 webp
                    <img key={id} src={kkaebiSrc(id, false)} alt={KKAEBI[id].name} title={KKAEBI[id].name} className="h-6 w-6 object-contain" />
                  ))}
                </span>
              </span>
              <span className="flex-none text-right">
                <b className="block text-[16px] text-[#b3261e]">+{c.points}P</b>
                <span className="mt-0.5 block h-1.5 w-16 overflow-hidden rounded-full bg-[#2b1d10]/15" title={`궤짝 ${Math.round(c.left * 100)}% 남음`}>
                  <span className="block h-full rounded-full bg-[#c98a1b]" style={{ width: `${Math.round(c.left * 100)}%` }} />
                </span>
                <span className="block text-[11px] font-bold opacity-70">궤짝 {Math.round(c.left * 100)}%</span>
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-2 flex items-center gap-2 text-[12.5px] leading-snug font-semibold opacity-75">
        <span className="relative inline-block h-8 w-4 flex-none">
          <Hopae label="본가" size="sm" className="top-1 left-0" testId="wanted-hopae" />
        </span>
        상표가 보이게 찍으면 깨비가 호패를 차고 나와요. 본가로 돌려보내면 사례금!
      </p>
    </section>
  );
}
