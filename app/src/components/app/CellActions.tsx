"use client";
// 반딧불 맵에서 칸을 누르면 뜨는 창의 단추 줄. 왼쪽(주 단추)은 '수배서 펼치기'(켜진 칸은 '정화 기록 펼치기') → 골목 수배서,
// 오른쪽은 '참여 기업 (N)' → 본가 방 창(HouseBoard). N = 지금 열린 본가 방 수(MapView 가 useHouses 로 넘김). 열린 방이 없으면 왼쪽 단추 하나만 꽉 차게.
// 로고는 넣지 않는다: 360px 휴대폰에서 '정화 기록 펼치기'가 단추 끝에 붙고, 작은 동그라미 안 로고는 읽히지 않아서.
// 두 단추 모두 꽉 찬 색 + 아래 테두리 그림자로 '누르는 단추'처럼 보이게. 참여 기업은 지도 위 본가 띠('보기')와 같은 금색.
// 좁은 휴대폰(380px 미만)에서는 참여 기업 악수 그림을 빼서 '정화 기록 펼치기' + '참여 기업 (N)'이 한 줄에 들어가게.
import { ChevronUp, Handshake, ScrollText } from "lucide-react";

const PRESS = "transition duration-150 focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-ink focus-visible:outline-none active:scale-[0.97]";
import { openHouseBoard } from "@/components/app/HouseBoard";

export default function CellActions({ lit, houses, onOpen }: { lit: boolean; houses: number; onOpen: () => void }) {
  return (
    <div className="mt-2.5 flex gap-2">
      <button
        type="button"
        onClick={onOpen}
        className={`flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-[13px] bg-[#f3e6c9] text-[15.5px] font-extrabold whitespace-nowrap text-[#2b1d10] shadow-[inset_0_-3px_0_rgba(43,29,16,0.2),0_6px_16px_rgba(0,0,0,0.45)] hover:bg-[#fff4dc] ${PRESS}`}
        data-testid="cell-open"
      >
        <ScrollText className="h-5 w-5 flex-none text-[#b3261e]" aria-hidden /> {lit ? "정화 기록 펼치기" : "수배서 펼치기"}
        <ChevronUp className="h-4 w-4 flex-none" aria-hidden />
      </button>
      {houses > 0 && (
        <button
          type="button"
          onClick={openHouseBoard}
          className={`flex h-12 flex-none items-center gap-1.5 rounded-[13px] bg-[#f2c14e] px-3.5 text-[14.5px] font-extrabold whitespace-nowrap text-ink shadow-[inset_0_-3px_0_rgba(15,21,34,0.22),0_6px_16px_rgba(0,0,0,0.45)] hover:bg-[#ffd772] ${PRESS}`}
          aria-label={`참여 기업 (${houses})`}
          aria-haspopup="dialog"
          data-testid="cell-houses"
          data-count={houses}
        >
          <Handshake className="h-[18px] w-[18px] flex-none max-[379px]:hidden" aria-hidden />
          참여 기업 ({houses})
        </button>
      )}
    </div>
  );
}
