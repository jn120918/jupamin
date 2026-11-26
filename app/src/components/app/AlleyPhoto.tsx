"use client";
// 골목 사진(AI 연출): 같은 골목 한 장의 단계(0 흑백·쓰레기 가득 … 4 원래 색·깨끗)를 겹쳐 두고 불투명도만 바꾼다(필터 애니메이션보다 훨씬 가볍다).
// from 을 주면 그 단계에서 시작해 delay 뒤 한 단계씩(step 간격) level 까지 올라간다 — 쓰레기가 제자리에서 줄고 색이 번진다.
// level 이 나중에 바뀌어도(전광판 실시간) 같은 방식으로 따라간다.
import { useEffect, useState } from "react";
import { alleySrc } from "@/lib/alleys";

type Props = {
  level: number;
  from?: number;
  delay?: number;
  step?: number;
  tag?: boolean;
  /** 작은 칸 — 480px 사진을 쓴다 */
  small?: boolean;
  className?: string;
  testId?: string;
};

// 움직임 줄이기 설정이면 전환 없이 바로 바뀐다
const layer = "absolute inset-0 h-full w-full object-cover transition-opacity duration-[1400ms] ease-in-out motion-reduce:transition-none";

export default function AlleyPhoto({ level, from, delay = 500, step = 1500, tag = true, small = false, className = "", testId = "alley-photo" }: Props) {
  const [start] = useState(from ?? level);
  const [shown, setShown] = useState(from ?? level);
  useEffect(() => {
    if (shown === level) return;
    const wait = shown > level ? 0 : from !== undefined && shown === from ? delay : step;
    const t = setTimeout(() => setShown((s) => (s < level ? s + 1 : level)), wait);
    return () => clearTimeout(t);
  }, [shown, level, from, delay, step]);

  // 지금 단계 아래(전환 중 비치는 바탕)부터 목표 단계까지만 그린다
  const lo = Math.min(start, shown, level);
  const hi = Math.max(shown, level);
  return (
    <div className={`relative overflow-hidden bg-ink3 ${className}`} data-testid={testId} data-level={shown} data-target={level}>
      {Array.from({ length: hi - lo + 1 }, (_, k) => lo + k).map((i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={i} src={alleySrc(i, small)} alt="" className={layer} style={{ opacity: i <= shown ? 1 : 0 }} />
      ))}
      {tag && (
        <span className="absolute right-1.5 bottom-1.5 rounded-[5px] bg-ink/70 px-1.5 py-[1px] text-[10px] leading-[16px] font-bold text-white/75">
          연출 이미지
        </span>
      )}
    </div>
  );
}
