"use client";
// 본가 방 — 본가(만든 회사)들이 붙인 방을 한 창에 모은다(docs/22). 건대 골목 어디서 잡아도 되니 칸마다 뜨는 골목 수배서와 따로 둔다.
// 들어가는 길: 머리띠 오른쪽 위 종(새 방이 열리면 빨간 점), 지도에서 뜨는 띠, 골목 수배서 아래 한 줄. 모두 BOARD_EVENT 로 이 창을 연다.
// 새 방 = 이 휴대폰에서 아직 열어 보지 않은 방(localStorage). 술·담배 본가는 점·띠로 알리지 않고 목록 맨 뒤에만 둔다.
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Bell, BookOpen, ChevronRight, X } from "lucide-react";
import InfoTip from "@/components/InfoTip";
import Hopae from "@/components/app/Hopae";
import Sheet from "@/components/app/Sheet";
import { BOARD_EVENT, SEEN_EVENT, SEEN_KEY, isQuietHouse, loadCampaigns, markHousesSeen, partnerOf, seenHouses, type BountyCampaign } from "@/lib/bounty";
import { KKAEBI, kkaebiSrc } from "@/lib/kkaebi";

export const openHouseBoard = () => dispatchEvent(new Event(BOARD_EVENT));

const subscribe = (cb: () => void) => {
  addEventListener(SEEN_EVENT, cb);
  addEventListener("storage", cb);
  return () => {
    removeEventListener(SEEN_EVENT, cb);
    removeEventListener("storage", cb);
  };
};
const readSeen = () => {
  try {
    return localStorage.getItem(SEEN_KEY) ?? "";
  } catch {
    return "";
  }
};

/** 열린 본가 방과 아직 안 본 방(술·담배 빼고). 서버 그림에서는 새 방이 없다(빨간 점은 휴대폰에서만) */
function useHouses() {
  const [list, setList] = useState<BountyCampaign[]>([]);
  useEffect(() => {
    let alive = true;
    void loadCampaigns().then((r) => alive && setList(r));
    return () => {
      alive = false;
    };
  }, []);
  const raw = useSyncExternalStore(subscribe, readSeen, () => null);
  const seen = raw === null ? null : seenHouses(raw);
  const fresh = seen ? list.filter((c) => !isQuietHouse(c) && !seen.has(c.id)) : [];
  return { list, fresh };
}

const goblins = (c: BountyCampaign) => c.items.filter((id) => id in KKAEBI);
const chest = (left: number) => (left >= 0.5 ? "궤짝 넉넉" : left >= 0.2 ? "궤짝 절반" : "곧 바닥");

/** 머리띠 오른쪽 위 종: 누르면 본가 방 창. 새 방이 있으면 빨간 점 하나(숫자는 쓰지 않음) */
export function HouseBell() {
  const { list, fresh } = useHouses();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setOpen(true);
    addEventListener(BOARD_EVENT, on);
    return () => removeEventListener(BOARD_EVENT, on);
  }, []);
  if (!list.length) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="pointer-events-auto relative grid h-9 w-9 flex-none place-items-center rounded-full border border-white/15 bg-ink/75 text-white backdrop-blur"
        aria-label={fresh.length ? "본가 사례금 새 소식" : "본가 사례금"}
        aria-haspopup="dialog"
        data-testid="house-bell"
        data-fresh={fresh.length}
      >
        <Bell className="h-[18px] w-[18px]" strokeWidth={2.4} aria-hidden />
        {fresh.length > 0 && <span className="absolute top-[5px] right-[6px] h-2.5 w-2.5 rounded-full bg-coral ring-2 ring-ink" data-testid="house-bell-dot" />}
      </button>
      {/* 창은 문서 맨 위에 붙인다: 머리띠(z-20, 지도에선 누르기 꺼짐) 안에 두면 아래 메뉴에 가리고 눌리지 않음 */}
      {open && createPortal(<HouseBoardSheet list={list} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

/** 지도 띠: 아직 안 본 새 방이 있으면 깨비 대장 말투로 한 줄. [보기]는 창을 열고, X 는 본 것으로 친다 */
export function HouseBanner() {
  const { fresh } = useHouses();
  if (!fresh.length) return null;
  const c = fresh[0];
  const g = goblins(c)[0];
  const text = fresh.length === 1 && g ? `${c.house} 집에서 방을 붙였어! 길 잃은 ${KKAEBI[g].name}를 데려오면 사례한대!` : `본가 ${fresh.length}곳이 방을 붙였어! 상표 보이게 찍으면 사례금!`;
  return (
    <div className="pointer-events-auto mt-2 flex items-center gap-2.5 rounded-[16px] border-[1.5px] border-[#f2c14e]/60 bg-[linear-gradient(135deg,#3a2f17,#2a2416)] py-2 pr-1.5 pl-3" data-testid="house-banner" data-count={fresh.length}>
      {/* eslint-disable-next-line @next/next/no-img-element -- 작은 정적 webp */}
      {g && <img src={kkaebiSrc(g, false)} alt="" className="h-10 w-10 flex-none object-contain" />}
      <p className="min-w-0 flex-1 text-[13.5px] leading-snug font-extrabold text-[#f2c14e]">{text}</p>
      <button type="button" onClick={openHouseBoard} className="flex h-9 flex-none items-center rounded-[10px] bg-[#f2c14e] px-3 text-[13.5px] font-extrabold text-ink" data-testid="house-banner-open">
        보기
      </button>
      <button
        type="button"
        onClick={() => markHousesSeen(fresh.map((x) => x.id))}
        className="grid h-9 w-8 flex-none place-items-center text-on-dark2"
        aria-label="본가 소식 닫기"
        data-testid="house-banner-close"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

/** 골목 수배서 아래 한 줄: 본가 로고 + "본가 N곳도 사례금을 걸었소" → 본가 방 창 */
export function HouseLink({ onOpen }: { onOpen: () => void }) {
  const { list } = useHouses();
  if (!list.length) return null;
  return (
    <button
      type="button"
      onClick={() => {
        onOpen();
        openHouseBoard();
      }}
      className="mt-4 flex w-full items-center gap-2 rounded-[12px] border border-dashed border-[#b3261e]/45 bg-[#fffaf0]/55 px-3 py-2.5 text-left"
      data-testid="wanted-houses"
      data-count={list.length}
    >
      <span className="flex flex-none -space-x-1.5">
        {list.slice(0, 4).map((c) => {
          const logo = partnerOf(c.partnerId)?.logo;
          return (
            <span key={c.id} className="grid h-7 w-7 place-items-center overflow-hidden rounded-full border border-[#2b1d10]/20 bg-[#fffdf7]">
              {/* eslint-disable-next-line @next/next/no-img-element -- 작은 정적 로고 */}
              {logo ? <img src={logo.src} alt="" className="max-h-3.5 w-5 object-contain" /> : <b className="text-[8px]">{c.house.slice(0, 2)}</b>}
            </span>
          );
        })}
      </span>
      <span className="min-w-0 flex-1 text-[13.5px] font-extrabold">본가 {list.length}곳도 사례금을 걸었소</span>
      <ChevronRight className="h-4 w-4 flex-none opacity-60" aria-hidden />
    </button>
  );
}

function HouseBoardSheet({ list, onClose }: { list: BountyCampaign[]; onClose: () => void }) {
  const [before] = useState(() => seenHouses(readSeen())); // 열기 전에 본 방 = '새로' 표시 기준
  useEffect(() => {
    markHousesSeen(list.map((c) => c.id));
  }, [list]);
  return (
    <Sheet
      label="본가에서 붙인 방"
      onClose={onClose}
      test="houses"
      className="bg-[#efe3c8] text-[#2b1d10]"
      style={{ backgroundImage: "url(/wanted/hanji.webp)", backgroundSize: "cover", backgroundPosition: "center" }}
      grip="bg-[#2b1d10]/30"
    >
      <div className="relative mx-3 mb-1 rounded-[14px] border-[2.5px] border-[#b3261e]/75 px-4 pt-4 pb-5" data-testid="houses-board" data-count={list.length}>
        <div className="pointer-events-none absolute inset-[5px] rounded-[10px] border border-[#b3261e]/40" aria-hidden />
        <p className="flex items-center justify-center gap-2 text-[12.5px] font-extrabold tracking-[0.16em] text-[#b3261e]">
          <span className="grid h-7 w-7 place-items-center rounded-[6px] bg-[#b3261e] text-[16px] tracking-normal text-[#f6ead0]" aria-hidden>
            榜
          </span>
          본가에서 붙인 방
        </p>
        <p className="font-head mt-2.5 text-center text-[21px] leading-snug">
          길 잃은 우리 집 깨비를 데려와 주시오.
          <br />
          후히 사례하겠소!
        </p>
        <p className="mt-1.5 flex items-center justify-center gap-1 text-center text-[12.5px] font-semibold opacity-75">
          건대 골목 어디서 잡아도 돼요
          <InfoTip label="본가 사례금 안내" title="본가 사례금은 이렇게 받아요" className="text-[#2b1d10]/60" test="houses-info">
            줍깨비는 버려진 물건에서 태어나서 깨비마다 본가(만든 회사)가 있어요. 본가가 사례금을 건 깨비는 상표가 보이게 찍으면 호패를 차고 나와요. 수거함에 넣어
            본가로 돌려보내면 현상금에 사례금이 더해져요. 상표가 흐려 호패를 못 읽으면 사례금은 없어요. 사례금도 보상 시간에만 붙고, 한 본가에서 하룻밤에 10마리까지예요.
            사례금은 본가가 낸 궤짝에서 나가고, 궤짝이 비면 방이 내려가요.
          </InfoTip>
        </p>
        <div className="mt-3 grid gap-2">
          {list.map((c) => {
            const logo = partnerOf(c.partnerId)?.logo;
            const gs = goblins(c);
            const isNew = !isQuietHouse(c) && !before.has(c.id);
            const names = gs.map((id) => KKAEBI[id].name);
            return (
              <div key={c.id} className="flex items-center gap-3 rounded-[12px] border border-[#2b1d10]/20 bg-[#fffaf0]/70 p-2 pr-3" data-testid="house-row" data-partner={c.partnerId} data-new={isNew ? "1" : "0"}>
                <span className="grid h-12 w-12 flex-none place-items-center rounded-[9px] bg-[#fffdf7]">
                  {/* eslint-disable-next-line @next/next/no-img-element -- 작은 정적 로고 */}
                  {logo ? <img src={logo.src} alt="" className="max-h-6 w-10 object-contain" /> : <b className="text-[11px]">{c.house}</b>}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <b className="truncate text-[14.5px]">{c.house} 본가</b>
                    {isNew && <span className="flex-none rounded-full bg-[#b3261e] px-1.5 py-px text-[10.5px] font-extrabold text-[#f6ead0]">새로</span>}
                  </span>
                  {c.hopaeBrand && (
                    <span className="mt-0.5 flex items-center gap-0.5">
                      {gs.slice(0, 5).map((id) => (
                        // eslint-disable-next-line @next/next/no-img-element -- 작은 정적 webp
                        <img key={id} src={kkaebiSrc(id, false)} alt="" className="h-6 w-6 object-contain" />
                      ))}
                    </span>
                  )}
                  <span className="mt-0.5 block truncate text-[12px] font-semibold opacity-75">
                    {names.length > 2 ? `${names.slice(0, 2).join(", ")} 외 ${names.length - 2}` : names.join(", ")}
                  </span>
                </span>
                <span className="flex-none text-right">
                  <b className="block text-[16px] text-[#b3261e]">+{c.points}P</b>
                  <span className="mt-0.5 block h-1.5 w-16 overflow-hidden rounded-full bg-[#2b1d10]/15">
                    <span className="block h-full rounded-full bg-[#c98a1b]" style={{ width: `${Math.round(c.left * 100)}%` }} />
                  </span>
                  <span className="block text-[11px] font-bold opacity-70">{chest(c.left)}</span>
                </span>
              </div>
            );
          })}
        </div>
        <p className="mt-3 flex items-center gap-2 text-[12.5px] leading-snug font-semibold opacity-80">
          <span className="relative inline-block h-8 w-4 flex-none">
            <Hopae label="본가" size="sm" className="top-1 left-0" testId="houses-hopae" />
          </span>
          상표가 보이게 찍으면 깨비가 호패를 차고 나와요. 수거함에 넣어 본가로 돌려보내면 사례금!
        </p>
        <Link href="/dex" onClick={onClose} className="mt-3 flex h-11 items-center justify-center gap-1.5 rounded-[12px] border border-[#2b1d10]/25 text-[14px] font-extrabold" data-testid="houses-dex">
          <BookOpen className="h-4 w-4" aria-hidden /> 도감에서 본가 족보 보기
        </Link>
        <p className="mt-3 text-center text-[11.5px] font-semibold opacity-60">본가와 사례금은 시연용 예시예요. 실제 제휴가 아니에요.</p>
      </div>
    </Sheet>
  );
}
