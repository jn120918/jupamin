"use client";
// 골목 사진: 정화 전 = 쓰레기 많은 골목(흑백·어둡게) → 정화 = 같은 자리의 깨끗한 골목(원래 색).
// from 을 주면 그 상태로 그렸다가 delay 뒤 clean 상태로 바뀐다(흑백이 먼저 색을 되찾고, 이어서 쓰레기가 사라짐).
// 세 장(흑백본 · 지저분한 컬러 · 깨끗한 컬러)을 겹쳐 불투명도만 바꾼다 — 필터 애니메이션보다 훨씬 가볍다.
import { useEffect, useState } from "react";
import { alleySrc } from "@/lib/alleys";

type Props = {
  bin: string;
  clean: boolean;
  from?: boolean;
  delay?: number;
  tag?: boolean;
  /** 작은 칸(썸네일) — 400px 사진을 쓴다 */
  small?: boolean;
  className?: string;
  testId?: string;
};

// 움직임 줄이기 설정이면 전환 없이 바로 바뀐다
const layer = "absolute inset-0 h-full w-full object-cover transition-opacity motion-reduce:transition-none";

export default function AlleyPhoto({ bin, clean, from, delay = 450, tag = true, small = false, className = "", testId = "alley-photo" }: Props) {
  const [on, setOn] = useState(from ?? clean);
  useEffect(() => {
    const t = setTimeout(() => setOn(clean), from === undefined ? 0 : delay);
    return () => clearTimeout(t);
  }, [clean, from, delay]);

  return (
    <div className={`relative overflow-hidden bg-ink3 ${className}`} data-testid={testId} data-bin={bin} data-clean={on ? "1" : "0"}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={alleySrc(bin, "gray", small)} alt="" className={layer} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={alleySrc(bin, "dirty", small)}
        alt=""
        className={`${layer} ease-out`}
        style={{
          opacity: on ? 1 : 0,
          transitionDuration: on ? "1000ms" : "300ms",
        }}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={alleySrc(bin, "clean", small)}
        alt=""
        className={`${layer} ease-in-out`}
        style={{
          opacity: on ? 1 : 0,
          transitionDuration: on ? "1500ms" : "300ms",
          transitionDelay: on ? "700ms" : "0ms",
        }}
      />
      {tag && (
        <span className="absolute right-1.5 bottom-1.5 rounded-[5px] bg-ink/70 px-1.5 py-[1px] text-[10px] leading-[16px] font-bold text-white/75">
          연출 이미지
        </span>
      )}
    </div>
  );
}
