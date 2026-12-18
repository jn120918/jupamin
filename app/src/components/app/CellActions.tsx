"use client";
// 반딧불 맵에서 칸을 누르면 뜨는 창의 단추 줄. 왼쪽(주 단추)은 '수배서 펼치기'(켜진 칸은 '정화 기록 펼치기') → 골목 수배서,
// 오른쪽은 '참여 기업 (N)' → 본가 방 창(HouseBoard). N = 지금 열린 본가 방 수(MapView 가 useHouses 로 넘김). 열린 방이 없으면 왼쪽 단추 하나만 꽉 차게.
// 로고는 넣지 않는다: 360px 휴대폰에서 '정화 기록 펼치기'가 단추 끝에 붙고, 작은 동그라미 안 로고는 읽히지 않아서.
import { ChevronUp, ScrollText } from "lucide-react";
import { openHouseBoard } from "@/components/app/HouseBoard";

export default function CellActions({ lit, houses, onOpen }: { lit: boolean; houses: number; onOpen: () => void }) {
  return (
    <div className="mt-2.5 flex gap-2">
      <button
        type="button"
        onClick={onOpen}
        className="flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-[13px] bg-[#efe3c8] text-[15.5px] font-extrabold whitespace-nowrap text-[#2b1d10]"
        data-testid="cell-open"
      >
        <ScrollText className="h-5 w-5 flex-none text-[#b3261e]" aria-hidden /> {lit ? "정화 기록 펼치기" : "수배서 펼치기"}
        <ChevronUp className="h-4 w-4 flex-none" aria-hidden />
      </button>
      {houses > 0 && (
        <button
          type="button"
          onClick={openHouseBoard}
          className="flex h-12 flex-none items-center rounded-[13px] border-[1.5px] border-[#efe3c8]/60 bg-[#efe3c8]/10 px-3.5 text-[14.5px] font-extrabold whitespace-nowrap text-[#efe3c8]"
          aria-label={`참여 기업 ${houses}곳 보기`}
          aria-haspopup="dialog"
          data-testid="cell-houses"
          data-count={houses}
        >
          참여 기업 ({houses})
        </button>
      )}
    </div>
  );
}
