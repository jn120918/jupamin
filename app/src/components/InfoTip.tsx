"use client";
// ⓘ 정보 팁 — 출처·계산 기준처럼 '알면 좋은' 보조 정보만 넣는다(NN/g 'Why So Many Info Tips Are Bad', 2026.1.23:
// 꼭 필요한 안내는 숨기지 말고, 뻔한 말은 넣지 말고, 설명하는 것 바로 옆에). 휴대폰은 눌러서, 컴퓨터는 마우스를 올려서 연다.
// 말풍선은 body 에 띄운다(전광판처럼 transform 으로 키운 화면 안에서도 위치가 맞게). 바깥 누르기·Esc 로 닫힘.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Info } from "lucide-react";

type Props = {
  children: ReactNode; // 말풍선 내용
  label?: string; // 화면 읽기 프로그램용 이름
  title?: string; // 말풍선 머리(굵게)
  className?: string; // 버튼 색·크기
  size?: number; // 아이콘 px
  test?: string;
};

const GAP = 8;
const W = 280;

export default function InfoTip({ children, label = "자세히 보기", title, className = "text-on-dark3", size = 15, test = "info-tip" }: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; up: boolean } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const hover = useRef<ReturnType<typeof setTimeout> | null>(null);
  const id = useId();

  const place = useCallback(() => {
    const b = btn.current?.getBoundingClientRect();
    if (!b) return;
    const h = pop.current?.offsetHeight ?? 120;
    const vw = window.innerWidth;
    const left = Math.min(Math.max(GAP, b.left + b.width / 2 - W / 2), vw - W - GAP);
    const up = b.bottom + GAP + h > window.innerHeight && b.top - GAP - h > 0;
    setPos({ left, top: up ? b.top - GAP - h : b.bottom + GAP, up });
  }, []);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!btn.current?.contains(t) && !pop.current?.contains(t)) setOpen(false);
    };
    // Esc 는 말풍선만 닫는다: 먼저 받아(capture) 표시해 두면 바깥 창(Sheet, 맵 골목 카드)은 이 Esc 로 닫히지 않는다
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setOpen(false);
    };
    const onMove = () => place();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [open, place]);

  // 마우스가 있는 기기만 올려서 열기(휴대폰은 누르기)
  const fine = () => typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const enter = () => {
    if (!fine()) return;
    if (hover.current) clearTimeout(hover.current);
    setOpen(true);
  };
  const leave = () => {
    if (!fine()) return;
    hover.current = setTimeout(() => setOpen(false), 150);
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onMouseEnter={enter}
        onMouseLeave={leave}
        // 보이는 크기는 그대로, 눌리는 자리만 넓힘(약 44px)
        className={`no-print relative -m-1.5 inline-grid flex-none place-items-center rounded-full p-1.5 align-middle after:absolute after:-inset-2 after:content-[''] ${className}`}
        data-testid={test}
      >
        <Info style={{ width: size, height: size }} aria-hidden />
      </button>
      {open &&
        createPortal(
          <div
            ref={pop}
            id={id}
            role="dialog"
            aria-label={title ?? label}
            onMouseEnter={enter}
            onMouseLeave={leave}
            className="fixed z-[100] rounded-[12px] border border-white/10 bg-ink px-3.5 py-3 text-left text-[12.5px] leading-relaxed text-on-dark2 shadow-[0_10px_28px_rgba(4,7,14,0.5)]"
            style={{ width: W, left: pos?.left ?? -9999, top: pos?.top ?? -9999 }}
            data-testid={`${test}-pop`}
          >
            {title && <b className="mb-1 block text-[13px] text-white">{title}</b>}
            {children}
          </div>,
          document.body,
        )}
    </>
  );
}
